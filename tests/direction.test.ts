import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { Director } from '../src/studio/director'
import { actorPose, cars, people, cast, train, focalPoint } from '../src/studio/cast'
import { exposureFrames } from '../src/studio/exposures'
import { preset } from '../src/studio/presets'
import { cameraTransform } from '../src/studio/rig'
import { blankProject, changeDuration, changeFPS, readProject } from '../src/studio/project'
import { advanceFrame, cameraAt, formatTime, retime, setKey, type CameraPose, type Key } from '../src/studio/tracks'
import { sampleTrain, trafficRoutes, pedestrianRoutes } from '../src/diorama/paths.js'

const block=preset('block',1440,950)
const street=preset('street',1440,950)
const subway=preset('subway',1440,950)
const near=(a:number,b:number,tolerance=1e-10)=>assert.ok(Math.abs(a-b)<tolerance,`${a} vs ${b}`)
const vector=(a:number[],b:number[])=>a.forEach((v,i)=>near(v,b[i]))

test('all reference cameras match the measured eye and aim at 1440 × 950',()=>{
  vector(block.position,[64.08687221153879,47.725759067679085,100.91069968964676])
  vector(block.target,[.6669532580306666,.8641193276217068,.9768981192710745])
  vector(street.position,[19.48698945915217,9.149841067829454,42.105780938836546])
  vector(street.target,[3.1,3.38,5.3])
  vector(subway.position,[15.262364689897634,-3.7692828694358673,37.237824555195616])
  vector(subway.target,[3.2,-5.59,11.37])
  for(const view of [block,street,subway])assert.equal(view.fov,22)
})

test('camera stays on axis when rolling and the block fits both landscape and portrait',()=>{
  for(const [w,h] of [[393,852],[1920,1080],[320,516],[950,320],[1440,950],[820,1180]]){
    const p=preset('block',w,h)
    const cam=new PerspectiveCamera()
    cameraTransform(cam,{...p,roll:60},w/h)
    const center=new Vector3(...p.target).project(cam)
    near(center.x,0)
    near(center.y,0)
    cameraTransform(cam,p,w/h)
    for(const x of [-24,24])for(const y of [-10.05,.15])for(const z of [-15,15]){
      const screen=new Vector3(x,y,z).project(cam)
      assert.ok(Math.max(Math.abs(screen.x),Math.abs(screen.y))<1)
    }
  }
})

test('all animated actors have stable IDs, including the underground platform',()=>{
  assert.equal(people.length,33)
  assert.equal(cars.length,11)
  assert.equal(new Set(cast.map(a=>a.id)).size,46)
  assert.equal(actorPose(people[0],0,24,{}).position[1],.1401)
  near(actorPose(people[17],0,24,{}).position[1],-6.757)
  vector(actorPose(cars[1],0,24,{}).position,[-5.84,0,11.92])
  vector(actorPose(train,0,24,{}).position,[-11.825533333333325,-6.32,13])
  vector(actorPose(people[4],24,24,{}).position,[3.9106005737648,.1401,4.8402924472084194])
})
test('absolute time reconstructs train, foot plants and tire angles in any seek order',()=>{
  const samplers=[...trafficRoutes(),...pedestrianRoutes()]
  for(const t of [-1.22,0,.32,1.51,7.88,12.58,29.4,120.9]){
    for(const plan of samplers){
      const initial=plan.sample(t)
      plan.sample(t+200)
      plan.sample(t-30)
      assert.deepEqual(plan.sample(t),initial)
    }
    const first=sampleTrain(t)
    near(first.x,sampleTrain(t+29.7).x)
    near(first.doors,sampleTrain(t+29.7).doors)
  }
  assert.equal(sampleTrain(0).doors,0)
  assert.equal(sampleTrain(11).doors,1)
  assert.equal(sampleTrain(11).velocity,0)
  assert.equal(sampleTrain(16).doors,0)
  assert.ok(sampleTrain(16).velocity>0)
})

test('looping and reverse playback include both boundary frames',()=>{
  assert.equal(advanceFrame(59,1,20,59,true),20)
  assert.equal(advanceFrame(20,-1,20,59,true),59)
  assert.equal(advanceFrame(21,-82,20,59,true),59)
  assert.equal(advanceFrame(20,-2,20,59,false),20)
  assert.equal(formatTime(24*61+8,24),'01:01:08')
  const d=new Director(block)
  d.p.start=48
  d.p.end=97
  d.seek(96);d.play(true);d.tick(1000);d.tick(1125)
  assert.equal(d.p.frame,49)
  d.speed=-1
  d.tick(1250)
  assert.equal(d.p.frame,96)
  d.p.loop=false
  d.tick(4250)
  assert.equal(d.p.frame,48)
  assert.equal(d.playing,false)
  d.step(1)
  assert.equal(d.p.frame,49)
})
test('camera interpolation preserves key poses, unwraps roll and respects cuts',()=>{
  let keys:Key<CameraPose>[]=[]
  keys=setKey(keys,0,{...street,roll:170},'linear')
  keys=setKey(keys,24,{...subway,roll:-170},'hold')
  keys=setKey(keys,48,block,'smooth')
  assert.deepEqual(cameraAt(keys,0),keys[0].value)
  near(cameraAt(keys,12)!.roll,180)
  assert.deepEqual(cameraAt(keys,47),keys[1].value)
  assert.deepEqual(cameraAt(keys,48),block)
  assert.deepEqual(cameraAt(keys,100),block)
  keys=setKey(keys,24,subway,'spline')
  assert.equal(keys.length,3)
  assert.deepEqual(cameraAt(keys,24),subway)
  for(let n=0;n<49;n++)assert.ok(cameraAt(keys,n)!.position.every(Number.isFinite))
  const opposite=setKey<CameraPose>(setKey<CameraPose>([],0,{...street,position:[-1,0,0],target:[0,0,0]},'linear'),2,{...street,position:[1,0,0],target:[0,0,0]},'linear')
  const crossing=cameraAt(opposite,1)!
  assert.notDeepEqual(crossing.target,crossing.position)
})

