"""Single warmed speech.cpp process and short-lived streams of mono PCM."""
from __future__ import annotations

import asyncio
import base64
import io
import json
import os
import tempfile
import wave
from fractions import Fraction
import av
from contextlib import suppress
from pathlib import Path

RATE = 24000
TEMPO = 1.15
STYLE = '温暖柔和的普通话女声，轻声讲故事，咬字清晰，语速自然，停顿很短。'


class Clip:
    """Allow early synthesis during the poem and playback while chunks arrive."""

    def __init__(self):
        self.parts = []
        self.changed = asyncio.Event()
        self.complete = False
        self.failed = False
        self.input_samples = 0
        self.input_chunks = 0
        # One continuous pitch-preserving filter per utterance, including its tail.
        self.graph = av.filter.Graph()
        source = self.graph.add_abuffer(sample_rate=RATE, format='s16', layout='mono',
                                        time_base=Fraction(1, RATE))
        tempo = self.graph.add('atempo', str(TEMPO))
        source.link_to(tempo)
        tempo.link_to(self.graph.add('abuffersink'))
        self.graph.configure()

    def append(self, data):
        frame = av.AudioFrame(format='s16', layout='mono', samples=len(data)//2)
        frame.planes[0].update(data)
        frame.sample_rate = RATE
        frame.time_base = Fraction(1, RATE)
        frame.pts = self.input_samples
        self.input_samples += frame.samples
        self.input_chunks += 1
        self.graph.push(frame)
        self.drain()

    def drain(self):
        while True:
            try:
                audio = self.graph.pull()
            except (av.error.BlockingIOError, av.error.EOFError):
                break
            self.parts.append(bytes(audio.planes[0])[:audio.samples*2])
            self.changed.set()

    def finish(self):
        self.graph.push(None)
        self.drain()
        self.graph = None

    async def chunks(self):
        index = 0
        while True:
            while index < len(self.parts):
                index += 1
                yield self.parts[index - 1]
            if self.complete:
                if self.failed:
                    raise RuntimeError('Incomplete local speech')
                return
            self.changed.clear()
            await self.changed.wait()

    async def wav(self):
        buf = io.BytesIO()
        with wave.open(buf, 'wb') as out:
            out.setparams((1, 2, RATE, 0, 'NONE', ''))
            async for chunk in self.chunks():
                out.writeframesraw(chunk)
        return buf.getvalue()


class Serena:
    def __init__(self, directory: Path):
        self.exe = str(directory / 'bin/speech.exe')
        self.model = str(directory / 'Q4.gguf')
        self.options = ['--voice', 'serena', '--language', 'zh',
                        '--device', os.environ.get('QWEN_DEVICE', 'gpu'),
                        '--seed', '138', '--instructions', STYLE]
        self.process = None
        self.lock = asyncio.Lock()
        self.jobs = set()
        self.clips = {}
        self.state = 'warming'

    def schedule(self, coroutine):
        task = asyncio.create_task(coroutine)
        self.jobs.add(task)
        task.add_done_callback(self.jobs.discard)

    def submit(self, text):
        token = os.urandom(12).hex()
        clip = self.clips[token] = Clip()
        self.schedule(self.generate(token, text, clip))
        asyncio.get_running_loop().call_later(90, self.clips.pop, token, None)
        return token

    async def stop_worker(self):
        proc, self.process = self.process, None
        if proc:
            if proc.returncode is None:
                with suppress(ProcessLookupError):
                    proc.kill()
            await proc.communicate()

    async def close(self):
        for job in self.jobs:
            job.cancel()
        await asyncio.gather(*self.jobs, return_exceptions=True)
        await self.stop_worker()
        self.clips.clear()

    async def start_worker(self):
        if self.process and self.process.returncode is None:
            return
        self.state = 'warming'
        self.process = await asyncio.create_subprocess_exec(
            self.exe, 'worker', self.model, *self.options,
            stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL, limit=2**21)
        ready = json.loads(await asyncio.wait_for(self.process.stdout.readline(), 30))
        if (ready.get('type') != 'ready' or ready.get('protocol') != 4
                or ready['model']['sample_rate'] != RATE):
            raise RuntimeError('Incompatible speech worker')
        self.state = 'ready'

    async def warmup(self):
        async with self.lock:
            try:
                await self.start_worker()
            except Exception as error:
                self.state = 'fallback'
                print('Voice warmup failed:', type(error).__name__)
                await self.stop_worker()

    async def request(self, token, text, clip):
        proc = self.process
        payload = dict(type='synthesize', id=token, text=text)
        proc.stdin.write((json.dumps(payload, ensure_ascii=False) + '\n').encode())
        await proc.stdin.drain()
        while True:
            msg = json.loads(await proc.stdout.readline())
            if msg.get('id') != token:
                raise RuntimeError('Unexpected voice response')
            if msg['type'] == 'chunk':
                data = base64.b64decode(msg['pcm'], validate=True)
                if msg['seq'] != clip.input_chunks or not data or len(data) % 2:
                    raise RuntimeError('Invalid audio chunk')
                clip.append(data)
            elif msg['type'] == 'end':
                if not clip.input_samples or msg['samples'] != clip.input_samples:
                    raise RuntimeError('Invalid audio length')
                return
            elif msg['type'] != 'progress':
                raise RuntimeError('Speech worker failed')

    async def fallback(self, text, clip):
        # Preserve the single-file CLI for installations without protocol 4.
        with tempfile.TemporaryDirectory() as folder:
            dest = Path(folder) / 'clip.wav'
            proc = await asyncio.create_subprocess_exec(
                self.exe, 'tts', self.model, *self.options, '-o', str(dest),
                stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.DEVNULL,
                stderr=asyncio.subprocess.DEVNULL)
            try:
                await asyncio.wait_for(proc.communicate((text + '\n').encode()), 20)
            finally:
                if proc.returncode is None:
                    proc.kill()
                    await proc.wait()
            with wave.open(str(dest), 'rb') as audio:
                clip.append(audio.readframes(audio.getnframes()))

    async def generate(self, token, text, clip):
        try:
            async with self.lock:
                try:
                    await self.start_worker()
                    await asyncio.wait_for(self.request(token, text, clip), 22)
                except Exception as error:
                    self.state = 'fallback'
                    print('Voice worker failed:', type(error).__name__)
                    await self.stop_worker()
                    if clip.input_samples:
                        raise
                    await self.fallback(text, clip)
                clip.finish()
        except Exception as error:
            clip.failed = True
            print('Voice synthesis failed:', type(error).__name__)
        finally:
            clip.complete = True
            clip.changed.set()

