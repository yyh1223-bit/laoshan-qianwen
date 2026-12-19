const local=location.protocol==='http:'||location.protocol==='https:'
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
let config={}, ac,stream,processor,source,recognition,armed=false,muted=false,playing=false,thinking=false,blockUntil=0
let voiceId=0,done,objectURL='',lastHeard='',level=0,notice='',noticeId
const voice=$('voice'),music=$('music')
function post(url,data,ms=8500){
 const raw=data instanceof Int16Array
 return fetch('/api/'+url,{method:'POST',headers:{'Content-Type':raw?'application/octet-stream':'application/json'},body:raw?data:JSON.stringify(data),signal:AbortSignal.timeout(ms)}).then(r=>{if(!r.ok)throw Error(r.status);return r})
}
async function check(){
 if(!local)return
 try{config=await (await fetch('/api/status')).json();if(config.asr==='loading'||config.voiceState==='warming')setTimeout(check,1300)}catch{}
}
check()
function knock(){
 if(!ac||muted)return
 for(let n=0;n<3;n++){
  const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+n*.024
  o.frequency.value=530+Math.random()*470
  o.type='triangle';g.gain.setValueAtTime(.057,t);g.gain.exponentialRampToValueAtTime(.0001,t+.065)
  o.connect(g).connect(ac.destination);o.start(t);o.stop(t+.07)
 }
}
function notify(s){notice=s;clearTimeout(noticeId);noticeId=setTimeout(()=>{notice='';micUI()},3400);micUI()}
function micUI(){
 $('label').textContent=notice||(thinking?'听清了…':playing?'千问娘说话中':armed?(level?'听到了…':'我在听'):'开启语音')
 $('mic').classList.toggle('on',playing||armed)
 $('mic').ariaLabel=playing?'略过当前对白':armed?'语音已开启，查看设置':'开启语音'
}
function enableAudio(){
 if(!window.AudioContext)return
 if(!ac)ac=new AudioContext()
 ac.resume().catch(()=>{})
 music.volume=playing?.035:.095
 if(!muted)music.play().catch(()=>{})
}
// Schedule successive 24 kHz mono buffers on the same audio clock.
let activeSpeech=null
async function playLocalStream(url,id){
 if(!window.AudioContext)return false
 if(!ac)ac=new AudioContext()
 const controller=new AbortController()
 const nodes=new Set()
 const gain=ac.createGain()
 gain.gain.value=muted?0:1
 gain.connect(ac.destination)
 const playback={gain,stop(){
  controller.abort()
  for(const node of nodes)node.stop()
  gain.disconnect()
 }}
 activeSpeech=playback
 const timer=setTimeout(()=>playback.stop(),60000)
 let nextTime=0,carry=null,ended=false
 let finish
 const drained=new Promise(resolve=>{finish=resolve})
 const signal=controller.signal
 signal.addEventListener('abort',finish,{once:true})
 try{
  if(ac.state!=='running')await ac.resume()
  if(signal.aborted||id!==voiceId)return true
  const response=await fetch(url+'?stream=true',{signal,cache:'no-store'})
  if(!response.ok||!response.body)return false
  const rate=Number(response.headers.get('X-Sample-Rate'))
  if(rate!==24000)return false
  const reader=response.body.getReader()
  while(!signal.aborted){
   const chunk=await reader.read()
   if(chunk.done)break
   if(id!==voiceId||signal.aborted)return true
   let bytes=chunk.value
   // HTTP boundaries can split either byte of a PCM16 sample.
   if(carry!==null){
    const joined=new Uint8Array(bytes.length+1)
    joined[0]=carry
    joined.set(bytes,1)
    bytes=joined
    carry=null
   }
   if(bytes.length%2)carry=bytes[bytes.length-1]
   const count=Math.floor(bytes.length/2)
   if(!count)continue
   const samples=new DataView(bytes.buffer,bytes.byteOffset,count*2)
   const buffer=ac.createBuffer(1,count,rate)
   const channel=buffer.getChannelData(0)
   for(let i=0;i<count;i++)channel[i]=samples.getInt16(i*2,true)/32768
   const node=ac.createBufferSource()
   node.buffer=buffer
   node.connect(gain)
   nodes.add(node)
   node.onended=()=>{
    nodes.delete(node)
    node.disconnect()
    if(ended&&!nodes.size)finish()
   }
   if(nextTime<ac.currentTime||!nextTime)nextTime=ac.currentTime+.045
   node.start(nextTime)
   nextTime+=buffer.duration
  }
  ended=true
  if(nodes.size)await drained
  return nextTime>0||signal.aborted
 }catch{
  // A browser without a working stream can still use the WAV endpoint.
  return signal.aborted||nextTime>0
 }finally{
  clearTimeout(timer)
  playback.stop()
  if(activeSpeech===playback)activeSpeech=null
 }
}


