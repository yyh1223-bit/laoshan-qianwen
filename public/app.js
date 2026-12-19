let phase='idle',round=Date.now(),wish='',topic='free',number=0,ws,armOn=false,armUsed=false
let epoch=0,lastAction=Date.now(),nextGreeting=0,idles=0,waitingLot=0,activeChoices=[],nextPose=0
const titles={work:'事业',love:'感情',study:'学业',money:'财运',life:'心境',free:'心愿'}
const paths={work:/工作|事业|事已|事叶|事也|事业运|事業|创业|前程|前途|公司|面试|上班|升职|转行|换岗|职场|職|仕途/,love:/感情|爱情|姻缘|缘分|喜欢|恋爱|对象|婚|桃花|复合|情感/,study:/学业|考|上学|学校|念书|读书|成绩|论文|学习|升学|學/,money:/财|钱|收入|工资|生意|理财|财富|財/,life:/心安|平安|心情|心境|烦|压力|家庭|健康|幸福|生活|焦虑/}
const cn='零一二三四五六七八九十'
const chinese=n=>n<=10?cn[n]:'十'+cn[n-10]
function readNum(s){
 const a=s.match(/[0-9]+|[零一二三四五六七八九十百两]+/)
 if(!a)return null
 const n=a[0].replace('两','二')
 if(/^\d+$/.test(n))return Number(n)
 if(n.length===1)return cn.indexOf(n)
 if(/^十[一二三四五六七八九]$/.test(n))return 10+cn.indexOf(n[1])
 if(/^[一二三四五六七八九]十[一二三四五六七八九]?$/.test(n))return cn.indexOf(n[0])*10+(cn.indexOf(n[2])>0?cn.indexOf(n[2]):0)
 if(/^[零一][零一二三四五六七八九]$/.test(n))return 10*cn.indexOf(n[0])+cn.indexOf(n[1])
 return -1
}
function change(next,hint='',choices=[]){
 cut();epoch++;lastAction=Date.now()
 phase=scene.dataset.phase=next
 if(['choose','wish','ready','mirrorWish','mirrorReady'].includes(next))wrist.begin()
 if(local)post('stage',{round,phase}).catch(()=>{})
 $('hint').textContent=hint
 $('options').replaceChildren()
 activeChoices=choices
 choices.forEach((text,i)=>{
  const b=document.createElement('button')
  if(next==='choose'){
   b.className='door'
   b.innerHTML='<svg viewBox="0 0 24 24">'+icons[i]+'</svg>'+text+'<small>'+['摇签问运','观掌问心','镜中观相'][i]+'</small>'
  }else b.textContent=text
  b.onclick=()=>{enableAudio();hear(text)}
  $('options').append(b)
 })
 return epoch
}
function arm(action){
 if(armOn&&ws?.readyState===1){ws.send(JSON.stringify({action,round}));armUsed=!['home','cancel'].includes(action)}
}
function clearStage(keepPose=false){
 const reuse=keepPose&&wrist.active()&&phase!=='shaking'
 if(!reuse)wrist.reset()
 mirror.reset()
 if(armUsed)arm('cancel')
 moving=0;waitingLot=0;lastFrame=0
 $('tube').style.transform=''
 sticks.forEach(s=>s.removeAttribute('transform'))
 $('prop').hidden=$('slip').hidden=$('result').hidden=true
 scene.classList.remove('shine')
 historyText='';spokenUrls.clear();wish='';number=0;topic='free'
 if(!reuse)round=Math.max(round+1,Date.now())
}
function idle(){
 clearStage();change('idle','试着说「请帮我算一卦」')
 lastHeard='';$('caption').textContent=LINES.invite;pose(0)
 nextGreeting=Date.now()+23000;nextPose=Date.now()+9000
}
function choose(other=false){
 change('choose','说出你想体验的方式',['抽签','看手相','看面相'])
 say([other?'mirrorChoose':'choose'])
}
function ask(again=false){
 change('wish','也可以直接说出你的心愿',['事业','感情','学业','财运','心安'])
 say([again?'rethink':'wish'])
}
function confirmWish(){
 change('ready','说「准备好了」开始摇签',['准备好了','换个心愿'])
 say(['ready'])
}
function sendWish(s){
 wish=s.slice(0,140)
 topic=Object.keys(paths).find(k=>paths[k].test(s))||'free'
 confirmWish()
}
async function startShake(){
 if(!wrist.canDraw())return
 const e=change('shaking','千问娘正在为你摇签')
 const linked=wrist.active()
 if(linked){
  $('caption').textContent='客官稍候，待我备好签筒。'
  if(!await wrist.ready()||epoch!==e)return
 }
 pose(2)
 $('caption').textContent='且看这一指……'
 await sleep(1550);if(epoch!==e)return
 $('prop').hidden=false;scene.classList.add('shine')
 const spoken=say(['show'],null)
 await sleep(1020);if(epoch!==e)return
 lastKnock=-1;moving=performance.now()
 const finished=linked?wrist.shake():sleep(4510)
 requestAnimationFrame(sway)
 if(!linked)arm('shake')
 await sleep(900);if(epoch!==e)return
 clips[2].classList.remove('point')
 await sleep(1220);if(epoch!==e)return
 pose(0)
 await Promise.all([finished,spoken]);if(epoch!==e)return
 scene.classList.remove('shine')
 if(waitingLot)return reveal(waitingLot)
 change('take','说「抽好了」或念出签号 · 一至十八')
 $('caption').textContent=LINES.drawn
 if(!armed)say(['drawn'])
 else setTimeout(()=>{if(phase==='take'&&epoch===e+1&&!thinking&&!level)say(['drawn'])},9000)
}
const meanings=['顺着眼下的机会，把第一步走出去。','身边有可借的力，开口问问，会有回音。','潮水会回头，你也可以停下来想一想。','别人的进度，不能替你定下时辰。','眼下只管脚下这一级，山顶自会露出来。','松一松手里的事，给自己一点空隙。','一句坦白的话，能让僵局有了转机。','等风的时候，也可以先把帆升起来。','杂音静下来，才听得见自己的主意。','各人有各人的渡口，无须赶别人的船。','前路不必一眼望尽，走一步就多见一景。','细小的付出，也在悄悄改变结果。','先跟着心里的那点光走一程。','让人知道你的心意，才有机会同行。','事情不必塞满，留些空白才好转身。','找个愿意听的人，试着把话说开。','眼下的练习，正是为长路添灯。','慢一点养足精神，再去做那件难事。']
let historyText=''
const spokenUrls=new Map()
function externalReading(question=''){
 const [name,poem]=LOTS[number-1]
 const session=round
 return post('reading',{number,name,poem,wish,question,previous:historyText}).then(r=>r.json()).then(r=>{
  if(round!==session)return ''
  historyText=(historyText+question+' '+r.text).slice(-300)
  if(r.token)spokenUrls.set(r.text,'/api/spoken/'+r.token)
  return r.text
 }).catch(()=>'')
}
async function reveal(n){
 if(!Number.isInteger(n)||n<1||n>18){say(['invalid']);return}
 const e=change('revealing','一签已定')
 moving=0;armUsed&&arm('home')
 number=n;historyText='';spokenUrls.clear()
 const [name,poem,good,bad]=LOTS[n-1]
 const cloud=config.reading?externalReading():null
 $('prop').hidden=true;$('slip').hidden=false;$('slip').textContent='第'+chinese(n)+'签'
 $('caption').textContent='且让我瞧瞧……';pose(5);knock()
 await sleep(1320);if(epoch!==e)return
 $('slip').hidden=true;$('result').hidden=false
 $('serial').textContent='第'+chinese(n)+'签';$('lot').textContent=name
 $('subject').textContent='所问 · '+(topic==='free'?wish:titles[topic])
 $('poem').textContent=poem;$('good').textContent=good;$('bad').textContent=bad
 $('reading').textContent=meanings[n-1]+LINES[topic]
 const turn=change('result','可说「下一步」「给我提醒」或「谢谢」')
 let answer=''
 const update=cloud?.then(s=>{if(epoch===turn&&s){answer=s;$('reading').textContent=s}})
 await say(['lot'+n])
 if(epoch!==turn)return
 if(update)await update
 if(epoch!==turn)return
 await say([answer||topic,'more'])
 if(epoch===turn)lastAction=Date.now()
}
async function follow(s){
 const e=change('follow','可说「再问一件事」「再来一签」或「谢谢」')
 const key=/小心|注意|提醒|忌|当心|避免/.test(s)?'caution':'next'+topic[0].toUpperCase()+topic.slice(1)
 if(config.reading)$('caption').textContent='容我再细想一想……'
 const a=config.reading?await externalReading(s):''
 if(e!==epoch)return
 $('reading').textContent=a||LINES[key]
 await say([a||key,'end'])
 if(e===epoch)lastAction=Date.now()
}
async function farewell(){
 const closing=mirror.mode?'mirrorBye':'bye'
 if(moving||armUsed||mirror.mode||wrist.active())clearStage()
 const e=change('bye','山海有期，来日再会')
 await say([closing],5);await sleep(1300)
 if(epoch===e)idle()
}
function hear(raw){
 if(typeof raw!=='string')return
 let s=raw.normalize('NFKC').replace(/[\s，。！、？,.!?「」]/g,'').replace(/抽[只支个一张根]*[千籤签钱前牵]|抽之前|求[签千籤]|摇签|搖籤|抽籤/g,'抽签').replace(/準備/g,'准备').replace(/好了嗎/,'好了吗').replace(/算[个一]*[挂卦瓜光]/g,'算卦').replace(/手像|首相|手象/g,'手相').replace(/面向|面像|面象/g,'面相')
 if(!s)return
 lastHeard=raw;lastAction=Date.now()
 const drawing=s.includes('抽签'),wake=/算卦|算算|卜卦|卜一卦|算命|千问娘|千問娘|帮我算|幫我算|算一下|占卜/.test(s)
 if(/重新开始|回到待机|返回待机/.test(s))return idle()
 if(phase==='armError')return
 if(wrist.active()&&(/停止|停下|别摇|不要摇|暂停/.test(s)||phase==='shaking'&&/取消|等一下/.test(s)))return idle()
 if(phase!=='idle'&&/再见|再見|谢谢|謝謝|告辞|不问了|不用了|没有了|结束|到这里|退出|不抽了|再会|拜拜/.test(s))return farewell()
 if(mirror.mode && mirror.handle(s))return
 if(phase==='choose' && /^(第二个?|二|2)$/.test(s))s='看手相'
 if(phase==='choose' && /^(第三个?|三|3)$/.test(s))s='看面相'
 if(/手相|掌纹|看手掌|观掌|面相|看脸|观相|看相貌/.test(s)&&!drawing){
  const kind=/手相|掌纹|看手掌|观掌/.test(s)?'palm':'face'
  const oldWish=phase==='choose'?wish:''
  const detail=s.replace(/^.*?(?:手相|掌纹|看手掌|观掌|面相|看脸|观相|看相貌)/,'')
  const subject=Object.values(paths).some(r=>r.test(s))?s:(detail.length>=3?detail:oldWish)
  if(phase==='shaking'&&wrist.active())return idle()
  clearStage(true)
  if(typeof window.Laoshan.plugins[kind]==='function'){idle();return window.Laoshan.plugins[kind]({say,idle})}
  return mirror.begin(kind,subject)
 }
 if(phase==='idle'&&!drawing&&!wake&&!/来一卦|来一挂/.test(s))return
 if(/不想抽|先别抽|不抽签|不要抽/.test(s)){if(phase==='shaking'||phase==='take')return idle();return choose()}
 if(phase==='shaking'||phase==='take'){
  if(/还没|没抽|沒抽|等一下/.test(s))return
  const done=/抽好|抽完|抽了|抽到|拿好|拿到|取好|选好|好了|出好|冲好|筹好|出签|开签|解签/.test(s)
  const n=readNum(s.replace(/一[根支张个](?=.*第)/g,''))
  if(n!==null&&!(done&&/一[根支张个]/.test(s)&&!/[第号號]/.test(s))){
   if(n<1||n>18){if(phase==='take')say(['invalid']);return}
   if(phase==='shaking'){waitingLot ||= n;return}
   return reveal(n)
  }
  if(done&&phase==='take')return reveal(1+Math.floor(Math.random()*18))
  if(phase==='take')say(['drawn'])
  return
 }
 if(phase==='revealing'||phase==='bye')return
 if(['follow','result'].includes(phase)){
  if(/不想|不用|没了|没问题|沒了|够了|^不$|^没有$|不必|不需要/.test(s))return farewell()
  if((phase==='follow'&&/^(想|好|要|好啊|可以|想啊|好呀)$/.test(s))||/再来|再问|换个|换一|重来|重新抽|再抽|再算|再求|再来一签/.test(s)||drawing){
   clearStage()
   if(Object.values(paths).some(r=>r.test(s)))return sendWish(s)
   return ask(true)
  }
  if(/重听|再念|再读/.test(s)){
   const reading=$('reading').textContent
   return say(['lot'+number,spokenUrls.has(reading)?reading:topic,'more'])
  }
  return follow(s)
 }
 if(phase==='ready'){
  if(/换|重选|改问/.test(s))return ask(true)
  if(/没|沒|不|稍|等|别|未|吗|嗎|是否|能否|[?？]/.test(s+raw))return say(['wait'])
  if(wrist.active()&&!/^(?:我|我们|我已经|我们已经|已经|都|嗯|好)?(?:准备好[了啦]?|准备就绪|可以[了啦]?|可以开始了?|开始(?:摇签|抽签)?[吧了]?|好啦|好了|来吧|摇吧|就绪|好[的呀啊]?|行|是的)$/.test(s)){
   if(Object.values(paths).some(r=>r.test(s)))return sendWish(s)
   return confirmWish()
  }
  if(/准备好|準備好|可以|开始|好啦|好了|来吧|摇吧|就绪|^好[的呀啊]?$|^行$|^是的$/.test(s))return startShake()
  if(Object.values(paths).some(r=>r.test(s)))return sendWish(s)
  return confirmWish()
 }
 const hasTopic=Object.values(paths).some(r=>r.test(s))
 if(phase==='idle'&&!drawing){if(hasTopic)wish=s;return choose()}
 if(phase==='choose'&&!drawing&&!hasTopic&&!/第一|^一$|^1$|抽|签|籤|求一/.test(s))return choose()
 if(drawing||phase==='choose'){
  const rest=s.replace(/.*?抽签/,'').replace(/请|帮我|我想|算卦|吧|一下|好了|我要|想要|先|第一个|^一$|^1$|^问$/g,'')
  if(hasTopic)return sendWish(s)
  if(rest.length>=3)return sendWish(rest)
  return wish?sendWish(wish):ask()
 }
 if(phase==='wish')return sendWish(s)
}
window.Laoshan={hear,plugins:{},get state(){return {phase,round,number,topic,mode:mirror.mode||'draw'}},event(data){
 if(data.kind==='speech')return routeVoice(data.text)
 if(data.kind==='arm'){if(!data.ok)notify('机械臂未响应');return}
 if(data.kind==='status'){armOn=data.arm==='ready';wrist.status(data.arm);return}
 if(data.kind==='wrist')return wrist.receive(data)
 if(data.round!==undefined&&data.round!==round)return
 if(data.kind==='motion'&&Number.isFinite(data.roll)){roll=data.roll;lastFrame=performance.now()}
 if(data.kind==='lot'&&Number.isInteger(data.number)&&data.number>=1&&data.number<=18){
  if(phase==='shaking')waitingLot ||= data.number
  else if(phase==='take')reveal(data.number)
 }
}}
function connect(){
 if(!local)return
 ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws')
 ws.onmessage=e=>window.Laoshan.event(JSON.parse(e.data))
 ws.onclose=()=>{armOn=false;wrist.status('fault');setTimeout(connect,2400)}
}
function openSettings(){
 check()
 $('status').textContent=(armed?(stream?'本机识音':'浏览器识音'):'麦克风未开启')+(config.deepseek?' · DeepSeek':'')+' · '+(config.voice?'实时配音':({ready:'Serena 流式配音',warming:'语音预热中',fallback:'本地整句配音'}[config.voiceState]||'本地配音'))+' · '+wrist.label
 $('heard').textContent='最近听到　'+(lastHeard||'—')
 $('panel').showModal()
}
$('close').onclick=()=>$('panel').close()
$('settings').onclick=openSettings
$('reset').onclick=()=>{$('panel').close();idle()}
$('test').onsubmit=e=>{e.preventDefault();enableAudio();$('panel').close();hear($('phrase').value);$('phrase').value=''}
$('full').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen?.().catch(()=>{})}
$('tube').onclick=()=>{if(phase==='take')hear('抽好了')}
document.addEventListener('keydown',e=>{
 if(e.key.toLowerCase()==='h'&&e.target.tagName!=='INPUT')return $('panel').open?$('panel').close():openSettings()
 if($('panel').open||e.repeat)return
 if(e.key.toLowerCase()==='f')return $('full').click()
 if(e.key==='Escape')return idle()
 if(e.key===' '){
  e.preventDefault();enableAudio()
  const line={idle:'请帮我算一卦',choose:'抽签',wish:'事业',ready:'准备好了',take:'抽好了',result:'下一步',follow:'谢谢'}[phase]
  if(line)hear(line)
  else if(mirror.mode && activeChoices.length)hear(activeChoices[0])
 }else if(/^[1-5]$/.test(e.key)&&activeChoices[Number(e.key)-1])hear(activeChoices[Number(e.key)-1])
})
setInterval(()=>{
 if($('panel').open||document.hidden||playing||level||thinking)return
 const now=Date.now()
 if(phase==='idle'){
  if(now>nextGreeting&&armed){say([['greet','hello','invite'][idles++%3]]);nextGreeting=now+30000;nextPose=now+15000}
  else if(now>nextPose){pose(Math.random()>.5?5:4);nextPose=now+18000;const e=epoch;setTimeout(()=>{if(e===epoch&&!playing)pose(0)},7800)}
 }else if(phase!=='bye'&&now-lastAction>(['result','follow'].includes(phase)?35000:80000))farewell()
},500)
connect();idle()
