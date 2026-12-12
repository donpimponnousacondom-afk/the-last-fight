import {Color,InstancedMesh,MeshBasicMaterial,Object3D,SphereGeometry} from 'three'
import {type Board} from '../battle/panel-renderer'
import {clamp,ease} from '../battle/cast-motion'
import {makePressure} from '../battle/pressure'
import {seededRandom} from '../diorama/construction.js'
import {Shutter} from '../diorama/shutter'
import type {Vec3} from '../studio/tracks'
import {cuts,names,dropAt,blueExitAt,makePart,section,type Part} from './direction'
import {dress} from './surface'
import {holdOn,dressRelief} from '../battle/rescue'
import type {Performer} from '../battle/company'
const {sin,cos,exp}=Math
const street=.032,station=-6.757
function dust(){
 const n=223
 const random=seededRandom(821)
 const rows=Array.from({length:n},()=>[random(),random(),random(),random(),random(),random()])
 const mesh=new InstancedMesh(new SphereGeometry(1,5,4),new MeshBasicMaterial({color:new Color(3.1,1.81,.647),toneMapped:false}),n)
 mesh.frustumCulled=false
 const node=new Object3D()
 function pose(t:number,d:number,push:number,age:number,ambient:number,fall=false){
   let count=0
   const frame=clamp(age)
   const blaze=ease(0,.12,age)*(1-ease(.411,2.38,age))
   for(let i=0;i<n;i++){
     const [a,b,c,q,r,s]=rows[i]
     const wind=push*(.76+q*.5)
     const drift=wind*(1-exp(-5*frame))
     const y=((8*b+t*(.143+.23*r)*(fall?-1:1)+24)%8)-.22
     node.position.set((a-.5)*11+drift+sin(t*.673+r*6)*.17,d+y+blaze*r*.68,(c-.527)*4.7)
     const size=(.0028+.009*q)*(.491+.509*sin(4*t+12*r)**2)*(i<71?ambient:blaze)*ease(0,.209,y)
     if(size<.00031)continue
     node.scale.set(size*(.62+blaze*2),size*(.624+s),size)
     node.rotation.z=s*6+frame*.88;node.updateMatrix();mesh.setMatrixAt(count++,node.matrix)
   }
   mesh.count=count
   mesh.instanceMatrix.needsUpdate=true
 }
 return {mesh,pose}
}

