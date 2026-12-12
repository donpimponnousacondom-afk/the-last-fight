import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Object3D } from 'three'
import { bankTime,bodyDamage,channels,firstKick,footprint,loose,outward,readMotor,restAt,ricochet,rows,size,stopAt,taxiX,taxiZ,tireY,unseat } from '../src/battle/motor'

const bytes=readFileSync(new URL('../public/shots/vehicles.bin',import.meta.url))
const buffer=Uint8Array.from(bytes).buffer
const motor=readMotor(buffer)
function at(id:number,t:number){
 const body=new Object3D()
 motor.place(id,t,body)
 return body
}

test('Two 240 Hz vehicle takes stitch with an exact hold and continuous orientations',()=>{
 assert.equal(buffer.byteLength,rows*channels*4)
 assert.throws(()=>readMotor(buffer.slice(0,800)))
 assert.throws(()=>at(-1,43))
 assert.throws(()=>at(0,NaN))
 assert.equal(bankTime(0),0)
 assert.equal(bankTime(54),restAt)
 assert.equal(bankTime(outward),restAt)
 assert.equal(bankTime(118),stopAt)
 for(let id=0;id<size;id++){
   const a=at(id,firstKick+restAt+.01)
   const b=at(id,outward)
   assert.deepEqual(a.position,b.position)
   assert.deepEqual(a.quaternion.toArray(),b.quaternion.toArray())
   for(let j=0;j<3*240;j++)for(const begin of [firstKick,outward]){
     const p=at(id,begin+j/60+.004)
     assert.ok(Math.abs(p.quaternion.length()-1)<1e-8)
     assert.ok(p.position.toArray().every(Number.isFinite))
   }
 }
})

test('Cabs yield at the landings, lift from the road and leave an open lane for the M6 rescue',()=>{
 for(let i=0;i<5;i++){
   const start=at(i,33).position
   assert.ok(Math.abs(start.x-taxiX(i))<.001 && Math.abs(start.z-taxiZ)<.001 && Math.abs(start.y-tireY)<.001)
   assert.equal(bodyDamage(i,footprint(i)-.001),0)
   assert.equal(bodyDamage(i,ricochet(i)+.51),1)
   assert.ok(at(i,ricochet(i)+.46).position.y>1)
   for(let f=2410;f<=2670;f+=3){
     const x=at(i,f/60).position.x
     assert.ok(i<3?x< -9.45:x>7.5,'Cab '+i+' in the pickup lane at '+f)
   }
   assert.ok(at(i,54).position.distanceTo(at(i,68).position)>.3)
   assert.ok(motor.events.some(e=>e.cab===i&&e.time<outward))
   assert.ok(motor.events.some(e=>e.cab===i&&e.time>outward))
 }
 for(const [i,tire] of loose.entries()){
   const t=unseat(i)
   assert.equal(at(i+5,t-.01).visible,false)
   const wheel=at(i+5,t+.005)
   assert.ok(wheel.visible)
   const distance=wheel.position.distanceTo(at(tire.cab,t+.005).position)
   assert.ok(distance>.75&&distance<2.8)
   assert.ok(at(i+5,t+.3).position.distanceTo(wheel.position)>.42)
 }
 assert.ok(motor.events.length>=25)
 for(const hit of motor.events){
   assert.ok(hit.point.every(Number.isFinite)&&hit.force>.31)
   assert.ok(Math.abs(hit.point[0])<27&&Math.abs(hit.point[2])<19)
 }
})
