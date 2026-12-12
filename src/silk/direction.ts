import {clamp,ease,type Role} from '../battle/cast-motion'
import type {Track,Pulse} from './patterns'
import {makeTake} from './solve'
import {recover,type Retreat} from '../battle/rescue'

const breath=(s:number,x:number,r:number)=>Math.exp(-((s-x)**2)/(r*r))
export const cuts=[0,240,390,810,918,1080]
export const names=['Thread','The warning','The cape','Black Crown','Six tails']
export function section(frame:number){return Math.max(0,cuts.findLastIndex(n=>frame>=n&&n<1080))}
export const dropAt=3
export const landAt=3.236
export const landingDuration=1.97
const blueFront:Pulse={start:dropAt,centre:[2.17,.06,0],strength:1.04}
const warning:Pulse={start:.5417,centre:[1.83,.07,-.12],strength:.82}
const final:Pulse={start:.504,centre:[.04,.01,-.05],strength:.52}
export const tracks={
 thread:(t:number)=>({
  action:'brace',phase:.464*ease(2.4,3.09,t)+.536*ease(3.21,4.87,t),seed:.543,
  wind:.55+.56*ease(.24,1.94,t)+.245*Math.sin(1.528*t),
  lift:-.13+.328*breath(t,1.27,.418)-.186*breath(t,1.98,.33)+.698*breath(t,2.822,.234),
  gusts:[{start:2.457,centre:[1.76,.141,-.451],strength:.608}],
 }),
 inspector:(t:number)=>({
  action:'brace',phase:ease(.631,2.872,t),seed:.814,
  wind:.768+.121*Math.sin(t*1.824),lift:-.191+.228*breath(t,1.136,.308),gusts:[warning],
 }),
 express:(t:number)=>({
  action:'dodge',phase:ease(.756,2.584,t),seed:1.713,
  wind:.682+.131*Math.sin(t*1.743),gusts:[{...warning,centre:[3.395,.044,.51]}],
 }),
 blue:(t:number)=>({
  action:'fall',phase:clamp((t-landAt)/landingDuration),seed:.64,
  wind:.581+.21*Math.sin(t*2.37)+.887*ease(.84,2.14,t),
  lift:-.07+.444*breath(t,1.53,.511)-.225*breath(t,2.66,.333)+.464*breath(t,3.414,.165),
  gusts:[blueFront],
 }),
 arrival:(t:number)=>{
  const fall=clamp((t-2.239)/.761)
  const offset=1-fall*fall
  return {action:'land',phase:clamp((t-dropAt+.116)/1.396),
   root:[-offset*.584,offset*4.68,0],wind:.59+.419*breath(t,2.647,.571),
   seed:2.4,lift:.853*breath(t,2.91,.236)-.432*breath(t,3.41,.349),
   gusts:[{start:dropAt,centre:[.443,0,0],strength:.54}]}
 },
 crown:(t:number)=>({
   action:'surge',phase:.427*ease(.64,1.9,t),seed:2.573,
   power:.067+.768*ease(.211,1.816,t),wind:.743+.191*ease(.01,1.661,t),
   lift:.219*breath(t,.491,.384)+.452*breath(t,1.387,.245),
   gusts:[{start:1.0167,centre:[2,.13,.61],strength:.395}],
 }),
 burst:(t:number)=>({
  action:'ascend',phase:.605*ease(.016,1.345,t)+.046*ease(1.25,2.9,t),
  seed:1.29,power:ease(.176,1.075,t),wind:.627+.577*ease(.14,.618,t),lift:.163*breath(t,.473,.218),
  gusts:[final],
 }),
} satisfies Record<string,Track>
export type Part=keyof typeof tracks
export const fabrics:Record<Part,[Role,number]>={
 thread:['hero',4],inspector:['white',2.5],express:['yellow',2.5],blue:['blue',7],
 arrival:['hero',7],crown:['red',1.8],burst:['hero',2.7],
}
// Both performers and the cloth solver work relative to the captain's
// original foot mark. The runner faces left, the captain is unmirrored.
const exit:Retreat={
 role:'blue',x:0,floor:0,z:0,exit:-9.991,arrival:4.378,lift:5.126,move:5.649,clear:6.989,front:1,
}
export function blueExitAt(t:number,role:Retreat['role']='blue'){
 const result=recover({...exit,role},t)
 // Plant the near foot just short of the captain's head, then lean back
 // over the shared grip while the runner turns towards the exit.
 result.carrier.x-=.257*ease(4.664,5.068,t)*(1-ease(5.194,5.476,t))
 return result
}

export const carryBlue:Track=t=>carryOut(t,'blue')
export function carryOut(t:number,role:Retreat['role']){
 const fall=tracks.blue(t)
 if(t<exit.lift-.024)return fall
 const {dropped,raise}=blueExitAt(t,role)
 // Let the shoulders rise before the hem. While the runner turns, the
 // broad sheet is still heavy on the ground. Air returns after the fold,
 // so only the loose edge catches up with the retreating pair.
 const wake=ease(exit.move+.052,exit.move+.692,t)
 const turn=ease(exit.lift+.287,exit.move+.395,t)
 return {
   ...fall,root:[dropped.x,dropped.y,dropped.z] as [number,number,number],roll:dropped.roll,
   drop:1-.095*raise-.481*wake,reverse:turn,
   lift:-.38+.364*Math.sin(t*7.52),wind:1.04+.212*Math.sin(t*4.65),
 }
}
export function makePart(part:Part,live=false){
 const [role,duration]=fabrics[part]
 const motion=live&&part==='blue'?carryBlue:tracks[part]
 return makeTake(role,motion,duration,part==='burst')
}