function cut(){
 activeSpeech?.stop()
 ++voiceId
 if(done)done()
 voice.pause()
 if(objectURL){URL.revokeObjectURL(objectURL);objectURL=''}
 playing=false;blockUntil=Date.now()+360;music.volume=.095;micUI()
}
async function say(keys,action=3){
 cut()
 const id=voiceId
 playing=true;micUI();music.volume=.032
 if(action!==null)pose(action)
 for(const key of keys){
  if(id!==voiceId)return false
  const phrase=Object.hasOwn(LINES,key)?LINES[key]:key
  $('caption').textContent=phrase.length>30?(mirror.mode?'客官，听我慢慢道来。':'且听我为你细解这一签。'):phrase
  let url=LINES[key]?'assets/voice/'+key+'.wav':spokenUrls.get(key)||''
  if(config.voice&&!muted){
   try{
    const blob=await (await post('tts',{text:phrase},4500)).blob()
    if(id!==voiceId)return false
    if(objectURL)URL.revokeObjectURL(objectURL)
    url=objectURL=URL.createObjectURL(blob)
   }catch{}
  }
  if(id!==voiceId)return false
  if(muted||!url){await sleep(Math.max(1650,phrase.length*165));continue}
  if(url.startsWith('/api/spoken/')){
   const streamed=await playLocalStream(url,id)
   if(id!==voiceId)return false
   if(streamed)continue
  }
  const play=src=>new Promise(resolve=>{
   let timer
   const finish=ok=>{clearTimeout(timer);voice.onended=voice.onerror=null;done=null;resolve(ok)}
   done=()=>finish(true)
   voice.onended=()=>finish(true);voice.onerror=()=>finish(false)
   timer=setTimeout(()=>finish(false),src.includes("/api/spoken/")?48000:24000)
   voice.src=src;voice.play().catch(()=>{if(id===voiceId&&done)finish(false)})
  })
  if(!await play(url)&&id===voiceId){
   if(!(url.startsWith('blob:')&&LINES[key]&&await play('assets/voice/'+key+'.wav')))await sleep(3200)
  }
 }
 if(id!==voiceId)return false
 cut()
 if(action!==null)pose(0)
 return true
}
function allowed(){return armed&&!playing&&!thinking&&Date.now()>blockUntil&&!$('panel').open&&!document.hidden}
function stopMic(){
 armed=false;level=0;thinking=false
 recognition?.abort();recognition=null
 stream?.getTracks().forEach(t=>t.stop());stream=null
 processor?.disconnect();source?.disconnect();processor=source=null;micUI()
}
async function routeVoice(text){
 if(mirror.mode){hear(text);return}
 const intent=window.Laoshan.plugins.intent||(config.deepseek&&phase!=='idle'&& !/抽签|手相|面相|谢谢|再见|准备好|待机/.test(text)?async data=>{
  const {intent}=await (await post('intent',data,2550)).json()
  if(intent==='抽签')return phase==='choose'?'抽签'+text:text
  return ['手相','面相'].includes(intent)?intent+text:text
 }:null)
 const rev=epoch
 if(intent&&['idle','choose','wish'].includes(phase)){
  try{
   const line=await Promise.race([intent({text,phase}),sleep(2600)])
   if(typeof line==='string'&&line.trim())text=line
  }catch{}
 }
 if(rev===epoch)hear(text)
}
async function startMic(){
 enableAudio()
 if(armed)return
 try{
  if(local&&!config.asr)await check()
  if(local&&config.asr==='loading'){notify('正在唤醒语音');for(let n=0;n<20&&config.asr==='loading';n++)await sleep(500)}
  if(config.asr!=='ready'){
   const R=window.SpeechRecognition||window.webkitSpeechRecognition
   if(!R)throw Error()
   const r=recognition=new R();r.lang='zh-CN';r.continuous=true
   r.onresult=e=>{if(allowed())routeVoice(e.results[e.resultIndex][0].transcript)}
   r.onend=()=>{if(armed&&recognition===r)setTimeout(()=>{if(armed&&recognition===r)try{r.start()}catch{}},500)}
   r.onerror=e=>{if(!['aborted','no-speech'].includes(e.error)){stopMic();notify('请用 Start.cmd 启动')}}
   r.start()
  }else{
   stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
   stream.getAudioTracks()[0].onended=()=>{stopMic();notify('麦克风已断开')}
   source=ac.createMediaStreamSource(stream)
   processor=ac.createScriptProcessor(2048,1,1)
   const rate=ac.sampleRate
   let chunks=[],quiet=0,total=0,hot=0,noise=.0025,session=stream
   processor.onaudioprocess=async e=>{
    if(!allowed()){chunks=[];total=quiet=hot=level=0;return}
    const buf=e.inputBuffer.getChannelData(0).slice()
    let v=0;for(const x of buf)v+=x*x
    v=Math.sqrt(v/buf.length)
    const loud=v>Math.max(.008,Math.min(.035,noise*3))
    chunks.push(buf)
    if(!loud&&!hot){noise=noise*.95+.05*v;if(chunks.length>6)chunks.shift();return}
    if(loud){hot+=buf.length;quiet=0}else quiet+=buf.length
    total+=buf.length
    if(!level&&hot>rate*.09){level=1;micUI()}
    if(quiet<rate*.65&&total<rate*10)return
    const frames=chunks,count=hot
    chunks=[];total=quiet=hot=level=0;micUI()
    if(count<rate*.15)return
    const raw=new Float32Array(frames.length*buf.length)
    frames.forEach((c,i)=>raw.set(c,i*buf.length))
    const pcm=new Int16Array(Math.floor(raw.length*16000/rate))
    for(let i=0;i<pcm.length;i++)pcm[i]=Math.round(Math.max(-1,Math.min(1,raw[Math.floor(i*rate/16000)]))*32767)
    thinking=true;micUI()
    const seq=voiceId
    try{
     const {text}=await (await post('asr',pcm,15000)).json()
     if(stream===session&&seq===voiceId&&text)await routeVoice(text)
    }catch{notify('请再说一次')}finally{thinking=false;micUI()}
   }
   source.connect(processor);processor.connect(ac.destination)
  }
  armed=true;notice='';micUI()
  if(phase==='idle')say(['invite'])
 }catch{stopMic();notify('请允许使用麦克风')}
}
$('sound').onclick=()=>{muted=!muted;if(activeSpeech)activeSpeech.gain.gain.value=muted?0:1;voice.muted=music.muted=muted;scene.classList.toggle('mute',muted);$('sound').ariaLabel=muted?'打开声音':'静音';if(!muted)enableAudio()}
$('mic').onclick=()=>{if(playing){cut();if(phase!=='shaking')pose(0);if(armed)return}if(!armed)startMic();else openSettings()}
$('off').onclick=()=>{stopMic();$('panel').close()}

window.addEventListener('pagehide',cut)
