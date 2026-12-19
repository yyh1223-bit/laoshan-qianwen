// One mirror session owns the camera, the frozen frame and the visible reading.
const mirror = (() => {
 const view = $('mirror')
 const video = $('camera')
 const still = $('still')
 const hint = $('positionHint')
 const message = $('message')
 const cameraButton = $('switchCamera')
 const detectors = new Map()
 const root = 'assets/vision/'
 const preview = document.createElement('canvas')
 preview.width = preview.height = 352
 let mode = '', seen = '', previous = '', subject = '', lastQuestion = ''
 let captureStream, detector, tick, pending
 let loadingDetector=false
 let cameraId = '', devices = [], latest = null
 let localPose = '', localLine = ''
 const palm = () => mode === 'palm'
 const title = () => palm() ? '掌心小笺' : '镜中小笺'

 function prepare(kind){
  if(!local)return Promise.resolve(null)
  if(!detectors.has(kind)){
   const loading = import('./assets/vision/vision.js').then(async lib => {
    const files = await lib.FilesetResolver.forVisionTasks(new URL(root+'wasm',location.href).href)
    if(kind==='palm'){
     return lib.HandLandmarker.createFromOptions(files,{
      baseOptions:{modelAssetPath:root+'hand_landmarker.task'},numHands:2,runningMode:'VIDEO'
     })
    }
    return lib.FaceDetector.createFromOptions(files,{
     baseOptions:{modelAssetPath:root+'face.tflite'},runningMode:'VIDEO',minDetectionConfidence:.55
    })
   }).catch(()=>{detectors.delete(kind);return null})
   detectors.set(kind,loading)
  }
  return detectors.get(kind)
 }

 function release(){
  clearInterval(tick)
  captureStream?.getTracks().forEach(track=>track.stop())
  captureStream=null
  video.srcObject=null
  cameraButton.hidden=true
  detector=null
  loadingDetector=false
  latest=null
  preview.width=preview.width
 }
 function forgetFrame(){
  still.hidden=true
  still.width=still.height=0
  view.hidden=true
  hint.textContent=''
  view.classList.remove('aligned')
 }
 function reset(){
  pending?.abort()
  pending=null
  release()
  forgetFrame()
  mode=subject=seen=previous=lastQuestion=''
  localPose=localLine=''
  message.hidden=true
  $('observation').textContent=$('advice').textContent=''
  delete scene.dataset.mirror
 }
 function leave(){
  clearStage(true)
  choose(true)
 }
 function begin(kind,detail){
  mode=scene.dataset.mirror=kind
  prepare(kind)
  if(detail)return ready(detail)
  change('mirrorWish','说出心愿，也可以说「随便看看」',['事业','感情','学业','财运','心安'])
  say(['mirrorWish'])
 }
 function ready(detail){
  subject=detail.slice(0,140)
  change('mirrorReady','说「准备好了」开启取景',['准备好了','换个心愿','返回'])
  say([palm()?'palmReady':'faceReady'],palm()?1:3)
 }
 function fail(key,description){
  release()
  forgetFrame()
  const failedFollow = key==='visionFail' && !message.hidden
  change('mirrorError',description,failedFollow?['再问一次','返回']:['重新取景','抽签','返回'])
  say([key])
 }

 // Match the square object-fit crop, excluding the corners outside the round preview.
 function sample(canvas){
  const {videoWidth:w,videoHeight:h}=video
  const side=Math.min(w,h)
  const size=canvas.width
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.fillStyle='#11282d'
  ctx.fillRect(0,0,size,size)
  ctx.save()
  ctx.beginPath()
  ctx.arc(size/2,size/2,size/2,0,Math.PI*2)
  ctx.clip()
  ctx.drawImage(video,(w-side)/2,(h-side)/2,side,side,0,0,size,size)
  ctx.restore()
 }
 function inspect(){
  if(!video.videoWidth||video.readyState<2)return {hint:'镜头准备中'}
  if(loadingDetector)return {hint:'正在准备取景'}
  if(!detector)return {ok:true,hint:palm()?'掌心朝前，五指展开':'请一人正对镜头'}
  sample(preview)
  let result
  try{result=detector.detectForVideo(preview,performance.now())}
  catch{detector=null;return {hint:'请对准圆镜'}}
  if(palm()){
   const hands=result.landmarks
   if(hands.length!==1)return {hint:hands.length?'请只伸出一只手':'请把掌心放入圆镜'}
   const marks=hands[0]
   const length=i=>Math.hypot(marks[i].x-marks[0].x,marks[i].y-marks[0].y)
   if(length(9)<.19)return {hint:'请把手掌稍稍靠近'}
   if([8,12,16,20].filter(i=>length(i)>length(i-2)*1.09).length<3)return {hint:'请展开手指，掌心朝前'}
   if(marks.some(p=>Math.hypot(p.x-.5,p.y-.5)>.51))return {hint:'请稍稍退后，露出指尖和手腕'}
  }else{
   const faces=result.detections
   if(faces.length!==1)return {hint:faces.length?'请一人入镜':'请将脸移到圆镜中央'}
   const box=faces[0].boundingBox
   const width=preview.width
   if(box.width<width*.26)return {hint:'请稍微靠近镜头'}
   if(box.width>width*.8)return {hint:'请稍微远离镜头'}
   if(Math.hypot(box.originX+box.width/2-width/2,box.originY+box.height/2-width/2)>width*.17)
    return {hint:'请将脸移到圆镜中央'}
   const [a,b]=faces[0].keypoints||[]
   const tilt=a&&b?Math.abs(a.y-b.y)/Math.max(.001,Math.abs(a.x-b.x)):null
   const posture=tilt===null?'面容居于镜中':tilt>.12?'镜中双眼略有倾斜':'镜中双眼近乎水平'
   return {ok:true,hint:'已对准 · 请说「拍照」',posture}
  }
  return {ok:true,hint:'已对准 · 请说「拍照」'}
 }
 function guide(){
  latest=inspect()
  hint.textContent=latest.hint
  view.classList.toggle('aligned',!!latest.ok)
 }
 async function openCamera(device=cameraId){
  release()
  forgetFrame()
  message.hidden=true
  const id=change('mirrorOpening','首次使用请允许摄像头权限',['返回'])
  $('caption').textContent='客官，请稍候。'
  pose(palm()?1:0)
  try{
   const constraints={width:{ideal:1280},height:{ideal:960}}
   if(device)constraints.deviceId={exact:device}
   else constraints.facingMode={ideal:'user'}
   const source=await navigator.mediaDevices.getUserMedia({video:constraints,audio:false})
   if(epoch!==id){source.getTracks().forEach(t=>t.stop());return}
   captureStream=source
   const track=source.getVideoTracks()[0]
   track.onended=()=>{if(captureStream===source)fail('cameraFail','摄像头已断开，请重新连接')}
   cameraId=track.getSettings().deviceId
   video.srcObject=source
   await video.play()
   if(epoch!==id)return
   const live=change('mirrorFrame','说「拍照」将单张照片发给 DeepSeek',['拍照','返回'])
   loadingDetector=true
   view.hidden=false
   hint.textContent='请对准圆镜'
   say([palm()?'palmFrame':'faceFrame'],palm()?1:3)
   navigator.mediaDevices.enumerateDevices().then(list=>{
    if(live!==epoch)return
    devices=list.filter(d=>d.kind==='videoinput')
    cameraButton.hidden=devices.length<2
   }).catch(()=>{})
   const loaded=await prepare(mode)
   if(live!==epoch)return
   detector=loaded
   loadingDetector=false
   guide()
   tick=setInterval(guide,210)
  }catch(err){
   if(id!==epoch)return
   if(device && err.name==='OverconstrainedError')return openCamera('')
   const errors={NotAllowedError:'请在浏览器中允许摄像头权限',NotReadableError:'请关闭占用摄像头的程序',NotFoundError:'请连接摄像头，再重新取景'}
   fail('cameraFail',errors[err.name]||'镜头暂不可用，请检查摄像头')
  }
 }
 function switchCamera(){
  if(devices.length<2)return
  const i=devices.findIndex(d=>d.deviceId===cameraId)
  openCamera(devices[(i+1)%devices.length].deviceId)
 }
 cameraButton.onclick=switchCamera
 function capture(){
  if(!captureStream||video.readyState<2)return
  guide()
  if(!latest.ok){say(['mirrorHelp']);return}
  localPose=latest.posture||(palm()?'掌心朝前，五指舒展':'')
  localLine=''
  still.width=still.height=Math.min(palm()?896:512,video.videoWidth,video.videoHeight)
  sample(still)
  still.hidden=false
  release()
  const image=still.toDataURL('image/jpeg',palm() ? .91 : .82)
  previous=seen=''
  analyze({image})
 }

 function localAdvice(question){
  const topic=Object.keys(paths).find(k=>paths[k].test(question+subject))||'free'
  const next='next'+topic[0].toUpperCase()+topic.slice(1)
  const key=question&&localLine!==next?next:topic
  return {seen:seen||localPose,text:LINES[key],localKey:key}
 }

 async function requestAdvice(image,question,signal){
  const fallback=!!(localPose||seen)||palm()
  try{
   const response=await fetch('/api/mirror',{
    method:'POST',headers:{'Content-Type':'application/json'},signal,
    body:JSON.stringify({mode,wish:subject,image,question,seen,previous})
   })
   if(response.status===413||response.status===422)return {retry:true}
   if(!response.ok)throw Error('vision')
   const answer=await response.json()
   if(!answer.retry&&!answer.text)throw Error('empty')
   return answer
  }catch(error){
   if(fallback)return localAdvice(question)
   throw error
  }
 }

 async function analyze({image,question=''}){
  const follow=!!question
  lastQuestion=question
  const id=change('mirrorReading','说「取消」可返回选择')
  pose(palm()?1:5)
  hint.textContent=palm()?'细看掌纹':'端详眉眼'
  $('caption').textContent=follow?'让我想一想……':'且让我细瞧一瞧……'
  const controller=new AbortController()
  pending=controller
  const signal=controller.signal
  const timeout=setTimeout(()=>controller.abort(),!palm()&&(localPose||seen)?15000:22000)
  let soothing
  const pause=setTimeout(()=>{
   if(epoch===id)soothing=say([follow?'holdOn':'observing'],palm()?1:3)
  },1700)
  try{
   const answer=await requestAdvice(image,question,signal)
   if(id!==epoch)return
   if(answer.retry){
    fail('blurry',palm()?'掌心朝前，尽量让掌纹清晰':'请一人入镜，面向光源')
    return
   }
   if(answer.token)spokenUrls.set(answer.text,'/api/spoken/'+answer.token)
   clearTimeout(pause)
   if(soothing)await soothing
   if(epoch!==id)return
   seen=answer.seen||seen
   previous=(previous+' '+question+' '+answer.text).slice(-320)
   forgetFrame()
   const turn=change('mirrorResult','可以继续追问，或说「谢谢」',['下一步呢','重新取景','换一种'])
   localLine=answer.localKey||''
   $('messageTitle').textContent=localLine?'镜中小笺 · 本地寄语':title()
   $('observation').textContent=seen
   $('advice').textContent=answer.text
   message.hidden=false
   await say([localLine||answer.text,follow?'mirrorAgain':'moreMirror'])
   if(epoch===turn)lastAction=Date.now()
  }catch{
   if(epoch===id)fail('visionFail','解读暂时中断，可再试一次')
  }finally{
   clearTimeout(timeout)
   clearTimeout(pause)
   if(pending===controller)pending=null
  }
 }
 function handle(s){
  if(/返回|取消|换一种|换个法子|重新选择|不拍了|不看了/.test(s)){leave();return true}
  if(/抽签/.test(s)){clearStage(true);return false}
  const other=palm()?/面相|看脸|观相/:/手相|掌纹|看手掌|观掌/
  if(other.test(s)&&(!/为什么|怎样|怎么|代表|说明/.test(s)||/换成|改看/.test(s)))return false
  if(phase==='mirrorWish')ready(s)
  else if(phase==='mirrorReady'){
   if(/没|不|等|别|未/.test(s))say(['mirrorWait'])
   else if(/换|重选/.test(s))begin(mode,'')
   else if(/准备好|好了|可以|开始|来吧|就绪|^好[的呀啊]?$/.test(s))openCamera()
   else ready(s)
  }else if(phase==='mirrorFrame'){
   if(/别|不|等|没|先别|能否|怎么|如何|可以吗|拍照吗|能拍吗/.test(s))return true
   if(/换镜头|换摄像头/.test(s))switchCamera()
   else if(/拍照|拍吧|拍一张|拍摄|拍兆|排照|牌照|取像|拍好了|开始识别/.test(s))capture()
  }else if(phase==='mirrorResult'||phase==='mirrorError'){
   if(/重新取景|重拍|再拍|重新拍|再试|重试/.test(s))openCamera()
   else if(/再问一次/.test(s)&&lastQuestion)analyze({question:lastQuestion})
   else if(phase==='mirrorResult'){
    if(/再念|再读|重听/.test(s))say([localLine||$('advice').textContent])
    else if(/没了|不用|不必|没有|^不$/.test(s))farewell()
    else analyze({question:s})
   }
  }
  return true
 }
 window.addEventListener('pagehide',reset)
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&['mirrorFrame','mirrorOpening'].includes(phase))idle()
 })
 return {begin,reset,handle,get mode(){return mode}}
})()
