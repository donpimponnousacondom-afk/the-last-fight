import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera,Vector3 } from 'three'
import { blocking, perform, service, steps } from '../src/arrival/performance'
import { lengths, sampleCloth } from '../src/arrival/scarf'
import { atSubframe } from '../src/diorama/shutter'
import { actorPose, lead, people, sampleActor, train } from '../src/studio/cast'
import { cameraTransform } from '../src/studio/rig'
import { readProject } from '../src/studio/project'
import { cameraAt } from '../src/studio/tracks'
import { Director } from '../src/studio/director'

const shot=readProject(JSON.parse(readFileSync(new URL('../public/shots/arrival.json',import.meta.url),'utf8')))
const at=(t:number)=>sampleActor(train,t*shot.fps,shot.fps,shot.edits)

test('the 6 stops, opens its first door, clears the scarf and starts moving after closure',()=>{
  assert.equal(shot.length/shot.fps,18)
  assert.equal(shot.fps,60)
  assert.equal(shot.end,1079)
  assert.equal(shot.subject,lead.id)
  assert.equal(shot.edits[train.id].speed,service.speed)
  assert.equal(shot.edits[train.id].phase,service.phase)
  assert.equal(actorPose(lead,0,60,{}).visible,false)
  assert.equal(actorPose(lead,0,60,shot.edits).visible,false)
  assert.equal(at(0).doors,0)
  assert.ok(at(0).x< -21)
  assert.ok(at(6.4).velocity===0)
  assert.equal(at(7.7).doors,1)
  assert.equal(at(9.49).doors,1)
  assert.equal(at(11.25).doors,0)
  assert.ok(at(12.49).velocity>0)
  assert.ok(at(17.9).x>50)
  for(let n=0;n<shot.length;n++){
    const t:number=n/shot.fps
    const pose=perform(t)
    const car=at(t)
    if(t<6.2)assert.ok(Math.abs(car.x-1.935-pose.origin.x)<1e-8)
    // Check clearance against the two 747 mm door leaves while they finish sliding.
    const clear=(x:number,z:number,radius:number)=>{
      if(Math.abs(z-11.65)<radius) assert.ok(Math.abs(x-10.365)+radius<car.doors*.747,'door contact at '+n)
    }
    clear(pose.origin.x,pose.origin.z,.27)
    for (const {ankle} of pose.legs) clear(pose.origin.x+ankle.x,pose.origin.z+ankle.z,.12)
    if(Math.abs(pose.origin.z-11.65)<.14)assert.equal(car.doors,1)
    if(t>9.6){
      const cloth:Float32Array[]=sampleCloth(t)
      for(const row of cloth){
        for(let i=2;i<row.length;i+=3)assert.ok(row[i]+pose.origin.z<11.61,'cloth caught at '+n)
      }
    }
  }
})

test('fixed steps reproduce all scarf points with bounded speed and inextensible strips',()=>{
  const saved=structuredClone(sampleCloth(10.625))
  let previous=sampleCloth(0)
  for(let n=1;n<shot.length;n++){
    const data=sampleCloth(n/shot.fps)
    for(let i=0;i<2;i++) {
      const row=data[i],step=lengths[i]/(row.length/3-1)
      for(let j=3;j<row.length;j+=3){
        const position=new Vector3().fromArray(row,j)
        const gap=position.distanceTo(new Vector3().fromArray(row,j-3))
        assert.ok(Math.abs(gap-step)<.000001,'stretch at '+n)
        const speed=position.distanceTo(new Vector3().fromArray(previous[i],j))*shot.fps
        assert.ok(speed<6.5,'unstable scarf at '+n)
        assert.ok(position.y>.004,'floor penetration at '+n)
      }
    }
    previous=data
  }
  assert.deepEqual(sampleCloth(10.625),saved)
  assert.ok(sampleCloth(12.65)[0].at(-3)!>1.3)
  assert.ok(sampleCloth(16.1)[0].at(-3)!< -1.3)
})

test('planted feet stay still, arms and legs hold their lengths, and the turn leads to the stairs',()=>{
  const prev:(Vector3|undefined)[]=[]
  for(let n=390;n<shot.length;n++){
    const t=n/shot.fps,p=perform(t)
    for(const arm of p.arms){
      assert.ok(Math.abs(arm.start.distanceTo(arm.elbow)-.331)<1e-8)
      assert.ok(Math.abs(arm.wrist.distanceTo(arm.elbow)-.331)<1e-8)
    }
    p.legs.forEach(({socket,knee,ankle,toe,planted},i)=>{
      assert.ok(Math.abs(socket.distanceTo(knee)-.45)<1e-8)
      assert.ok(Math.abs(ankle.distanceTo(knee)-.45)<1e-8)
      assert.ok(toe.y>=.055)
      const foot=ankle.clone().add(new Vector3(p.origin.x,p.origin.y,p.origin.z))
      if(planted&&prev[i])assert.ok(foot.distanceTo(prev[i]!)<1e-8,'sliding at '+n)
      prev[i]=planted?foot:undefined
    })
  }
  for(const [,end,index] of steps)assert.ok(perform(end).legs[index].planted)
  assert.ok(blocking(11.9).yaw>2.65)
  assert.ok(blocking(14.1).yaw<.28)
  assert.ok(blocking(18).x>16)
})

test('the camera clears every commuter and frames the head and both torn tips',()=>{
  const cam=new PerspectiveCamera()
  for(let frame=0;frame<shot.length;frame++){
    const t=frame/shot.fps
    const view=cameraAt(shot.keys,frame)!
    cameraTransform(cam,view,16/9)
    for (const npc of people) {
      if(!npc.underground)continue
      const [x,y,z]=actorPose(npc,frame,shot.fps,shot.edits).position
      const nearest=new Vector3(x,Math.max(y,Math.min(y+1.79,cam.position.y)),z)
      assert.ok(cam.position.distanceTo(nearest)>.4,'camera contact at '+frame)
    }
    if(t<6.9)continue
    const p=perform(t)
    const location=new Vector3(p.origin.x,p.origin.y,p.origin.z)
    const top=p.head.clone().add(location)
    top.y+=.248
    assert.ok(top.project(cam).y<.93,'head cropped at '+frame)
    for(const cloth of sampleCloth(t)){
      const tip=new Vector3().fromArray(cloth,cloth.length-3).add(location).project(cam)
      assert.ok(Math.abs(tip.x)<.958&&Math.abs(tip.y)<.958,'tip cropped at '+frame)
    }
  }
})

test('shutter samples respect follow offsets and leave the shot and editor playhead intact',()=>{
  const d=new Director(shot.camera)
  d.load(shot)
  d.seek(864)
  const before=structuredClone(d.p)
  const sample=atSubframe(d.p,1/6)
  assert.deepEqual(sample.camera,cameraAt(d.p.keys,864+1/6))
  assert.deepEqual(d.p,before)
  d.focus(true)
  const a=atSubframe(d.p,-.2),b=atSubframe(d.p,.2)
  assert.notDeepEqual(a.camera.position,b.camera.position)
  assert.equal(d.p.frame,864)
  assert.equal(atSubframe({...d.p,frame:0},-.4).frame,0)
  assert.equal(atSubframe({...d.p,frame:1079},.4).frame,1079)
})
