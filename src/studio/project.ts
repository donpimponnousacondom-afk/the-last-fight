import { byId, defaultActor, type CastEdits } from './cast'
import { clamp, subtract, type ActorTrack, type CameraPose, type Curve, type Key, type Offset, type Vec3 } from './tracks'

export const ratios = {auto:0,'16:9':16/9,'9:16':9/16,'2.39:1':2.39,'1:1':1}
export type Ratio = keyof typeof ratios
export const rates = [24,30,60]
export const curves:Curve[]=['smooth','linear','spline','hold']
export type Trace = {
  on:boolean
  direction:'past'|'both'|'future'
  count:number
  interval:number
  opacity:number
}
export type Project = {
  version:1
  frame:number
  fps:number
  length:number
  start:number
  end:number
  loop:boolean
  ratio:Ratio
  camera:CameraPose
  blur:number
  keys:Key<CameraPose>[]
  path:boolean
  follow:null|{eye:Vec3; aim:Vec3}
  subject:string
  edits:CastEdits
  trace:Trace
}
export function blankProject(camera:CameraPose): Project {
  return {version:1, frame:0, fps:24, length:720, start:0,end:719,loop:true,ratio:'auto',
    camera,blur:0, keys:[],path:false,follow:null,subject:defaultActor,edits:{},
    trace:{on:false,direction:'both',count:3,interval:6,opacity:.38}}
}

export function changeDuration(p:Project,seconds:number) {
  const maxKey=Math.max(0,...p.keys.map(k=>k.frame),...Object.values(p.edits).flatMap(t=>t.keys.map(k=>k.frame)))
  const length=Math.max(maxKey+1,clamp(Math.round(seconds*p.fps),p.fps,p.fps*600))
  p.start=Math.min(p.start,length-2)
  p.end=p.end===p.length-1?length-1:clamp(p.end,p.start+1,length-1)
  p.frame=Math.min(p.frame,length-1)
  p.length=length
}
export function changeFPS(p:Project,fps:number) {
  if(!rates.includes(fps)||fps===p.fps)return
  const factor=fps/p.fps
  const length=Math.round(p.length*factor)
  const convert=(frame:number)=>clamp(Math.round(frame*factor),0,length-1)
  const tracks=[p.keys,...Object.values(p.edits).map(track=>track.keys)]
  for(const keys of tracks) {
    if(new Set(keys.map(k=>convert(k.frame))).size!==keys.length)throw Error('Two keys would land on the same frame at this rate.')
  }
  for(const keys of tracks)for(const k of keys)k.frame=convert(k.frame)
  p.start=Math.min(length-2,convert(p.start))
  p.end=Math.max(p.start+1,Math.round((p.end+1)*factor)-1)
  p.frame=convert(p.frame)
  p.trace.interval=clamp(Math.round(p.trace.interval*factor),1,120)
  p.fps=fps
  p.length=length
}

// Only the schema below enters a running scene from an uploaded file. In particular,
// no object graph, HTML, external resource or executable code is deserialized.
function invalid(reason:string):never {throw new Error('Invalid shot file. '+reason)}
function record(value:unknown):Record<string,unknown> {
  if(!value||typeof value!=='object'||Array.isArray(value))invalid('Expected a record.')
  return value as Record<string,unknown>
}
function number(value:unknown,low=-1e6,high=1e6) {
  if(typeof value!=='number'||!Number.isFinite(value)||value<low||value>high)invalid('Number out of range.')
  return value
}
function integer(value:unknown,low:number,high:number) {
  if(!Number.isInteger(value))invalid('Expected an integer.')
  return number(value,low,high)
}
function bool(v:unknown) {
  if(typeof v!=='boolean')invalid('Expected a toggle.')
  return v
}
function choice<T extends string>(value:unknown,options:readonly T[]) {
  if(!options.includes(value as T))invalid('Unknown setting.')
  return value as T
}
function vector(value:unknown):Vec3 {
  if(!Array.isArray(value)||value.length!==3)invalid('Expected XYZ coordinates.')
  return [number(value[0]),number(value[1]),number(value[2])]
}
export function readCamera(value:unknown):CameraPose {
  const v=record(value), position=vector(v.position), target=vector(v.target)
  if(Math.hypot(...subtract(position,target))<.01)invalid('Camera and target are too close.')
  return {position,target,fov:number(v.fov,4,120),roll:number(v.roll)}
}
function readOffset(value:unknown):Offset {
  const v=record(value)
  return {xyz:vector(v.xyz),yaw:number(v.yaw)}
}
function readKeys<T>(value:unknown,length:number,parse:(v:unknown)=>T):Key<T>[] {
  if(!Array.isArray(value)||value.length>length)invalid('Invalid keyframes.')
  let previous=-1
  return value.map(entry=>{
    const v=record(entry)
    const frame=integer(v.frame,previous+1,length-1)
    previous=frame
    return {frame,curve:choice(v.curve,curves),value:parse(v.value)}
  })
}
export function readActor(value:unknown,length:number):ActorTrack {
  const v=record(value)
  return {visible:bool(v.visible),speed:number(v.speed,-10,10),phase:number(v.phase),offset:readOffset(v.offset),
    keys:readKeys(v.keys,length,readOffset)}
}
export function readProject(value:unknown):Project {
  const p=record(value)
  if(p.version!==1)invalid('Expected a version 1 Spring St shot.')
  const fps=integer(p.fps,24,60)
  if(!rates.includes(fps))invalid('Unsupported frame rate.')
  const length=integer(p.length,fps,600*fps)
  const start=integer(p.start,0,length-2)
  const edits:CastEdits={}
  for(const [id,track] of Object.entries(record(p.edits))){
    if(!byId.has(id))invalid('Unknown actor.')
    edits[id]=readActor(track,length)
  }
  const trace=record(p.trace)
  return {
    version:1,fps,length,start,end:integer(p.end,start+1,length-1),frame:integer(p.frame,0,length-1),
    ratio:choice(p.ratio,Object.keys(ratios) as Ratio[]),
    blur:p.blur===undefined?0:number(p.blur,0,100),keys:readKeys(p.keys,length,readCamera),camera:readCamera(p.camera),path:bool(p.path),loop:bool(p.loop),
    follow:p.follow==null?null:{eye:vector(record(p.follow).eye),aim:vector(record(p.follow).aim)},
    edits,subject:choice(p.subject,[...byId.keys()]),
    trace:{on:bool(trace.on),direction:choice(trace.direction,['past','future','both'] as const),count:integer(trace.count,1,10),interval:integer(trace.interval,1,120),opacity:number(trace.opacity,.05,.95)}
  }
}

export class UndoBuffer {
  private undoStack:Project[]=[]
  private redoStack:Project[]=[]
  get canUndo(){return this.undoStack.length>0}
  get canRedo(){return this.redoStack.length>0}
  push(project:Project){
    this.undoStack.push(structuredClone(project))
    if(this.undoStack.length>60)this.undoStack.shift()
    this.redoStack=[]
  }
  back(current:Project){
    if(!this.canUndo)return
    this.redoStack.push(structuredClone(current))
    return this.undoStack.pop()
  }
  forward(current:Project){
    if(!this.canRedo)return
    this.undoStack.push(structuredClone(current))
    return this.redoStack.pop()
  }
}
