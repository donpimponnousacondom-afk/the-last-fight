import { actorPose, byId, defaultTrack, toRad, focalPoint, type Actor, type ActorPose } from './cast'
import { blankProject, type Project, readProject, UndoBuffer } from './project'
import { add, advanceFrame, cameraAt, clamp, offsetAt, retime, setKey, subtract,
 type ActorTrack, type CameraPose, type Curve, type Vec3 } from './tracks'

type Change = 'camera'|'time'|'edit'|'replace'|'play'|'seek'|'subject'
type Transform = 'x'|'y'|'z'|'yaw'

// This is the single source of time for playback, frame stepping and offline captures.
// Rendering never advances simulation. Reaching a frame always resamples its tracks.
export class Director {
  p:Project
  speed=1
  playing=false
  history=new UndoBuffer()
  onChange:(kind:Change)=>void=()=>{}
  message:(value:string)=>void=()=>{}
  private remainder=0
  private lastTick?:number
  private resumeSpeed=new Map<string,number>()
  constructor(initial:CameraPose){this.p=blankProject(initial)}
  get subject():Actor{return byId.get(this.p.subject)!}
  get actorTrack():ActorTrack {return this.p.edits[this.p.subject]??defaultTrack(this.p.subject)}
  pose(actor=this.subject,frame=this.p.frame) {return actorPose(actor,frame,this.p.fps,this.p.edits)}
  checkpoint(){this.history.push(this.p)}
  replace(project:Project){
    this.p=project
    this.playing=false
    this.resetClock()
    this.resumeSpeed.clear()
    this.onChange('replace')
  }
  load(value:unknown){
    const p=readProject(value)
    this.checkpoint()
    this.replace(p)
  }
  undo(redo=false){
    const previous=redo?this.history.forward(this.p):this.history.back(this.p)
    if(previous)this.replace(previous)
  }
  resetClock(){
    this.lastTick=undefined
    this.remainder=0
  }
  private evaluateCamera(){
    const p=this.p
    if(p.follow){
      const focus=focalPoint(this.subject,this.pose())
      p.camera={...p.camera,position:add(focus,p.follow.eye),target:add(focus,p.follow.aim)}
    }else if(p.path){
      const sample=cameraAt(p.keys,p.frame)
      if(sample)p.camera=structuredClone(sample)
    }
  }
  play(value=!this.playing){
    if(value===this.playing)return
    const {start,end,frame}=this.p
    if(value){
      if(frame<start||frame>end||(!this.p.loop&&frame===(this.speed>0?end:start)))this.p.frame=this.speed>0?start:end
      this.evaluateCamera()
    }
    this.playing=value
    this.resetClock()
    this.onChange('play')
  }
  tick(now:number){
    if(!this.playing)return
    if(this.lastTick===undefined)this.lastTick=now
    this.remainder+=(now-this.lastTick)*.001*this.p.fps*this.speed
    this.lastTick=now
    const delta=Math.trunc(this.remainder)
    if(!delta)return
    this.remainder-=delta
    const {start,end,frame,loop}=this.p
    this.p.frame=advanceFrame(frame,delta,start,end,loop)
    this.evaluateCamera()
    if(!loop&&this.p.frame===(delta>0?end:start)){
      this.playing=false
      this.resetClock()
      this.onChange('play')
    }else this.onChange('time')
  }
  seek(frame:number){
    if(!Number.isFinite(frame))throw Error('Use a numeric frame.')
    this.playing=false
    this.resetClock()
    this.p.frame=clamp(Math.round(frame),0,this.p.length-1)
    this.evaluateCamera()
    this.onChange('seek')
  }
  step(amount:number){this.seek(this.p.frame+amount)}
  manual(pose:CameraPose){
    this.p.camera=pose
    // Dolly, orbit, target edits and roll are all useful during a tracking shot.
    // Store the new framing relative to the actor without accumulating frame deltas.
    if(this.p.follow){
      const focus=focalPoint(this.subject,this.pose())
      this.p.follow={eye:subtract(pose.position,focus),aim:subtract(pose.target,focus)}
    }
    this.onChange('camera')
  }
  setPreview(enabled:boolean){
    this.p.path=enabled&&this.p.keys.length>0
    this.p.follow=null
    this.evaluateCamera()
    this.onChange('edit')
  }
  choose(id:string) {
    if(!byId.has(id))throw Error('Unknown subject')
    if(id===this.p.subject)return
    this.p.subject=id
    this.p.follow=null
    this.onChange('subject')
  }
  private track() {return this.p.edits[this.p.subject]??=defaultTrack(this.p.subject)}
  replaceTrack(id:string,track:ActorTrack) {
    if(!byId.has(id))throw Error('Unknown subject')
    this.checkpoint()
    this.p.edits[id]=track
    if(id===this.p.subject&&this.p.follow)this.evaluateCamera()
    this.onChange('edit')
  }
  editTrack(change:(track:ActorTrack)=>void,saveHistory=true){
    if(saveHistory)this.checkpoint()
    change(this.track())
    if(this.p.follow)this.evaluateCamera()
    this.onChange('edit')
  }
  poseEdit(axis:Transform,value:number,curve:Curve,saveHistory=true) {
    const current=this.pose(),frame=this.p.frame
    this.editTrack(track=>{
      const offset=structuredClone(offsetAt(track,frame))
      if(axis==='yaw')offset.yaw+=value-current.yaw
      else{
        const i={x:0,y:1,z:2}[axis]
        offset.xyz[i]+=value-current.position[i]
      }
      // A single translation applies to the whole route until the artist places a key.
      // Subsequent edits to a keyed route insert/update the pose at the current frame.
      if(track.keys.length)track.keys=setKey(track.keys,frame,offset,track.keys.find(k=>k.frame===frame)?.curve??curve)
      else track.offset=offset
    },saveHistory)
  }
  freeze(){
    this.editTrack(track=>{
      if(track.speed!==0)this.resumeSpeed.set(this.p.subject,track.speed)
      retime(track,track.speed===0?(this.resumeSpeed.get(this.p.subject)??1):0,this.p.frame/this.p.fps)
    })
  }
  resetActor(){
    this.checkpoint()
    delete this.p.edits[this.p.subject]
    this.resumeSpeed.delete(this.p.subject)
    if(this.p.follow)this.evaluateCamera()
    this.onChange('edit')
  }
  key(actor:boolean,curve:Curve){
    this.play(false)
    this.checkpoint()
    const p=this.p
    if(actor){
      const track=this.track()
      track.keys=setKey(track.keys,p.frame,offsetAt(track,p.frame),curve)
    }else{
      p.keys=setKey(p.keys,p.frame,p.camera,curve)
      p.path=p.keys.length>=2
      p.follow=null
    }
    this.onChange('edit')
  }
  removeKey(actor:boolean,frame:number){
    this.checkpoint()
    if(actor){
      const t=this.track()
      if(t.keys.length===1)t.offset=t.keys[0].value
      t.keys=t.keys.filter(k=>k.frame!==frame)
    }else{
      this.p.keys=this.p.keys.filter(k=>k.frame!==frame)
      if(this.p.keys.length<2)this.p.path=false
    }
    this.evaluateCamera()
    this.onChange('edit')
  }
  jumpKey(actor:boolean,frame:number){
    if(!actor)this.p.follow=null
    this.seek(frame)
    if(!actor){
      const key=this.p.keys.find(k=>k.frame===frame)
      if(key)this.manual(structuredClone(key.value))
    }
  }
  setCurve(actor:boolean,curve:Curve){
    const key=(actor?this.actorTrack.keys:this.p.keys).find(k=>k.frame===this.p.frame)
    if(!key)return
    this.checkpoint()
    key.curve=curve
    this.onChange('edit')
  }
  setRange(mark:'start'|'end',value=this.p.frame){
    this.checkpoint()
    this.p[mark]=mark==='start'?clamp(Math.round(value),0,this.p.end-1):clamp(Math.round(value),this.p.start+1,this.p.length-1)
    this.onChange('edit')
  }

