import test from 'node:test'
import assert from 'node:assert/strict'
import { Group,Mesh,MeshBasicMaterial,PlaneGeometry,PointLight,Vector3 } from 'three'
import { createKit,batchMeshes } from '../src/diorama/construction.js'
import { fixtures } from '../src/battle/fixtures'

test('A lamp yields above its anchored socket, keeps its steel length and carries its wet reflection',()=>{
 const kit=createKit(new Group())
 const x=-3.48,z=6.57
 const tube=kit.cyl(x,3.53,z,.056,.101,6.8,0x423e42,12)
 const base=kit.cyl(x,.52,z,.141,.196,.77,0x423e42,8)
 const light=new PointLight(0xffcc88,53,13.7)
 light.position.set(x,6.9,z+2.2)
 const pool=new Mesh(new PlaneGeometry(7.7,5.3),new MeshBasicMaterial({transparent:true,opacity:.116}))
 pool.position.set(x,.023,z+2.2)
 kit.root.add(light,pool)
 const set=fixtures()
 set.attach('lamp',x,z,kit.root,0)
 batchMeshes(kit.root)
 function state(t:number){
   set.pose(t)
   kit.root.updateMatrixWorld(true)
   const pos=tube.geometry.getAttribute('position')
   const rings=Array.from({length:97},(_,row)=>{
     const p=new Vector3()
     for(let i=0;i<16;i++)p.add(new Vector3().fromBufferAttribute(pos,(96-row)*17+i))
     return p.multiplyScalar(1/16).applyMatrix4(tube.matrixWorld)
   })
   const length=rings.reduce((v,p,i)=>i?v+p.distanceTo(rings[i-1]):v,0)
   assert.ok(Math.abs(length-6.8)<.001)
   return {rings,base:base.getWorldPosition(new Vector3()),light:light.getWorldPosition(new Vector3()),
      pool:pool.getWorldPosition(new Vector3()),watts:light.intensity,glow:pool.material.opacity}
 }
 const first=state(0),last=state(45)
 assert.ok(first.light.distanceTo(new Vector3(x,6.9,z+2.2))<.0001)
 assert.deepEqual(first.base,last.base)
 for(let i=0;i<=12;i++)assert.deepEqual(first.rings[i],last.rings[i])
 assert.ok(last.rings[80].x<x-2.1)
 assert.ok(last.rings[32].x>x-1.1)
 assert.ok(last.light.x<x-3)
 assert.ok(Math.abs(last.light.x-last.pool.x)<.045)
 assert.ok(last.watts<5&&last.glow<.013)
 assert.ok(state(104).base.y>2)
 assert.deepEqual(state(0),first)
 assert.deepEqual(state(45),last)
})
