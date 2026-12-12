import { Vector3 } from 'three'
import { Engine, type Quality } from './diorama/engine'
import { Director } from './studio/director'
import { Inspector, type Tab } from './studio/inspector'
import { Rig } from './studio/rig'
import { preset, type View } from './studio/presets'
import { blankProject, ratios, readCamera, readProject, type Project } from './studio/project'
import { byId, focalPoint } from './studio/cast'
import { $, all, button, dialog, download, field, label, prepareUI } from './studio/elements'
import { exposeApi } from './studio/api'

prepareUI()
const params=new URLSearchParams(location.search)
// An offline export drives the playhead explicitly. Prevent background redraws
// from changing target sizes and allocating a second set of shadow maps per frame.
const offline=params.get('render')==='offline'
const app=$('app'),viewer=$('viewer'),stage=$('stage'),canvas=$<HTMLCanvasElement>('live')
const file=field('file')
const localKey='last-fight.spring-st.v1'
const initialView:View=params.get('view')==='street'?'street':params.get('view')==='subway'?'subway':'block'
let view:View|undefined=initialView
let editing=false,clean=false,dirty=true,picking=false,failed=false
let revision=0,previous=0,w=innerWidth,h=innerHeight
let engine:Engine|undefined
let statusTimer:number,saveTimer:number,peekTimer:number
let lastActive=false,modified=false
const d=new Director(preset(initialView,w,h))
d.p.frame=Math.min(d.p.length-1,Math.max(0,Math.round(Number(params.get('frame'))||0)))
d.playing=!offline&&!params.has('frame')&&!params.has('paused')&&!matchMedia('(prefers-reduced-motion: reduce)').matches

function toast(message:string) {
  clearTimeout(statusTimer)
  $('status').textContent=message
  $('status').hidden=false
  statusTimer=window.setTimeout(()=>$('status').hidden=true,2400)
}
d.message=toast
function setPicking(value:boolean) {
  picking=value
  app.classList.toggle('picking',value)
  $('pick').setAttribute('aria-pressed',String(value))
  if(value)toast('Click a surface to set the camera target.')
  else $('status').hidden=true
}
function pick(point:{x:number;y:number},double:boolean){
  if(clean||(!picking&&!double&&(!editing||ui.tab==='camera')))return
  const hit=engine?.pick(rig.camera,d.p,revision,point)
  if(!hit){
    if(picking)toast('Click a surface on the block.')
    return
  }
  if(picking||double){
    setPicking(false)
    d.checkpoint()
    rig.stop()
    try{d.manual(readCamera({...d.p.camera,target:hit.point}))}
    catch{toast('Pick a point farther from the lens.')}
  }else if(hit.id){
    d.choose(hit.id)
  }
}
const rig=new Rig(canvas,d.p.camera,{
  begin:()=>{
    if(d.p.path&&d.playing)d.play(false)
    if(editing)d.checkpoint()
    view=undefined
  },
  move:pose=>d.manual(pose),
  precise:()=>editing||matchMedia('(prefers-reduced-motion: reduce)').matches,
  pick
})
rig.camera.layers.enable(1)
const ui=new Inspector(d,()=>{rig.stop();view=undefined},layout)

function syncPlayback() {
  app.classList.toggle('paused',!d.playing)
  for(const button of all('.play-toggle'))label(button,d.playing?'Pause animation':'Play animation','Space')
}
function showView(){
  for(const el of all('[data-view]'))el.setAttribute('aria-pressed',String(el.dataset.view===view))
  viewer.classList.toggle('close',view?view!=='block':Math.hypot(
    ...d.p.camera.position.map((n,i)=>n-d.p.camera.target[i]))<60)
  if(!$('poster').hidden&&view)$<HTMLImageElement>('poster').src='/spring-st/'+view+'-preview.webp'
}
function layout(){
  const vw=Math.max(viewer.clientWidth,1),vh=Math.max(viewer.clientHeight,1)
  const aspect=ratios[d.p.ratio]||vw/vh
  w=Math.min(vw,vh*aspect)
  h=Math.min(vh,vw/aspect)
  stage.style.width=w+'px'
  stage.style.height=h+'px'
  rig.resize(w,h,aspect)
  if(view&&!d.p.keys.length&&!d.p.follow&&!rig.moving){
    d.p.camera=preset(view,w,h)
    rig.set(d.p.camera)
  }
  showView()
  dirty=true
}
function go(next:View,instant=false) {
  if(editing)d.checkpoint()
  if(d.p.path&&d.playing)d.play(false)
  d.p.path=false
  d.p.follow=null
  view=next
  showView()
  rig.flyTo(preset(next,w,h),instant||!engine||engine.software)
  if(editing)ui.refresh()
}
function restoreSaved(){
  try{const saved=localStorage.getItem(localKey);if(saved)return readProject(JSON.parse(saved))}catch{}
}
function saveLocal(){
  if(!modified)return
  try{localStorage.setItem(localKey,JSON.stringify(d.p))}
  catch{toast('Autosave unavailable. Save a shot file to keep these edits.')}
}
function queueSave(){
  modified=true
  clearTimeout(saveTimer)
  saveTimer=window.setTimeout(saveLocal,600)
}

