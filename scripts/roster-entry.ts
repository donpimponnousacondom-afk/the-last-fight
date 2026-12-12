import {makeBench} from '../src/cast/stage'
import {roles} from '../src/battle/company'
import {defaultFocus,signature} from '../src/cast/take'
const canvas=document.createElement('canvas')
const scene=makeBench(canvas)
function gear(){
 const frames=[]
 const snap=(id:string)=>{frames.push({id,png:canvas.toDataURL('image/png').split(',')[1],width:canvas.width,height:canvas.height})}
 for(const role of roles){
   const f={role,action:'idle' as const,mode:'cycle' as const,items:[],focus:defaultFocus[role],energy:0,wind:110}
   scene.reset(f)
   scene.draw(role==='hero'?41:65,320,256,{yaw:.11,pitch:.07,scale:1.291},{transparent:true,profile:true})
   snap(role)
   scene.reset({...f,items:signature[role],action:role==='hero'?'run':role==='white'?'brace':role==='yellow'?'leap':role==='blue'?'idle':'surge',wind:117})
   scene.draw(role==='hero'?9:role==='white'?31:role==='yellow'?33:role==='blue'?47:24,896,672,{yaw:.128,pitch:.084,scale:.983},{transparent:true})
   snap(role+'-full')
 }
 for(const model of ['bus','taxi','cat','mail'] as const){
   scene.reset({role:'hero',action:'idle',mode:'cycle',items:[],focus:'double-take',energy:0,wind:100},model)
   scene.draw(0,512,384,{yaw:model==='bus'?.55:model==='taxi'?.651:.23,pitch:model==='taxi'?.277:.18,scale:1.15},{transparent:true})
   snap(model)
 }
 return frames
}
Object.assign(window,{gear})
