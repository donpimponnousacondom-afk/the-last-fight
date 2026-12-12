import { perform } from '../arrival/performance'
import { sampleCloth } from '../arrival/scarf'
import { byId, cast, defaultTrack, actorPose, sampleActor } from './cast'
import type { Director } from './director'
import { curves, readActor, readCamera, readProject, type Trace } from './project'
import { offsetAt, retime, setKey, type ActorTrack, type CameraPose, type Curve, type Vec3 } from './tracks'
import type { Engine } from '../diorama/engine'
import type { Rig } from './rig'
import type { View } from './presets'
import type { Tab } from './inspector'

type Bridge = {
  d:Director;engine:Engine;rig:Rig
  go:(v:View,instant:boolean)=>void
  studio:(open:boolean,tab?:Tab)=>void
  setCamera:(p:CameraPose)=>void
  capture:(longEdge?:number,traces?:boolean)=>HTMLCanvasElement
  surface:(longEdge?:number,traces?:boolean,quality?:'cinema'|'balanced',angle?:number)=>HTMLCanvasElement
}
function api({d,engine,rig,go,studio,setCamera,capture,surface}:Bridge) {
  function actor(id:string) {
    const found=byId.get(id)
    if(!found)throw new Error('Unknown subject '+id)
    return found
  }
  function frame(n:number){
    if(!Number.isInteger(n)||n<0||n>=d.p.length)throw Error('Frame outside the shot')
    return n
  }
  return {
    version:1,
    project:()=>structuredClone(d.p),
    load:(v:unknown)=>d.load(v),
    state:()=>({frame:d.p.frame,fps:d.p.fps,playing:d.playing,camera:structuredClone(d.p.camera),
      subject:d.p.subject, renders:engine.frames, quality:engine.quality}),
    play:(rate=1)=>{
      if(!Number.isFinite(rate)||rate===0||Math.abs(rate)>10)throw Error('Invalid playback speed')
      d.speed=rate
      d.play(true)
    },
    pause:()=>d.play(false),
    seek:(n:number)=>d.seek(frame(n)),
    step:(n=1)=>d.step(n),
    view:(v:View)=>{
      if(!['block','street','subway'].includes(v))throw Error('Unknown view')
      go(v,true)
    },
    studio,
    setCamera:(partial:Partial<CameraPose>)=>{
      d.play(false)
      const pose=readCamera({...d.p.camera,...partial})
      d.checkpoint()
      setCamera(pose)
    },
    cameraKey:(n=d.p.frame,pose=d.p.camera,curve:Curve='smooth')=>{
      if(!curves.includes(curve))throw Error('Unknown interpolation')
      const keys=setKey(d.p.keys,frame(n),readCamera(pose),curve)
      d.checkpoint()
      d.p.keys=keys
      d.setPreview(keys.length>=2)
    },
    actors:(n=d.p.frame)=>cast.map(a=>({...a,...actorPose(a,frame(n),d.p.fps,d.p.edits)})),
    actor:(id:string,n=d.p.frame)=>actorPose(actor(id),frame(n),d.p.fps,d.p.edits),
    // The full sample includes tire angles, foot positions or train-door opening.
    // Its internal angles are in radians. All editing APIs accept degrees.
    motion:(id:string,n=d.p.frame)=>{
      const subject=actor(id)
      const pose=sampleActor(subject,frame(n),d.p.fps,d.p.edits)
      return structuredClone(subject.kind==='lead'?{...pose,joints:perform(pose.time),scarf:sampleCloth(pose.time)}:pose)
    },
    actorKey:(id:string,n:number,world:{position?:Vec3;yaw?:number},curve:Curve='smooth')=>{
      if(!curves.includes(curve))throw Error('Unknown interpolation')
      const current=actorPose(actor(id),frame(n),d.p.fps,d.p.edits)
      const track=structuredClone(d.p.edits[id]??defaultTrack(id))
      const offset=structuredClone(offsetAt(track,n))
      if(world.position!==undefined){
        if(!Array.isArray(world.position)||world.position.length!==3||!world.position.every(Number.isFinite))
          throw Error('Provide world coordinates [x, y, z].')
        for(const i of [0,1,2])offset.xyz[i]+=world.position[i]-current.position[i]
      }
      if(world.yaw!==undefined){
        if(!Number.isFinite(world.yaw))throw Error('Provide a heading in degrees.')
        offset.yaw+=world.yaw-current.yaw
      }
      track.keys=setKey(track.keys,n,offset,curve)
      d.replaceTrack(id,readActor(track,d.p.length))
    },
    editActor:(id:string,options:Partial<ActorTrack>)=>{
      actor(id)
      const previous=structuredClone(d.p.edits[id]??defaultTrack(id))
      if(options.speed!=null)retime(previous,options.speed,d.p.frame/d.p.fps)
      const updated=readActor({...previous,...options},d.p.length)
      d.replaceTrack(id,updated)
    },
    focus:(id:string,follow=false)=>{
      actor(id)
      rig.stop()
      d.choose(id)
      d.p.follow=null
      d.focus(follow)
    },
    trace:(id:string,options:Partial<Trace>={})=>{
      actor(id)
      const trace=readProject({...d.p,trace:{...d.p.trace,on:true,...options}}).trace
      d.checkpoint()
      d.choose(id)
      d.p.trace=trace
      d.onChange('edit')
    },
    capture,surface,
    // These are intentionally local references for staging additional characters and props.
    scene:engine.scene,camera:rig.camera,stage:engine.stage,
    invalidate:()=>d.onChange('edit'),
  }
}
declare global { interface Window {lastFight:ReturnType<typeof api>} }
export function exposeApi(bridge:Bridge) {window.lastFight=api(bridge)}
