const $=id=>document.getElementById(id)
const scene=$('scene')
const icons=[
'<path d="M7 9 6 2m4 7V1m3 8 2-8m1 8 3-6M5 8q7 2 14 0l-2 14H7zM6 11q6 2 12 0M7 19h10"/><path d="m12 13 2 2-2 2-2-2Z"/>',
'<path d="M6 13V6a1.5 1.5 0 0 1 3 0v4-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v8q0 7-6 7-4 0-7-5l-3-5q0-3 3-1l4 5q1-3 6-3"/>',
'<ellipse cx="12" cy="9" rx="8" ry="8"/><path d="M10 17v4a2 2 0 0 0 4 0v-4M8 10l5-5m-3 8 6-6"/>']
$('tube').innerHTML=`<svg viewBox="0 0 180 286">
<defs>
<linearGradient id="lac"><stop stop-color="#3a1216"/><stop offset=".09" stop-color="#76231c"/><stop offset=".32" stop-color="#c94328"/><stop offset=".46" stop-color="#dd582e"/><stop offset=".74" stop-color="#9a271d"/><stop offset="1" stop-color="#3e1216"/></linearGradient>
<linearGradient id="g"><stop stop-color="#875026"/><stop offset=".23" stop-color="#ffc270"/><stop offset=".42" stop-color="#fff4b3"/><stop offset=".72" stop-color="#d99b49"/><stop offset="1" stop-color="#8e4d21"/></linearGradient>
<linearGradient id="b"><stop stop-color="#a16029"/><stop offset=".26" stop-color="#ffdda1"/><stop offset="1" stop-color="#e0a760"/></linearGradient>
</defs>
<ellipse cx="90" cy="125" rx="68" ry="18" fill="#3b170e" stroke="url(#g)" stroke-width="6"/>
${[-24,23,-15,12,-6,20,-19,14,-10,6,-4,0].map((a,i)=>`<g transform="translate(${90+a*1.36} ${151+i*7%23}) rotate(${a})"><g class="stick"><rect x="-7" y="-151" width="14" height="156" rx="3" stroke="#873818" fill="url(#b)"/><path d="M-6-147H6v18H-6Z" fill="#af3726"/><path d="M-6-135H6" stroke="#fbd079"/><path d="M-3-122h6m-3-4v20m-3-6 6-7m-5 20h4" stroke="#844123" stroke-width="1.6"/></g></g>`).join('')}
<path d="M22 124Q90 158 158 124L150 259Q90 286 30 259Z" fill="url(#lac)"/>
<g stroke="url(#g)" fill="none">
<path d="M22 124Q90 158 158 124M30 260Q90 287 150 260" stroke-width="10"/>
<path d="M22 137Q90 171 158 137M29 247Q90 274 151 247" stroke-width="2.5"/>
<path d="M25 170q21 0 18 13t-13 2q-3-6 4-6m120 53q-21 0-18-13t13-2q3 6-4 6M25 192h24m106 12h-24" stroke-width="2"/>
<path d="M90 153L132 205 90 255 48 205Z" fill="#561b18" stroke-width="3"/>
<path d="M90 160L126 205 90 248 54 205Z"/>
</g><text x="90" y="221" text-anchor="middle" font-size="46" fill="#ffe9a7">問</text></svg>`
for(let n=0;n<32;n++){
 let i=document.createElement('i')
 i.style.cssText=`left:${Math.random()*100}%;top:${35+Math.random()*67}%;animation-delay:-${Math.random()*8}s;width:${.21+Math.random()*.55}cqw;aspect-ratio:1`
 $('dust').append(i)
}
$('waves').innerHTML=`<svg viewBox="0 0 500 220" preserveAspectRatio="none" fill="none" stroke-width=".6">${Array.from({length:27},(_,i)=>`<path stroke="${i%6?'#50898a':'#ceab66'}" d="M-40 ${54+i*5} C65 ${56+i*8} 89 ${216-i*2} 263 ${194+i*2} S427 ${63+i*8} 550 ${80+i*5}"/>`).join('')}</svg>`
const names=['01_idle','02_inspect_palm','03_guide_shake','04_speaking','05_tsundere','06_proud'], clips=[]
let poseId=0
function pose(i){
 const id=++poseId
 let v=clips[i]
 if(!v){
  v=clips[i]=document.createElement('video')
  v.muted=v.defaultMuted=v.playsInline=v.loop=true
  v.src='assets/qianwen/'+names[i]+'_loop.mp4'
  $('film').append(v)
 }
 if(v.paused&&v.readyState)v.currentTime=0
 v.play().then(()=>{
  if(id!==poseId){if(!v.classList.contains('active'))v.pause();return}
  clips.forEach(c=>c.classList.toggle('active',c===v))
  if(i===2)setTimeout(()=>{if(id===poseId)v.classList.add('point')},280)
  setTimeout(()=>{if(id===poseId)clips.forEach(c=>{if(c!==v){c.pause();c.classList.remove('point')}})},420)
 }).catch(()=>{})
}
let moving=0,roll=0,lastFrame=0,angle=0,lastKnock=-1
const sticks=document.querySelectorAll('.stick')
function sway(now){
 if(!moving)return
 const t=(now-moving)/1000
 const live=now-lastFrame<350 && lastFrame>moving
 const amp=Math.min(1,t*4,Math.max(0,4.4-t))
 angle=wrist.angle??(live?Math.min(25,Math.max(-25,roll)):amp*Math.sin(t*12.56)*16)
 $('tube').style.transform='translateX('+angle*.16+'cqw) rotate('+angle+'deg)'
 sticks.forEach((s,i)=>s.setAttribute('transform','translate(0 '+Math.abs(angle*.72*Math.sin(13*t+i))+')'))
 if(wrist.angle===null&&amp>.12&&Math.floor(t*4)>lastKnock){lastKnock=Math.floor(t*4);knock()}
 requestAnimationFrame(sway)
}