test('speed changes and freeze retain local time, including on the train',()=>{
  for(const id of ['car-02','npc-05','train-01']){
    const d=new Director(block)
    d.choose(id);d.seek(43)
    const a=d.pose()
    d.freeze()
    d.seek(244)
    assert.deepEqual(d.pose(),a)
    d.freeze()
    vector(d.pose().position,a.position)
    d.editTrack(track=>retime(track,-1,d.p.frame/d.p.fps))
    d.step(1)
    near(d.pose().time,a.time-1/d.p.fps)
  }
})

test('actor keys interpolate offsets without moving the base animation or another actor',()=>{
  const d=new Director(block)
  const other=d.pose(cars[0])
  d.freeze()
  const original=d.pose()
  d.key(true,'linear')
  d.seek(24)
  d.poseEdit('x',original.position[0]+5,'linear')
  d.poseEdit('yaw',original.yaw+20,'linear')
  assert.equal(d.actorTrack.keys.length,2)
  d.seek(12)
  near(d.pose().position[0],original.position[0]+2.5)
  near(d.pose().yaw,original.yaw+10)
  d.seek(0)
  assert.deepEqual(d.pose(cars[0]),other)
  assert.deepEqual(d.pose().position,original.position)
  d.resetActor()
  assert.equal(Object.keys(d.p.edits).length,0)
  d.undo()
  assert.equal(d.actorTrack.keys.length,2)
  d.undo(true)
  assert.equal(d.actorTrack.keys.length,0)
})

test('follow, chronophotography, camera path and cast edits survive a shot roundtrip',()=>{
  const d=new Director(block)
  d.key(false,'smooth');d.seek(80);d.manual(street);d.key(false,'smooth')
  d.seek(35)
  assert.deepEqual(d.p.camera,cameraAt(d.p.keys,35))
  d.p.trace.on=true
  d.choose('npc-06')
  d.poseEdit('z',5,'linear')
  d.focus(true)
  d.seek(17)
  assert.deepEqual(d.p.camera.target,focalPoint(d.subject,d.pose()))
  const copy=new Director(subway)
  copy.load(JSON.parse(JSON.stringify(d.p)))
  assert.deepEqual(copy.p,d.p)
  for(const n of [22,3,111,12,16,24,3]){
    copy.seek(n);d.seek(n)
    assert.deepEqual(copy.p.camera,d.p.camera)
    assert.deepEqual(copy.pose(),d.pose())
  }
  assert.deepEqual(exposureFrames(d.p),[21,15,9])
  d.seek(24)
  assert.deepEqual(exposureFrames(d.p),[6,42,12,36,18,30])
})
test('changing the shot timebase preserves seconds and rejects colliding keys',()=>{
  const d=new Director(block)
  d.key(false,'smooth');d.seek(48);d.manual(street);d.key(false,'linear')
  d.p.start=12
  changeFPS(d.p,60)
  assert.equal(d.p.start,30)
  assert.equal(d.p.frame,120)
  assert.equal(d.p.end,1799)
  assert.equal(d.p.keys[1].frame,120)
  d.seek(121);d.key(false,'linear')
  const copy=structuredClone(d.p)
  assert.throws(()=>changeFPS(d.p,24),/same frame/)
  assert.deepEqual(d.p,copy)
  changeDuration(d.p,1)
  assert.equal(d.p.length,122)
  assert.deepEqual(readProject(d.p),d.p)
})
test('rejects broken, untrusted or non-finite shot data before changing the current project',()=>{
  const p=blankProject(block)
  const d=new Director(street)
  for(const corrupt of [{frame:-1},{fps:27},{start:719},{camera:{...block,roll:NaN}},{edits:{fake:{}}},{trace:{...p.trace,count:999}},{camera:{...block,position:block.target}}]){
    assert.throws(()=>d.load({...p,...corrupt}))
    assert.deepEqual(d.p.camera,street)
  }
})

test('custom framing follows the same point after orbit, retime, actor edit and reload',()=>{
  const d=new Director(block)
  d.choose('npc-19')
  d.seek(24)
  d.focus(true)
  const {position,target}=d.p.camera
  const pose:CameraPose={position:[position[0]+1,position[1]+.5,position[2]-1],
    target:[target[0]-.2,target[1]+.4,target[2]],fov:41.25,roll:-2.75}
  d.manual(pose)
  const follow=structuredClone(d.p.follow!)
  vector(follow.eye,[2.1,.8,6.2])
  vector(follow.aim,[-.2,.4,0])
  d.step(8)
  const now=d.pose()
  near(d.p.camera.position[0],now.position[0]+2.1)
  near(d.p.camera.target[0],now.position[0]-.2)
  d.replaceTrack(d.p.subject,{...d.actorTrack,offset:{xyz:[.75,0,0],yaw:0}})
  near(d.p.camera.target[0],now.position[0]+.55)
  const copy=new Director(street)
  copy.load(JSON.parse(JSON.stringify(d.p)))
  copy.seek(24)
  near(copy.p.camera.position[0],pose.position[0]+.75)
  assert.equal(copy.p.camera.fov,pose.fov)
  assert.equal(copy.p.camera.roll,pose.roll)
  copy.focus(true)
  const unlocked=copy.p.camera
  copy.step(10)
  assert.deepEqual(copy.p.camera,unlocked)
  copy.undo()
  assert.deepEqual(copy.p.follow,follow)
})
