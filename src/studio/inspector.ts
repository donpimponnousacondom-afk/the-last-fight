import { $, all, axes, button, field, label, numeric, pressed, rounded, trashIcon, write } from './elements'
import type { Director } from './director'
import { type CameraPose, type Curve, formatTime, retime, subtract } from './tracks'
import { changeDuration, changeFPS, type Ratio } from './project'
import { exposureFrames } from './exposures'

export type Tab = 'camera'|'cast'|'motion'

export class Inspector {
  tab:Tab='camera'
  private listToken=''
  private clockToken=''
  private lastFrame=-1
  private lastKeys=''
  private curve:Curve='smooth'
  constructor(private d:Director,private stopCamera:()=>void,private requestResize:()=>void) {
    const refresh=()=>this.refresh()
    const begin=()=>{d.play(false);this.stopCamera();d.checkpoint()}
    const editCamera=(edit:(p:CameraPose)=>void)=>{
      const copy=structuredClone(d.p.camera)
      edit(copy)
      if(Math.hypot(...subtract(copy.position,copy.target))<.01){
        d.message('Keep at least 1 cm between the camera and its target.')
        return
      }
      d.manual(copy)
    }
    for(const axis of axes){
      const index=axes.indexOf(axis)
      for(const fieldName of ['position','target'] as const) {
        numeric(fieldName+'-'+axis,begin,value=>editCamera(p=>{p[fieldName][index]=value}),refresh)
      }
      numeric('actor-position-'+axis,begin,value=>d.poseEdit(axis,value,this.curve,false),refresh)
    }
    for(const name of ['fov','roll'] as const){
      numeric(name,begin,value=>editCamera(p=>{p[name]=value}),refresh,true)
    }
    numeric('blur',begin,value=>{d.p.blur=value;d.onChange('edit')},refresh,true)
    $('ratio').onchange=()=>{
      d.checkpoint()
      d.p.ratio=field('ratio').value as Ratio
      this.requestResize()
      d.onChange('edit')
    }
    $('guides').onclick=()=>{
      $('grid').hidden=!$('grid').hidden
      pressed($('guides'),!$('grid').hidden)
    }
    $('copy-camera').onclick=async()=>{
      try{await navigator.clipboard.writeText(JSON.stringify(d.p.camera,null,2));d.message('Camera coordinates copied.')}
      catch{d.message('Clipboard is unavailable. Use Shot → Save shot instead.')}
    }
    for(const tab of all('[data-tab]'))tab.onclick=()=>this.select(tab.dataset.tab as Tab)
    $('subject').onchange=()=>d.choose(field('subject').value)
    $('focus-actor').onclick=()=>{this.stopCamera();d.focus(false)}
    $('follow').onclick=$('unlink').onclick=()=>{this.stopCamera();d.focus(true)}
    $('visibility').onclick=()=>d.editTrack(t=>{t.visible=!t.visible})
    $('freeze').onclick=()=>d.freeze()
    $('reset-actor').onclick=()=>d.resetActor()
    $('sync').onclick=()=>d.editTrack(track=>{track.speed=1;track.phase=0})
    numeric('heading',begin,value=>d.poseEdit('yaw',value,this.curve,false),refresh,true)
    numeric('actor-speed',begin,value=>d.editTrack(track=>{retime(track,value,d.p.frame/d.p.fps)},false),refresh)
    numeric('local-time',begin,value=>d.editTrack(track=>{track.phase=value-d.p.frame/d.p.fps*track.speed},false),refresh)
    $('path').onchange=()=>{this.stopCamera();d.setPreview(field('path').checked)}
    $('set-key').onclick=()=>this.key()
    $('curve').onchange=()=>{
      this.curve=field('curve').value as Curve
      d.setCurve(this.tab==='cast',this.curve)
    }
    $('trace').onchange=()=>this.toggleTrace()
    $('trace-shortcut').onclick=()=>this.toggleTrace()
    for(const el of all('[data-direction]'))el.onclick=()=>{
      d.checkpoint()
      d.p.trace.direction=el.dataset.direction as 'past'|'both'|'future'
      d.onChange('edit')
    }
    for(const name of ['count','interval','opacity'] as const){
      numeric(name,begin,value=>{
        d.p.trace[name]=Math.round(value)/(name==='opacity'?100:1)
        d.onChange('edit')
      },refresh,true)
    }
    for(const m of ['start','end'] as const){
      numeric(m,()=>d.play(false),value=>d.setRange(m,value),refresh)
    }
    for(const el of all('[data-mark]'))el.onclick=()=>d.setRange(el.dataset.mark as 'start'|'end')
    $('clear-range').onclick=()=>{
      d.checkpoint()
      d.p.start=0
      d.p.end=d.p.length-1
      d.onChange('edit')
    }
    numeric('duration',begin,seconds=>{changeDuration(d.p,seconds);d.seek(d.p.frame);d.onChange('edit')},refresh)
    $('fps').onchange=()=>{
      begin()
      try{
        changeFPS(d.p,Number(field('fps').value))
        d.seek(d.p.frame)
        d.onChange('edit')
      }catch(e){
        d.message((e as Error).message)
        field('fps').value=String(d.p.fps)
      }
    }
    $('clock-settings').onclick=()=>{
      this.select('motion')
      $('playback-settings').scrollIntoView({block:'nearest'})
    }
    $('undo').onclick=()=>d.undo()
    $('redo').onclick=()=>d.undo(true)
    this.bindTimeline()
  }
  select(tab:Tab){
    this.tab=tab
    for(const el of all('[data-tab]'))pressed(el,el.dataset.tab===tab)
    $('camera-fields').hidden=tab!=='camera'
    $('actor-fields').hidden=tab!=='cast'
    $('subject-panel').hidden=tab==='camera'
    $('keys-panel').hidden=tab==='motion'
    $('chrono-fields').hidden=$('playback-settings').hidden=tab!=='motion'
    $('keys-heading').textContent=tab==='cast'?'Position keys':'Camera path'
    $('path-option').hidden=tab!=='camera'
    $('inspector').scrollTop=0
    this.lastKeys=''
    this.listToken=''
    this.refresh()
    this.d.onChange('subject')
  }
  key(){
    if(this.tab==='motion')this.select('camera')
    this.stopCamera()
    this.d.key(this.tab==='cast',this.curve)
  }
  toggleTrace(){
    const d=this.d
    d.checkpoint()
    d.p.trace.on=!d.p.trace.on
    if(d.p.trace.on){
      d.play(false)
      if(this.tab!=='motion')this.select('motion')
    }
    d.onChange('edit')
  }
  private bindTimeline(){
    const d=this.d
    for(const el of all('[data-seek]'))el.onclick=()=>d.seek(el.dataset.seek==='start'?d.p.start:d.p.end)
    for(const el of all('[data-step]'))el.onclick=e=>d.step(Number(el.dataset.step)*(e.shiftKey?10:1))
    numeric('frame',()=>d.play(false),value=>d.seek(value),()=>this.live(true))
    $('scrub').onpointerdown=()=>d.play(false)
    $('scrub').oninput=()=>d.seek(Number(field('scrub').value))
    $('loop').onclick=()=>{d.p.loop=!d.p.loop;d.onChange('edit')}
    $('speed').onchange=()=>{d.speed=Number(field('speed').value);d.resetClock()}
    new ResizeObserver(()=>this.ticks()).observe($('ruler'))
  }
  private ticks(){
    const {length,fps}=this.d.p
    const width=$('ruler').clientWidth
    if(!width)return
    const token=[width,length,fps].join()
    if(this.clockToken===token)return
    this.clockToken=token
    const count=Math.floor(width/57)
    const stride=[.25,.5,1,2,3,5,10,15,20,30,60,120,180,300].find(s=>s*fps*count>=length)??300
    const rail=$('ticks')
    rail.replaceChildren()
    const duration=length/fps
    for(let i=0;i<=Math.floor(duration/stride*5);i++){
      const second=i*stride/5
      const x=second/duration
      const tick=document.createElement('i')
      tick.style.left=x*100+'%'
      rail.append(tick)
      if(i%5===0){
        tick.className='major'
        const text=document.createElement('span')
        text.textContent=second+'s'
        text.style.left=tick.style.left
        if(x>.97)text.style.transform='translateX(-90%)'
        rail.append(text)
      }
    }
  }
  private sampleButtons(){
    const strip=$('samples')
    const {p}=this.d
    strip.hidden=!p.trace.on
    if(strip.hidden)return
    const frames=[p.frame,...exposureFrames(p)].sort((a,b)=>a-b)
    while(strip.childElementCount>frames.length)strip.lastElementChild!.remove()
    for(const [index,n] of frames.entries()){
      let item=strip.children[index] as HTMLButtonElement
      if(!item){
        item=document.createElement('button')
        item.onclick=()=>this.d.seek(Number(item.dataset.sample))
        strip.append(item)
      }
      item.dataset.directionTime=n<p.frame?'past':n>p.frame?'future':'present'
      item.dataset.sample=String(n)
      item.textContent=String(n)
      item.setAttribute('aria-current',String(n===p.frame))
      label(item,n===p.frame?'Current frame '+n:'Jump to frame '+n)
    }
  }
  private keys(){
    const p=this.d.p, actor=this.tab==='cast'
    const keys=actor?this.d.actorTrack.keys:p.keys
    const signature=[actor,p.length,p.fps,...keys.map(k=>k.frame+k.curve)].join()
    if(this.listToken===signature)return
    this.listToken=signature
    const list=$('key-list'), diamonds=$('diamonds')
    list.replaceChildren()
    diamonds.replaceChildren()
    for(const key of keys){
      const {frame,curve}=key
      const time=formatTime(frame,p.fps)
      const row=document.createElement('div')
      row.className='key-row'
      row.dataset.frame=String(frame)
      const jump=document.createElement('button')
      jump.textContent=time+' · F'+frame
      const ease=document.createElement('small')
      ease.textContent=curve[0].toUpperCase()+curve.slice(1)
      jump.append(ease)
      jump.title='Go to frame '+frame
      jump.onclick=()=>{this.stopCamera();this.d.jumpKey(actor,frame)}
      const remove=document.createElement('button')
      label(remove,'Remove key at frame '+frame)
      remove.append(trashIcon())
      remove.onclick=()=>this.d.removeKey(actor,frame)
      row.append(jump,remove)
      list.append(row)
      const diamond=document.createElement('button')
      diamond.className='diamond'
      label(diamond,(actor?'Subject':'Camera')+' key at '+time)
      diamond.style.left=100*frame/(p.length-1)+'%'
      diamond.onclick=jump.onclick
      diamonds.append(diamond)
    }
    $('key-tip').hidden=keys.length>1&&!actor
    $('key-tip').textContent=actor?
      (keys.length?'Editing a keyed subject sets a position key at the playhead.':'Adjust the whole route, or add position keys for timed changes. Freeze to place a subject by hand.'):
      (keys.length?'Move the playhead, reframe, then add a second key to preview the move.':'Set a key, move the playhead, then frame your next shot and set another key.')
    this.lastKeys=''
  }
  refresh(){
    const {p,history,actorTrack,subject}=this.d
    button('undo').disabled=!history.canUndo
    button('redo').disabled=!history.canRedo
    write('blur',p.blur)
    write('blur-slide',p.blur)
    write('ratio',p.ratio)
    write('subject',p.subject)
    $('swatch').style.background='#'+subject.color.toString(16).padStart(6,'0')
    pressed($('follow'),!!p.follow)
    $('tracking').hidden=!p.follow
    $('tracking-name').textContent='Following '+subject.name
    pressed($('visibility'),actorTrack.visible)
    label($('visibility'),actorTrack.visible?'Hide subject':'Show subject')
    $('freeze').querySelector('span')!.textContent=actorTrack.speed===0?'Resume':'Freeze'
    pressed($('freeze'),actorTrack.speed===0)
    write('actor-speed',rounded(actorTrack.speed))
    field('path').checked=p.path
    field('path').disabled=p.keys.length<1
    field('trace').checked=p.trace.on
    pressed($('trace-shortcut'),p.trace.on)
    for(const el of all('[data-direction]'))pressed(el,p.trace.direction===el.dataset.direction)
    for(const name of ['count','interval','opacity'] as const) {
      const n=Math.round(p.trace[name]*(name==='opacity'?100:1))
      write(name,n)
      write(name+'-slide',n)
    }
    write('duration',rounded(p.length/p.fps,3))
    write('fps',p.fps)
    write('start',p.start)
    write('end',p.end)
    field('frame').max=field('scrub').max=field('end').max=String(p.length-1)
    field('start').max=String(p.end-1)
    field('end').min=String(p.start+1)
    $('ruler').style.setProperty('--in',100*p.start/(p.length-1)+'%')
    $('ruler').style.setProperty('--out',100*p.end/(p.length-1)+'%')
    $('clock-settings').querySelector('span')!.textContent=p.fps+' fps'
    pressed($('loop'),p.loop)
    this.ticks()
    this.keys()
    this.live(true)
  }
  live(force=false){
    const {p}=this.d
    if(this.tab==='camera'){
      for(const axis of axes)for(const vector of ['position','target'] as const)
        write(vector+'-'+axis,rounded(p.camera[vector][axes.indexOf(axis)]))
      for(const name of ['fov','roll'] as const) {
        write(name,rounded(p.camera[name],3))
        write(name+'-slide',p.camera[name])
      }
    }
    if(!force&&this.lastFrame===p.frame)return
    this.lastFrame=p.frame
    $('timecode').textContent=formatTime(p.frame,p.fps)
    field('scrub').value=String(p.frame)
    write('frame',p.frame)
    $('ruler').style.setProperty('--cursor',100*p.frame/(p.length-1)+'%')
    if(this.tab!=='camera'){
      const pose=this.d.pose()
      const visible=this.d.onSet(pose)
      $('subject-state').textContent=!this.d.actorTrack.visible?'Hidden':visible?'On set':'Off set'
      if(this.tab==='cast'){
        for(const axis of axes)write('actor-position-'+axis,rounded(pose.position[axes.indexOf(axis)]))
        write('heading',rounded(pose.yaw,3))
        write('heading-slide',((pose.yaw+540)%360+360)%360-180)
        write('local-time',rounded(pose.time))
      }else{
        this.sampleButtons()
        const n=exposureFrames(p).length
        $('trace-state').hidden=!p.trace.on
        $('trace-state').textContent=!visible?'Use Frame to find the subject on set.':!n?'No samples in this direction at the playhead.':(p.trace.interval/p.fps).toFixed(3)+' s apart. Select a frame to inspect its pose.'
      }
    }
    const keys=this.tab==='cast'?this.d.actorTrack.keys:p.keys
    const key=keys.find(k=>k.frame===p.frame)
    const token=key?String(key.frame)+key.curve:'off'
    if(token!==this.lastKeys){
      this.lastKeys=token
      $('set-key').querySelector('span')!.textContent=key?'Update key':'Add key'
      for(const row of all('.key-row'))row.classList.toggle('current',Number(row.dataset.frame)===p.frame)
      if(key){
        this.curve=key.curve
        write('curve',key.curve)
      }
    }
  }
}