d.onChange=kind=>{
  dirty=true
  if(kind==='seek'||kind==='replace'||(kind==='play'&&d.playing&&d.p.path))rig.stop()
  if(kind==='edit'||kind==='subject'||kind==='replace')revision++
  if(kind==='replace'){
    view=undefined
    layout()
  }
  if(d.p.camera!==rig.pose){
    if(kind!=='play'&&kind!=='seek'&&kind!=='time'||d.p.follow||d.p.path)view=undefined
    rig.set(d.p.camera)
    showView()
  }else if(kind==='camera'&&!view)showView()
  if(kind==='play'||kind==='seek'||kind==='replace')syncPlayback()
  if(kind==='subject'&&ui.tab!=='camera'&&picking)setPicking(false)
  if(engine&&kind!=='time'&&editing&&kind!=='subject')queueSave()
  if(!editing)return
  if(kind==='camera'||kind==='time'){
    ui.live()
    if(kind==='camera')button('undo').disabled=!d.history.canUndo
  }else ui.refresh()
}

function updatePanels(){
  app.classList.toggle('editing',editing)
  app.classList.toggle('clean',clean)
  $('timeline').hidden=$('studio').hidden=clean||!editing
  $('studio-toggle').setAttribute('aria-expanded',String(editing))
  $('show-ui').hidden=true
  setPicking(false)
  layout()
  if(editing)ui.refresh()
  canvas.focus({preventScroll:true})
}
function studio(value=!editing,tab?:Tab){
  if(failed)return
  if(value&&!editing)d.play(false)
  editing=value
  clean=false
  updatePanels()
  if(tab)ui.select(tab)
}
function hideControls(value=!clean) {
  clean=value
  if(value)app.classList.remove('peek')
  updatePanels()
}
function peek(){
  if(!clean)return
  $('show-ui').hidden=false
  app.classList.add('peek')
  clearTimeout(peekTimer)
  peekTimer=window.setTimeout(()=>{
    $('show-ui').hidden=true
    app.classList.remove('peek')
  },1750)
}
function toggleTrace(){
  if(!editing||clean)studio(true,'motion')
  ui.toggleTrace()
}
function fullscreen(){
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>toast('Full screen unavailable.'))
  else document.documentElement.requestFullscreen?.().catch(()=>toast('Full screen unavailable.'))
}
$('full').hidden=!document.fullscreenEnabled
$('full').onclick=fullscreen
document.addEventListener('fullscreenchange',()=>{
  const active=!!document.fullscreenElement
  $('full-path').setAttribute('d',active?'M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3':'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5')
  label($('full'),active?'Exit full screen':'Enter full screen','F')
})
$('studio-toggle').onclick=()=>studio(true)
$('close-studio').onclick=()=>studio(false)
$('clean').onclick=()=>hideControls(true)
$('show-ui').onclick=()=>hideControls(false)
viewer.addEventListener('pointermove',peek)
viewer.addEventListener('pointerdown',peek)
$('pick').onclick=()=>setPicking(!picking)
$('in').onclick=()=>rig.dolly(.785)
$('out').onclick=()=>rig.dolly(1/.785)
$('reset').onclick=()=>go('block')
$('retry').onclick=()=>location.reload()
for(const el of all('.play-toggle'))el.onclick=()=>d.play()
for(const el of all('[data-view]'))el.onclick=()=>go(el.dataset.view as View)
$('help').onclick=()=>dialog('help-dialog').showModal()
$('shot').onclick=()=>{
  d.play(false)
  button('restore').disabled=!restoreSaved()
  dialog('shot-dialog').showModal()
}
$('save').onclick=()=>{
  download(new Blob([JSON.stringify(d.p,null,2)],{type:'application/json'}),'the-last-fight.shot.json')
  dialog('shot-dialog').close()
}
$('restore').onclick=()=>{
  const saved=restoreSaved()
  if(saved)d.load(saved)
  dialog('shot-dialog').close()
}
$('new-shot').onclick=()=>{
  d.load(blankProject(preset('block',viewer.clientWidth,viewer.clientHeight)))
  view='block'
  layout()
  dialog('shot-dialog').close()
  toast('New shot. Undo restores the previous one.')
}
$('open').onclick=()=>file.click()
async function loadExample(arrival=false){
  const res=await fetch(arrival?'/shots/arrival.json':'/shots/street-move.json')
  if(!res.ok)throw Error('Could not load the sample camera move.')
  d.load(await res.json())
}
for(const id of ['example','arrival'])$(id).onclick=async()=>{
  dialog('shot-dialog').close()
  try{
    await loadExample(id==='arrival')
    ui.select('camera')
    toast('Camera move loaded. Press Space to preview, or undo to return.')
  }catch(error){toast((error as Error).message)}
}
file.onchange=async()=>{
  const first=file.files?.[0]
  if(!first)return
  dialog('shot-dialog').close()
  try{
    if(first.size>10000000)throw Error('Shot file is too large.')
    d.load(JSON.parse(await first.text()))
    toast('Loaded shot at frame '+d.p.frame+'.')
  }catch(error){toast(error instanceof SyntaxError?'Select a valid shot JSON file.':(error as Error).message)}
  file.value=''
}
$('quality').onchange=()=>{
  if(engine)engine.quality=field('quality').value as Quality
  dirty=true
}
function renderFrame(longEdge=1920,traces=false,quality?:'cinema'|'balanced',angle=0){
  if(!engine)throw Error('Wait for the scene to finish loading.')
  if(!Number.isFinite(longEdge)||longEdge<128||longEdge>4096)throw Error('Set the long edge between 128 and 4096 pixels.')
  const aspect=rig.camera.aspect
  const width=Math.round(longEdge*Math.min(1,aspect))
  const height=Math.round(longEdge/Math.max(1,aspect))
  dirty=true
  if(!Number.isFinite(angle)||angle<0||angle>360||angle&&traces)throw Error('Use 0–360° shutter without chronophotography.')
  if(quality)return engine.surface(rig.camera,d.p,revision,width,height,traces,quality,angle)
  return engine.still(rig.camera,d.p,revision,width,height,traces)
}
const capture=(longEdge?:number,traces?:boolean)=>renderFrame(longEdge,traces)
const surface=(longEdge?:number,traces?:boolean,quality:'cinema'|'balanced'='cinema',angle=0)=>renderFrame(longEdge,traces,quality,angle)
$('snapshot').onclick=()=>{
  d.play(false)
  rig.stop()
  const name='the-last-fight-'+String(d.p.frame).padStart(5,'0')+'.png'
  try{
    capture(Number(field('resolution').value),d.p.trace.on).toBlob(blob=>{
      if(blob)download(blob,name)
      else toast('Image export failed.')
    },'image/png')
  }catch(error){toast((error as Error).message)}
}

