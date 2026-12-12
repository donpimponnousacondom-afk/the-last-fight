import {
 AdditiveBlending, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, DoubleSide,
 Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SphereGeometry, Vector3, type Object3D
} from 'three'
import {seededRandom} from '../diorama/construction.js'
import type {Vec3} from '../studio/tracks'

export function makeMarks(){
 const group=new Group()
 const materials=new Map<string,MeshBasicMaterial>()
 const bubble=new SphereGeometry(1,18,14)
 const tile=new PlaneGeometry()
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=96
 const c=canvas.getContext('2d')!
 const g=c.createRadialGradient(48,48,0,48,48,48)
 for(const [x,a] of [[0,1],[.22,.89],[.49,.46],[.82,.091],[1,0]])g.addColorStop(x,'rgba(0,0,0,'+a+')')
 c.fillStyle=g;c.fillRect(0,0,96,96)
 const contact=new MeshBasicMaterial({map:new CanvasTexture(canvas),transparent:true,opacity:.81,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2})
 function shade(x:number,y:number,z:number,r=1.38,h=.59) {
   const node=new Mesh(tile,contact)
   node.rotation.x=-Math.PI*.5;node.position.set(x,y+.017,z);node.scale.set(r,h,1)
   group.add(node)
   return node
 }
 function ink(color:number,gain:number){
   const key=color+':'+gain
   if(!materials.has(key))materials.set(key,new MeshBasicMaterial({
     color:new Color(color).multiplyScalar(Math.abs(gain)),side:DoubleSide,toneMapped:false,
     ...(gain>0?{depthWrite:false,transparent:true,blending:AdditiveBlending}:{})
   }))
   return materials.get(key)!
 }
 function stroke(through:Vec3[],width:number,tint:number,gain=2,ends=[.03,.024]){
   const spline=new CatmullRomCurve3(through.map(v=>new Vector3(...v)))
   const steps=Math.max(16,Math.round(through.length*3.2))
   const data:number[]=[],triangles:number[]=[]
   const p=new Vector3(),normal=new Vector3()
   for(let i=0;i<=steps;i++){
     const u=i/steps
     spline.getPointAt(u,p)
     spline.getTangentAt(u,normal)
     normal.set(-normal.y,normal.x,.01*normal.z).normalize()
     const r=(Math.pow(Math.sin(Math.PI*u),.58)+ends[0]*(1-u)+ends[1]*u)*width*.5
     for(const side of [1,-1])data.push(p.x+normal.x*r*side,p.y+normal.y*r*side,p.z+normal.z*r*side)
     if(i){const j=2*i;triangles.push(j-2,j-1,j,j,j-1,j+1)}
   }
   const geo=new BufferGeometry()
   geo.setAttribute('position',new Float32BufferAttribute(data,3))
   geo.setIndex(triangles)
   const result=new Mesh(geo,ink(tint,gain))
   group.add(result)
   return result
 }
 function ring(at:Vec3,rx:number,ry:number,width:number,color:number,gain=2,tilt=0,from=0,to=2*Math.PI){
   const path:Vec3[]=[]
   for(let i=0;i<=52;i++){
     const t=from+(to-from)*i/52
     path.push([rx*Math.cos(t),ry*Math.sin(t),0])
   }
   const halo=stroke(path,width,color,gain)
   halo.rotation.z=tilt;halo.position.set(...at)
   return halo
 }
 function bead(x:number,y:number,z:number,size:number,color:number,gain=2.3){
   const bead=new Mesh(bubble,ink(color,gain));bead.scale.setScalar(size)
   bead.position.set(x,y,z)
   group.add(bead)
   return bead
 }
 function flare(at:Vec3,r:number,color:number,count=36,seed=30){
   const rng=seededRandom(seed)
   for(let i=0;i<count;i++){
     const a=Math.PI*2*rng()
     const len=r*(.48+rng()*.52)
     const x=Math.cos(a)*len,y=Math.sin(a)*len
     const z=at[2]+rng()*.7
     const inner=.12+.78*rng()
     stroke([[at[0]+x*inner,at[1]+y*inner,z],[at[0]+x,at[1]+y,z]],r*(.002+rng()*.025),color,.84+rng()*3)
     if (i%2===0)bead(at[0]+x*1.05,at[1]+y*1.05,z,.007*r,color)
   }
 }
 function clear(){
   for(const node of group.children as Mesh[]){
     if(node.geometry!==bubble&&node.geometry!==tile)node.geometry.dispose()
   }
   group.clear()
 }
 return {group,shade,ring,flare,stroke,bead,clear}
}
export type Marks=ReturnType<typeof makeMarks>
