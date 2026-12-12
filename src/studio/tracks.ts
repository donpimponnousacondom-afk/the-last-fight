// Timeline values are absolute, integer frame numbers. Keep the interpolators independent
// of Three and the UI so a headless capture and the interactive preview use identical poses.
export type Vec3 = [number, number, number]
export type Curve = 'linear' | 'smooth' | 'hold' | 'spline'
export type Key<T> = { frame: number; curve: Curve; value: T }
export type CameraPose = { position: Vec3; target: Vec3; fov: number; roll: number }
export type Offset = { xyz: Vec3; yaw: number }
export type ActorTrack = {
  visible: boolean
  speed: number
  phase: number
  offset: Offset
  keys: Key<Offset>[]
}
export const zeroOffset = (): Offset => ({xyz:[0,0,0],yaw:0})
export const newActorTrack = (): ActorTrack => ({visible:true, speed:1, phase:0, offset:zeroOffset(), keys:[]})
export const clamp = (x:number, low:number, high:number) => Math.max(low, Math.min(high, x))
export const add = (a:Vec3,b:Vec3):Vec3 => [a[0]+b[0],a[1]+b[1],a[2]+b[2]]
export const subtract = (a:Vec3,b:Vec3):Vec3 => [a[0]-b[0],a[1]-b[1],a[2]-b[2]]
export function setKey<T>(keys:Key<T>[], frame:number, value:T, curve:Curve) {
  return [...keys.filter(k=>k.frame!==frame),{frame,curve,value:structuredClone(value)}].sort((a,b)=>a.frame-b.frame)
}
export const retime = (track:ActorTrack, speed:number, seconds:number) => {
  // Moving the speed slider (or freezing an extra) should not move the subject on this frame.
  track.phase += seconds*(track.speed-speed)
  track.speed=speed
}

function angleDelta(d:number) {
  return d - Math.round(d/360)*360
}
type Interpolator<T> = (get:(v:T)=>number, angle?:boolean)=>number
function interpolate<T>(keys:Key<T>[],frame:number,compose:(mix:Interpolator<T>)=>T):T|undefined {
  if(!keys.length) return
  const to = keys.findIndex(k=>k.frame>=frame)
  if(to<0) return keys[keys.length-1].value
  if(to===0 || keys[to].frame===frame) return keys[to].value
  const a=keys[to-1],b=keys[to]
  if(a.curve==='hold') return a.value
  const span=b.frame-a.frame, u=(frame-a.frame)/span
  const t=a.curve==='smooth'?u*u*(3-2*u):u
  const prev=keys[to-2]??a, next=keys[to+1]??b
  return compose((get,angle=false)=>{
    const from=get(a.value), end=get(b.value)
    const delta=angle?angleDelta(end-from):end-from
    if(a.curve!=='spline') return from+t*delta
    // Time-weighted cubic Hermite, with the tangents in the same angle interval as the segment.
    const delta0=from-get(prev.value), delta1=get(next.value)-end
    const d0=(delta+(angle?angleDelta(delta0):delta0))*span/(b.frame-prev.frame)
    const d1=(delta+(angle?angleDelta(delta1):delta1))*span/(next.frame-a.frame)
    return from+t*t*(3-2*t)*delta+t*(1-t)*((1-t)*d0-t*d1)
  })
}
export function cameraAt(keys:Key<CameraPose>[],frame:number) {
  const pose=interpolate(keys,frame,mix=>({
    position:[0,1,2].map(i=>mix(v=>v.position[i])) as Vec3,
    target:[0,1,2].map(i=>mix(v=>v.target[i])) as Vec3,
    fov:clamp(mix(v=>v.fov),4,120),
    roll:mix(v=>v.roll,true),
  }))
  if(pose && Math.hypot(...subtract(pose.position,pose.target))<0.01) {
    // At a head-on crossing the viewing direction is undefined. Borrow the incoming one.
    const key=keys.findLast(k=>k.frame<frame)??keys[0]
    const axis=subtract(key.value.target,key.value.position)
    const length=Math.hypot(...axis)
    return {...pose,target:add(pose.position,length>0?axis.map(x=>x*0.02/length) as Vec3:[0,0,-0.02])}
  }
  return pose
}
export function offsetAt(track:ActorTrack,frame:number):Offset {
  return interpolate(track.keys,frame,mix=>({
    xyz:[0,1,2].map(i=>mix(v=>v.xyz[i])) as Vec3,
    yaw:mix(v=>v.yaw,true),
  }))??track.offset
}

export function formatTime(frame:number,fps:number) {
  const seconds=Math.floor(frame/fps)
  return [Math.floor(seconds/60),seconds%60,frame%fps].map(v=>String(v).padStart(2,'0')).join(':')
}
export function advanceFrame(frame:number,delta:number,start:number,end:number,loop:boolean) {
  const length=end-start+1
  if(!loop) return clamp(frame+delta,start,end)
  return start+((frame-start+delta)%length+length)%length
}