window.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]'))return
  const key=e.key.toLowerCase(),element=e.target as HTMLElement
  if(element.matches('input[type=number],textarea,[contenteditable=true]'))return
  // Keep the select's type-ahead and native navigation, but allow stepping
  // immediately after choosing a subject, frame rate or preview speed.
  if(element.matches('select')&&!['.',',','[',']','<','>','escape'].includes(key))return
  if(e.ctrlKey||e.metaKey){
    if(key==='z'&&editing){e.preventDefault();d.undo(e.shiftKey)}
    return
  }
  if(e.altKey||failed)return
  if(key===' '&&element.matches('button:focus-visible,input[type=checkbox]'))return
  if(element.matches('input[type=range]')&&(key.startsWith('arrow')||key==='home'||key==='end'))return
  if(key==='escape'){
    if(picking)setPicking(false)
    else if(clean)hideControls(false)
    else if(editing)studio(false)
    else return
  }else if(key==='r'||key==='1')go('block')
  else if(key==='2')go('street')
  else if(key==='3')go('subway')
  else if(key==='+'||key==='=')rig.dolly(.86)
  else if(key==='-')rig.dolly(1/.86)
  else if(['.',',','[',']','<','>'].includes(key)){
    const direction=['.',']','>'].includes(key)?1:-1
    d.step(direction*(e.shiftKey?10:1))
  }else if(key==='home'||key==='end')d.seek(key==='home'?d.p.start:d.p.end)
  else if(e.repeat&&!key.startsWith('arrow'))return
  else if(key===' ')d.play()
  else if(key==='t')studio(!editing||clean)
  else if(key==='h')hideControls()
  else if(key==='f')fullscreen()
  else if(key==='c')toggleTrace()
  else if(key==='?')dialog('help-dialog').showModal()
  else if(key==='k'){if(!editing)studio(true);ui.key()}
  else if(key==='l'){d.p.loop=!d.p.loop;d.onChange('edit')}
  else if(key==='i'||key==='o'){if(!editing)studio(true,'motion');d.setRange(key==='i'?'start':'end')}
  else if(!rig.key(key,e.shiftKey))return
  e.preventDefault()
})
window.addEventListener('resize',layout)
new ResizeObserver(layout).observe(viewer)
window.addEventListener('pagehide',saveLocal)
document.addEventListener('visibilitychange',()=>{
  previous=0
  d.resetClock()
  if(document.hidden)saveLocal()
  dirty=true
})
function marker(){
  const el=$('marker')
  if(!editing||clean||ui.tab==='camera'||d.p.trace.on||d.playing){el.hidden=true;return}
  const a=byId.get(d.p.subject)!,pose=d.pose()
  const anchor=new Vector3(...focalPoint(a,pose))
  const center=anchor.clone().project(rig.camera)
  // Position the marker just clear of the head or roof, including in a rolled shot.
  const height=a.kind==='people'?(a.index>=29?.93:1.04):a.kind==='traffic'?1.09:2.48
  const above=anchor.add(new Vector3(0,height,0)).project(rig.camera)
  const screen=above.y<.85?above:center
  el.hidden=!d.onSet(pose)||Math.abs(screen.x)>.98||Math.abs(screen.y)>.96||Math.abs(screen.z)>1
  if(!el.hidden){
    el.style.left=(1+screen.x)*50+'%'
    el.style.top=(1-screen.y)*50+'%'
    el.firstElementChild!.textContent=a.name
  }
}
function loop(now:number){
  requestAnimationFrame(loop)
  if(document.hidden||!engine||engine.gl.isContextLost())return
  const dt=previous?(now-previous)/1000:0
  previous=now
  d.tick(now)
  rig.update(now,dt)
  const active=!!(d.playing||rig.moving)
  if(lastActive!==active)dirty=true
  if(!dirty||!engine.available())return
  marker()
  engine.draw(rig.camera,d.p,revision,w,h,active)
  lastActive=active
  dirty=false
}

