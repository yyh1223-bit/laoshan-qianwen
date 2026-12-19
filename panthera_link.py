"""Single-owner, loopback link. Only the desktop worker knows joint targets."""
import asyncio
import json
import math
import os
import secrets
import time
from pathlib import Path
from contextlib import suppress

from fastapi import WebSocketDisconnect


class PantheraLink:
    def __init__(self, emit):
        self.emit = emit
        self.keyfile = Path(os.environ.get('LOCALAPPDATA', Path.home())) / 'PantheraHT' / 'stage-link.json'
        self.peer = self.owner = None
        self.state = 'offline'
        self.round = self.last_beat = 0
        self.lock = asyncio.Lock()

    @property
    def status(self):
        if self.state == 'offline':
            return 'demo'
        return 'panthera' if self.peer and self.state != 'fault' else 'fault'

    def finish(self, fault=False):
        if self.owner is not None and fault:
            self.emit(self.owner, dict(kind='wrist', event='fault', round=self.round))
        self.owner = None
        self.state = 'fault' if fault else 'idle'

    async def send(self, action):
        await asyncio.wait_for(self.peer.send_json(dict(action=action, round=self.round)), .4)

    async def release(self, q):
        async with self.lock:
            if q is self.owner and self.peer:
                self.owner = None
                self.state = 'stopping'
                with suppress(Exception):
                    await self.send('cancel')

    async def command(self, q, action, n):
        if action == 'cancel':
            if n == self.round:
                await self.release(q)
            return
        async with self.lock:
            if action == 'beat':
                if q is self.owner and n == self.round:
                    self.last_beat = time.monotonic()
                return
            if action == 'pose' and self.state == 'idle' and self.peer:
                self.owner, self.round = q, n
                self.state = 'posing'
                self.last_beat = time.monotonic()
            elif (action == 'shake' and self.state == 'posed' and q is self.owner
                  and n == self.round and time.monotonic()-self.last_beat < 1.2):
                self.state = 'shaking'
            else:
                self.emit(q, dict(kind='wrist', event='fault', round=n))
                return
            try:
                await self.send(action)
            except Exception:
                self.finish(True)

    async def accept(self, sock):
        try:
            auth = json.loads(self.keyfile.read_text('utf-8'))
            if (not auth['client'] or not secrets.compare_digest(
                    sock.headers.get('authorization',''), 'Bearer '+auth['client'])):
                raise ValueError()
        except (OSError, ValueError, KeyError, TypeError):
            await sock.close()
            return
        if self.peer is not None or sock.headers.get('origin'):
            await sock.close()
            return
        self.peer = sock
        self.state = 'connecting'
        try:
            await sock.accept()
            await sock.send_json(dict(action='hello', proof=auth['server']))
            if (await asyncio.wait_for(sock.receive_json(), 2)).get('event') != 'ready':
                return
            self.state = 'idle'
            sent = 0
            while True:
                packet = await asyncio.wait_for(sock.receive_json(), 1.2)
                event = packet.get('event')
                now = time.monotonic()
                async with self.lock:
                    if self.owner is not None and now-self.last_beat > 1.2:
                        await self.send('cancel')
                        self.finish(True)
                        return
                    if now-sent >= .15:
                        await self.send('beat')
                        sent = now
                    if event == 'beat':
                        continue
                    if event == 'disabled' and self.owner is None and self.state == 'idle':
                        self.state = 'offline'
                        return
                    if packet.get('round') != self.round:
                        continue
                    if self.state == 'stopping':
                        if event == 'cancelled':
                            self.state = 'idle'
                        elif event == 'fault':
                            self.finish(True)
                        continue
                    if event == 'posed' and self.state == 'posing':
                        self.state = 'posed'
                    elif event == 'angle' and self.state == 'shaking':
                        roll = packet.get('roll')
                        if type(roll) not in (int, float) or not math.isfinite(roll) or abs(roll)>25:
                            return
                    elif event == 'done' and self.state == 'shaking':
                        self.state = 'idle'
                    elif event == 'fault':
                        self.finish(True)
                        return
                    else:
                        continue
                    self.emit(self.owner, dict(kind='wrist', event=event, round=self.round,
                                               roll=packet.get('roll', 0)))
                    if event == 'done':
                        self.owner = None
        except (WebSocketDisconnect, RuntimeError, ValueError, TypeError, AttributeError, asyncio.TimeoutError, OSError):
            pass
        finally:
            if self.state != 'offline':
                self.finish(True)
            self.peer = None
            with suppress(Exception):
                await sock.close()
