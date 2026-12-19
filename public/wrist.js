// Each conversation owns one pose request and at most one shake.
const wrist=(()=>{
 let mode='unknown',state='off',pending,timeout,heartbeat,angle=0,lastSign=0
 const active=()=>['posing','posed','shaking'].includes(state)
 function send(action){
  if(ws?.readyState!==1)return false
  ws.send(JSON.stringify({panthera:true,action,round}))
  return true
 }
 function settle(ok){
  clearTimeout(timeout)
  pending?.(ok)
  pending=null
 }
 function reset(){
  if(active())send('cancel')
  clearInterval(heartbeat)
  settle(false)
  state='off';angle=lastSign=0
 }
 function fault(){
  if(!active())return
  reset()
  state='fault'
  moving=0;waitingLot=0
  $('prop').hidden=true
  scene.classList.remove('shine')
  if(mirror.mode){notify('机械臂联动中断');return}
  change('armError','请工作人员检查控制台，恢复后说「回到待机」',['回到待机'])
  pose(0)
  $('caption').textContent='客官且慢，待我安顿好签筒。'
 }
 function begin(){
  if(state!=='off'||document.hidden)return
  if(mode==='demo'||mode==='ready'||!local){state='demo';return}
  state='posing'
  if(mode!=='panthera'||!send('pose')){queueMicrotask(fault);return}
  heartbeat=setInterval(()=>{if(!send('beat'))fault()},240)
  timeout=setTimeout(fault,32000)
 }
 function receive(data){
  if(data.round!==round||!active())return
  if(data.event==='fault')return fault()
  if(state==='posing'&&data.event==='posed'){
   state='posed';settle(true)
  }else if(state==='shaking'&&data.event==='angle'&&Number.isFinite(data.roll)){
   angle=Math.max(-25,Math.min(25,data.roll))
   const sign=Math.sign(angle)
   if(Math.abs(angle)>1.6&&sign!==lastSign){lastSign=sign;knock()}
  }else if(state==='shaking'&&data.event==='done'){
   clearInterval(heartbeat)
   state='done';angle=0;moving=0
   $('tube').style.transform=''
   sticks.forEach(s=>s.removeAttribute('transform'))
   settle(true)
  }
 }
 function status(next){
  mode=next
  if(active()&&next!=='panthera')fault()
 }
 function canDraw(){
  if(document.hidden)return false
  if(active()||state==='demo'&&!['panthera','fault'].includes(mode))return true
  change('armError','联动状态已变化，请说「回到待机」后重新开始',['回到待机'])
  $('caption').textContent='客官，咱们重新来过。'
  return false
 }
 function shake(){
  return new Promise(resolve=>{
   pending=resolve
   state='shaking'
   timeout=setTimeout(fault,45000)
   if(!send('shake'))fault()
  })
 }
 function leave(){if(active())idle()}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)leave()})
 window.addEventListener('pagehide',leave)
 return {begin,receive,reset,status,shake,active,canDraw,
  ready:()=>state==='posing'?new Promise(r=>{pending=r}):Promise.resolve(state==='posed'),
  get angle(){return state==='shaking'?angle:null},
  get linked(){return mode==='panthera'},
  get label(){return mode==='panthera'?'Panthera · 姿势 4 联动':mode==='ready'?'机械臂已接入':mode==='demo'?'模拟摇签':'机械臂未就绪'}
 }
})()