  onSet(pose:ActorPose){
    const [x,,z]=pose.position
    return pose.visible&&Math.abs(x)<22.5&&Math.abs(z)<13.55
  }
  // An actor may be between entrances. Find the nearest frame where its centre is
  // on the model, so "Frame" never intentionally points at the empty backdrop.
  nearestAppearance():number|undefined {
    if(!this.actorTrack.visible)return
    const p=this.p
    for(let d=0;d<p.length;d++){
      if(p.frame+d<p.length&&this.onSet(this.pose(this.subject,p.frame+d)))return p.frame+d
      if(d&&d<=p.frame&&this.onSet(this.pose(this.subject,p.frame-d)))return p.frame-d
    }
  }
  focus(link:boolean) {
    if(link&&this.p.follow){
      this.checkpoint()
      this.p.follow=null
      this.onChange('edit')
      return
    }
    if(!this.actorTrack.visible){this.message('Show the subject first.');return}
    const frame=this.nearestAppearance()
    if(frame===undefined){this.message('Subject is outside this shot. Adjust its local time or position.');return}
    this.checkpoint()
    if(frame!==this.p.frame){
      this.seek(frame)
      this.message('Moved to frame '+frame+' to find '+this.subject.name+'.')
    }
    const a=this.subject, target=focalPoint(a,this.pose())
    const side=target[0]>11&&target[2]<6
    const leadDepth=Math.min(4.5,Math.max(1.7,target[2]-5.68))
    const eye:Vec3=a.kind==='lead'?[-.37,.1,-leadDepth]:a.kind==='train'?[5.8,1.05,17.4]:
      a.kind==='traffic'?(side?[10,3.8,4]:[3.2,2.1,10.4]):
      a.underground?[1.1,.3,7.2]:side?[7.2,1.4,1.2]:[1.4,1.28,7.2]
    this.p.follow=link?{eye,aim:[0,0,0]}:null
    this.p.path=false
    this.p.camera={target,position:add(target,eye),fov:a.kind==='lead'?2*Math.atan(1.32/leadDepth)/toRad:a.kind==='traffic'?31:24,roll:0}
    this.onChange('edit')
  }
}
