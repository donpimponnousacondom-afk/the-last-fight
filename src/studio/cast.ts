import { trafficRoutes, pedestrianRoutes, sampleTrain } from '../diorama/paths.js'
import { blocking } from '../arrival/performance'
import { newActorTrack, add, offsetAt, type ActorTrack, type Vec3 } from './tracks'

export type Kind = 'people' | 'traffic' | 'train' | 'lead'
export type Actor = {
  id:string
  kind:Kind
  name:string
  index:number
  underground:boolean
  color:number
}
export type CastEdits = Record<string,ActorTrack>
export type ActorPose = {
  id:string
  position:Vec3
  yaw:number
  visible:boolean
  time:number
}
export const toRad = Math.PI/180
export const roadPlans = trafficRoutes()
export const walkPlans = pedestrianRoutes()
const pad=(n:number)=>String(n+1).padStart(2,'0')
const paint:Record<number,string>={
  2241873:'Navy', 16755971:'Yellow', 10397358:'Silver',
  2304306:'Black', 14343128:'White', 6952728:'Red'
}
export const cars:Actor[] = roadPlans.map((plan:{paint:number;wagon:boolean},index:number)=>({
  id:'car-'+pad(index),kind:'traffic',index, underground:false, color:plan.paint,
  name: (plan.paint===16755971?'Taxi':paint[plan.paint]+(plan.wagon?' wagon':' sedan'))+' '+pad(index)
}))
export const people:Actor[] = walkPlans.map((plan:{flag?:string},index:number)=>{
  const underground=planPosition(index,0).y<0
  const kind=plan.flag==='seat'?'Seated':plan.flag==='phone'?'Phone':plan.flag?'Waiting':underground?'Commuter':'Walker'
  return {id:'npc-'+pad(index),kind:'people',index, underground,color:0, name:kind+' '+pad(index)}
})
export const train:Actor = {id:'train-01',kind:'train',name:'6 train',index:0, color:0x009453, underground:true}
export const lead:Actor={id:'hero-01',kind:'lead',name:'Red Scarf',index:0,color:0xe11832,underground:true}
export const cast=[...cars,...people,train,lead]
export function defaultTrack(id:string){
  return {...newActorTrack(),visible:id!==lead.id}
}
export const byId = new Map(cast.map(actor=>[actor.id,actor]))
export const defaultActor='npc-05'

export function planPosition(index:number,seconds:number) {
  return walkPlans[index].sample(seconds)
}

// Positions are in metres, with Y up. The platform sits 1.36 m below the station's local origin.
export function sampleActor(actor:Actor, frame:number, fps:number, edits:CastEdits) {
  const track=edits[actor.id], time=track?frame/fps*track.speed+track.phase:frame/fps
  const offset=track && offsetAt(track,frame)
  const [dx,dy,dz]=offset?.xyz??[0,0,0]
  const angle=(offset?.yaw??0)*toRad
  const common={id:actor.id,time, visible:track?.visible??true}
  if(actor.kind==='lead'){
    const pose=blocking(time)
    return {...common,x:pose.x+dx,y:pose.y+dy,z:pose.z+dz,yaw:pose.yaw+angle,visible:!!track?.visible&&pose.x+dx> -23.15&&pose.x+dx<23.99}
  }
  if(actor.kind==='traffic') {
    const pose=roadPlans[actor.index].sample(time)
    const x=pose.x+dx,z=pose.z+dz
    return {...pose,...common, x, y:dy, z, yaw:pose.yaw+angle,visible:common.visible&&Math.abs(x)<30.4&&Math.abs(z)<21.4}
  }
  if(actor.kind==='people'){
    const pose=planPosition(actor.index,time)
    return {...pose,...common,x:pose.x+dx,y:pose.y-(actor.underground?1.36:0)+dy,z:pose.z+dz,yaw:pose.yaw+angle}
  }
  const motion=sampleTrain(time)
  const x=motion.x+dx
  return {...motion,...common,x,y:-6.32+dy,z:13+dz,yaw:angle,
    visible:common.visible&&x>-24.6&&x<55.95}
}
export function actorPose(actor:Actor,frame:number,fps:number,edits:CastEdits):ActorPose {
  const {x,y,z,yaw,visible,time}=sampleActor(actor,frame,fps,edits)
  return {id:actor.id,position:[x,y,z],yaw:yaw/toRad,visible,time}
}
export function focalPoint(actor:Actor,pose:ActorPose):Vec3 {
  const turn=pose.yaw*toRad
  return add(pose.position,actor.kind==='train'?[-5*Math.cos(turn),.3,5*Math.sin(turn)]:[0,actor.kind==='traffic'?.82:actor.index>=29?.59:.93,0])
}