function fallback(error:unknown){
  console.error(error)
  failed=true
  d.play(false)
  $('progress').hidden=true
  $('poster').hidden=false
  $('fallback').hidden=false
  if(String(error).includes('WebGL')===false)$('fallback').firstElementChild!.textContent='Couldn’t load the 3D scene.'
  for(const id of ['studio-toggle','pause','timeline','studio','live'])$(id).hidden=true
  app.classList.remove('editing','clean')
  let zoom=1
  const setZoom=(z:number)=>{
    zoom=Math.max(.5,Math.min(4,z))
    $('poster').style.transform='translate(-50%,-50%) scale('+zoom+')'
  }
  $('in').onclick=()=>setZoom(zoom*1.25)
  $('out').onclick=()=>setZoom(zoom/1.25)
  $('reset').onclick=()=>{setZoom(1);go('block',true)}
}
async function start(){
  const progress=(value:number)=>{
    $('progress').style.transform='scaleX('+value+')'
    $('progress').setAttribute('aria-valuenow',String(Math.round(value*100)))
  }
  layout()
  syncPlayback()
  if(params.has('studio'))studio(true,['camera','cast','motion'].includes(params.get('studio')!)?params.get('studio') as Tab:'camera')
  if(params.has('clean'))hideControls(true)
  const requested=params.get('quality')
  if(requested&&['auto','cinema','balanced','draft'].includes(requested))field('quality').value=requested
  if(params.has('ratio')&&Object.hasOwn(ratios,params.get('ratio')!)){
    d.p.ratio=params.get('ratio') as Project['ratio']
    layout()
  }
  if(params.get('move')==='street'||params.get('move')==='arrival'){
    try{
      await loadExample(params.get('move')==='arrival')
      if(params.has('frame'))d.seek(Number(params.get('frame'))||0)
      else if(!editing&&!params.has('paused')&&!matchMedia('(prefers-reduced-motion: reduce)').matches)d.play(true)
    }catch(error){toast((error as Error).message)}
  }
  const subject=params.get('subject')
  if(subject&&byId.has(subject))d.choose(subject)
  if(params.has('follow')||params.has('trace')){
    d.playing=false
    d.focus(params.has('follow'))
    d.p.trace.on=params.has('trace')
    syncPlayback()
    ui.refresh()
  }
  engine=await Engine.create(canvas,progress)
  engine.quality=field('quality').value as Quality
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault()
    d.play(false)
    toast('Graphics interrupted. Restoring the scene…')
  })
  canvas.addEventListener('webglcontextrestored',()=>{
    revision++
    dirty=true
    d.resetClock()
  })
  progress(.94)
  ui.refresh()
  if(!offline)engine.draw(rig.camera,d.p,revision,w,h,d.playing)
  marker()
  lastActive=d.playing
  dirty=false
  progress(1)
  $('poster').hidden=true
  $('progress').hidden=true
  document.body.dataset.ready='true'
  exposeApi({d,rig,engine,go,studio,setCamera:pose=>{view=undefined;rig.stop();d.manual(readCamera(pose))},capture,surface})
  window.dispatchEvent(new Event('lastfightready'))
  d.resetClock()
  if(!offline)requestAnimationFrame(loop)
}
start().catch(fallback)