export function makeReel(b:Board,blueX=-2.89,blueZ=12.296){
 const cache=new Map<Part|'exit',ReturnType<typeof makePart>>()
 const samples=new Map<Part,ReturnType<typeof dress>>()
 const {renderer,model:m,aim,place,marks:k,scene}=b
 const shutter=new Shutter()
 const gold=makePressure(),ice=makePressure(0x398bff,369),red=makePressure(0xe01a31,198)
 const motes=dust()
 scene.add(gold.body,ice.body,red.body,motes.mesh)
 const cast=new Map<Part,ReturnType<typeof place>>()
 let relief:Performer|undefined
 let reliefShadow:ReturnType<typeof k.shade>|undefined
 let downShadow:ReturnType<typeof k.shade>|undefined
 let index=-1,pixels=0,live=false
 let record:ReturnType<Board['render']>
 function add(part:Part,x:number,y:number,z:number,face:1|-1=1){
   const id=live&&part==='blue'?'exit':part
   if(!cache.has(id))cache.set(id,makePart(part,live))
   const take=cache.get(id)!
   const actor=place(take.role,x,y,z,{face,floor:part==='arrival'||part==='blue'?false:y})
   cast.set(part,actor)
   samples.set(part,dress(actor,take))
   return actor
 }
 function detach(){
   for(const rack of samples.values())rack.dispose()
   samples.clear();cast.clear()
   for(const pulse of [gold,ice,red])pulse.sample(-1)
   motes.mesh.visible=false
   index=-1
 }
 function reset(clip:number,w:number,composing=false){
   live=composing
   motes.mesh.visible=true
   for(const rack of samples.values())rack.dispose()
   samples.clear();cast.clear()
   index=clip;pixels=w
   relief=undefined;reliefShadow=undefined;downShadow=undefined
   b.start(9,w)
   for(const pulse of [gold,ice,red])pulse.sample(-1)
   if(index===1){
     const x=-1.52,z=10.63
     add('inspector',x,station,z,-1)
     b.chorus.add(add('express',x+1.565,station,z-.635,-1).body)
     ice.body.position.set(x-1.83,station,z-.12)
     motes.mesh.position.set(x,0,z)
     return
   }
   const x=index===2?blueX:-2.89,z=index===2?blueZ:12.296
   motes.mesh.position.set(x,0,z)
   if(!live){
     m.coach(29,0,[-13.16,.026,7.44],0,.88)
     for(let i=0;i<4;i++)m.cab(i,-2.61+i*4.86,.028,8.6)
   }
   if(index===0){
     add('thread',x,street,z)
     gold.body.position.set(x+1.76,street,z-.451)
   }else if(index===2){
     add('blue',x,street,z)
     add('arrival',x+2.617,street,z+.04,-1)
     k.shade(x+2.617,street,z+.04,1.58,.72)
     downShadow=k.shade(x-.21,street,z,1.467,.61)
     // Keep the runner on a separate ink pass. Even where their wrists
     // meet, the two silhouettes have independent paper edges.
     relief=place('blue',x-9.991,street,z,{floor:false,front:live})
     if(live){
       dressRelief(relief)
     }
     reliefShadow=k.shade(x-9.991,street,z,1.274,.621)
     gold.body.position.set(x+2.17,street,z)
   }else if(index===3){
     add('crown',x,street,z,-1)
     red.body.position.set(x-2,street,z+.61)
   }else{
     add('burst',x,street,z)
     gold.body.position.set(x+.04,street,z-.05)
   }
 }
 function draw(seconds:number,composeOnly=false){
   const t=seconds-cuts[index]/60
   for(const [part,rack] of samples){
     const key=rack.seek(t)
     if(part==='arrival'&&key.root){
        const body=cast.get(part)!.body
        body.position.set(blueX+2.617-key.root[0],street+key.root[1],blueZ+.04)
        body.visible=t>2.196
     }
   }
   // Camera and air share one time origin. The first jolt is sharp, then
   // a smaller rotational recoil decays over a few frames.
   const x=index===1?-1.52:index===2?blueX:-2.89,y=index===1?station:street,z=index===1?10.63:index===2?blueZ:12.296
   function lens(tx:number,ty:number,range:number,angle:number,h:number,fov:number,roll:number,age:number,gain:number,blur:number){
     const impulse=age>=0?gain*exp(-5.61*age):0
     const shake=impulse*(.054*sin(73*age)+.033*cos(128*age))
     const lift=impulse*(.065*cos(61*age)+.02*sin(119*age))
     const point:Vec3=[x+tx+shake,y+ty+lift,z]
     const pos:Vec3=[x+tx+range*sin(angle),y+h,z+range*cos(angle)]
     aim(pos,point,fov,roll+impulse*1.526*cos(49*age+.29),blur)
   }
   switch(index){
     case 0:{
       const u=ease(-.38,4.382,t),pull=ease(1.43,3.669,t)
       const age=t-2.457
       gold.sample(age,.487)
       motes.pose(t,y,-4.2,age,.723)
       lens(-.851+.583*pull,1.279-.284*pull,3.735+.217*u+2.274*pull,.399-.726*u,1.46-1.09*u,
        25.56+2.53*pull,1.73-3.59*u,age,.646,73)
       break
     }
     case 1:{
       const u=ease(-.25,2.925,t),pull=ease(.237,1.413,t)
       const age=t-.5417
       ice.sample(age,.732)
       motes.pose(t,y,3.99,age,.518,true)
       lens(.314+.493*pull,1.404-.391*pull,3.091+2.258*pull,-.461+.753*u,1.669-1.141*u,
         23.41+4.81*pull,-3.3+6.6*u,age,.815,56)
       break
     }
     case 2:{
       const age=t-dropAt
       const u=ease(-.537,3.741,t),wide=ease(1.843,3.132,t),sink=ease(3.627,5.384,t)
       const follow=ease(4.683,7.684,t)
       const captain=cast.get('blue')!
       captain.finish(.806*ease(3.267,4.52,t),.3*Math.exp(-((age-.189)**2)/.00078))
       const {carrier,dropped,grip,twist,raise}=blueExitAt(composeOnly?t:0)
       captain.body.position.set(x+dropped.x,y+dropped.y,z+dropped.z)
       captain.body.rotation.set(0,0,dropped.roll)
       const ally=relief!
       ally.body.visible=composeOnly
       ally.body.position.set(x+carrier.x,y+carrier.y,z+carrier.z)
       ally.body.rotation.set(0,twist,carrier.roll,'YXZ')
       ally.body.scale.x=carrier.face
       ally.pose(t,carrier.action,carrier.phase,0,carrier.blend)
       if(composeOnly)for(const arc of ally.costume.children)
         if(arc.name.startsWith('Echo '))arc.position.y+=.123
       ally.finish(.177+.193*raise)
       downShadow!.position.x=x+dropped.x-.141
       reliefShadow!.visible=composeOnly
       reliefShadow!.position.set(x+carrier.x,y+.018,z+carrier.z)
       holdOn(ally,captain,grip)
       const rest=t-(3.236+.67*1.97)
       const landing=rest>0?exp(-6*rest)*sin(rest*58):0
       gold.sample(age,1)
       motes.pose(t,y,-4.291,age,.874)
       if(!composeOnly)m.coach(34+t,ease(.421,2.812,age)*.693,[-13.16,.026,7.44],0,.88)
       if(!composeOnly)for(let i=0;i<4;i++){
         const a=clamp((age-.332-.139*i)/.796)
         const j=Math.sin(Math.PI*a)
         m.cab(i,-2.61+i*4.86+.234*ease(0,1,a),.028+j*(i?.196:.42),8.6,j*(i?.073:-.218),0)
       }
       // Keep both the handoff and Red Scarf in the wide shot. Follow
       // the first two strides, then bank back to the waiting figure as
       // the last length of wet cape slips out at the left of the frame.
       const open=composeOnly?ease(3.21,4.569,t):0
       const billow=composeOnly?.412*exp(-((t-3.627)**2)/.115):0
       const brace=ease(4.628,5.592,t)
       const run=ease(5.622,6.35,t)
       const returnToHero=ease(6.322,7.035,t)
       const between=(a:number,b:number)=>a+(b-a)*open
       lens(between(-1.138+1.697*wide-2.271*sink-.28*follow,.358-.211*brace-1.236*run+3.348*returnToHero),
        between(1.052+.157*wide-.731*sink+.085*follow,.77+.131*brace+.123*run-.054*returnToHero)+.023*landing+billow,
        between(5.267+.386*u+3.026*wide-2.729*sink-1.418*follow,9.384-1.433*brace+2.75*run-5.34*returnToHero)+billow,
        between(-.549+.684*u+.174*sink-.283*follow,-.138+.192*brace+.105*run-.377*returnToHero),
        between(1.743-1.351*u+1.051*sink+1.361*follow,1.31+.864*brace-.815*run-.471*returnToHero),
        between(30.64+.968*wide-6.49*sink,29.52+.436*brace+.61*run-1.881*returnToHero),
        between(-1.34+2.77*u-3.22*sink+1.857*follow,-2.61+5.293*brace-7.838*run+8.874*returnToHero)+.48*landing,
        age,1.274,between(45+29*sink,48-15*run+18*returnToHero))
       break
     }
     case 3:{
       const u=ease(-.173,2.235,t),age=t-1.0167
       red.sample(age,.418)
       motes.pose(t,y,4.562,age,.924)
       lens(.978-.578*u,1.346-.044*u,4.837-.289*u,.428-.876*u,.711+.649*u,
         27.245,4.81-6.62*u,age,.428,74)
       break
     }
     case 4:{
       const age=t-.504
       const u=ease(-.092,.928,t),leave=ease(.541,3.612,t)
       gold.sample(age,1)
       motes.pose(t,y,2.83,age,1.169)
       m.buildings.pose(.456*ease(.491,3.48,t))
       m.coach(44+t,.963*ease(.716,3.04,t),[-13.16,.026,7.44],0,.88)
       for(let i=0;i<4;i++){
         const a=ease(.639+i*.103,3.23+i*.211,t)
         m.cab(i,-2.61+i*4.86+1.22*a,.028+a*(i?3.26:4.71),8.6,a*(i?.34:1.101),-.349*a)
       }
       lens(-.478+.466*u,1.236+.563*u-.04*leave,4.213+4.496*u+.626*leave,
        -.287+.291*u+.172*leave,1.641-1.101*u+.282*leave,
        24.62+2.574*u,-3.45+3.493*u-.479*leave,age,1.04,48)
       break
     }
   }
   if(!composeOnly)record=b.render(seconds)
 }
 function frame(n:number,w:number,angle=0){
   const i=section(n)
   if(index!==i||w!==pixels||live)reset(i,w)
   if(angle>0)shutter.render(renderer,w,Math.round(w*9/16),angle,delta=>{
     // Do not mix across editorial cuts.
     draw(Math.max(cuts[i],Math.min(cuts[i+1]-1,n+delta))/60)
   })
   else draw(n/60)
   return renderer.domElement
 }
 function setup(n:number,w:number){
   const i=section(n)
   if(index!==i||w!==pixels||!live)reset(i,w,true)
   draw(n/60,true)
 }
 return {frame,setup,detach,read:()=>record,clip:()=>names[index]}
}
