import {
 Group, Matrix4, MeshStandardMaterial, Object3D, Vector3, type Mesh, type Intersection, type InstancedMesh,
} from 'three'
import { buildBuildings } from './buildings.js'
import { buildFoundations } from './foundations.js'
import { buildStreet } from './street.js'
import { buildChimney } from './steam.js'
import { buildStation } from './station.js'
import { buildCrowd } from './crowd.js'
import { makeCarFactory, makeContactShadow, wheelGeometry } from './cars.js'
import { halfTrack, halfWheelbase, tireRadius, smoother } from './paths.js'
import { createKit, batchMeshes, enableShadows, createInstances, updateInstances, streetEdges } from './construction.js'
import { makeReverseWall } from '../arrival/tunnel'
import { makeCharacter } from '../arrival/character'
import { cars, people, train, lead, roadPlans, sampleActor, type CastEdits } from '../studio/cast'
import type {Art} from './environment'

const signs={
  station:'Spring St',route:'6', street:'Spring St', cross:'Lafayette St', to:'Brooklyn Bridge',
  paint:'#009453', ink:'#ffffff', trim:'#255648',
}

export type Building={index:number; x:number; width:number; height:number; front:number; back:number; root:Group; start:number}
export type StreetJoint=(kind:'tree'|'lamp'|'signal',x:number,z:number,parent:Group,start:number)=>void
export function buildStage(images:Art['images'],onBuilding?:(building:Building)=>void,joint?:StreetJoint) {
  const block=new Group()
  block.name='Spring St'
  function layer(name:string) {
    const kit=createKit(block)
    kit.root.name=name
    return {...kit,images,signs}
  }
  const road=buildFoundations(layer('Cutaway and asphalt'))
  buildBuildings({...layer('Spring St storefronts'),onBuilding})
  const platform=layer('Spring St station')
  platform.root.position.y=-1.36
  const metro=buildStation(platform,!!onBuilding)

  const moving=layer('Street and platform activity').group()
  const shadow=makeContactShadow()
  const createCar=makeCarFactory(moving,shadow)
  const vehicles=roadPlans.map((plan:{paint:number;wagon:boolean},index:number)=>{
    const car=createCar(plan.paint,plan.wagon)
    car.root.name=cars[index].name
    car.root.userData.actor=cars[index].id
    return car
  })
  const tires=createInstances(moving,wheelGeometry(),new MeshStandardMaterial({
    vertexColors:true,metalness:.28,roughness:.43,clippingPlanes:streetEdges
  }),vehicles.length*4)
  tires.userData.actors=[]
  const crowd=buildCrowd(moving,shadow)
  for(const person of people)person.color=crowd.people[person.index].coat
  const street=buildStreet(layer('Signals, streetlights and trees'),joint)
  const steam=buildChimney(layer('Chimney'))
  metro.train.userData.actor=train.id
  batchMeshes(block)
  enableShadows(block)
  const character=makeCharacter()
  block.add(character.shadow)
  function poseLead(frame:number,fps:number,edits:CastEdits){
    character.place(sampleActor(lead,frame,fps,edits))
  }

  // Each dynamic group stays separate from the static batches. The tire and body
  // instances carry their owner index, for picking and sampling a single actor.
  const wheel=new Object3D()
  const matrix=new Matrix4()
  const forward=new Vector3()
  function poseTraffic(frame:number,fps:number,edits:CastEdits,only=-1){
    tires.count=0
    for(const actor of cars){
      if(only>=0 && only!==actor.index)continue
      const car=vehicles[actor.index]
      const pose=sampleActor(actor,frame,fps,edits)
      car.root.visible=pose.visible
      if(!pose.visible)continue
      car.root.position.set(pose.x,pose.y,pose.z)
      car.root.rotation.y=pose.yaw
      car.root.updateMatrix()
      car.chassis.rotation.z=pose.a*.0033
      car.chassis.rotation.x=-pose.v*pose.v*pose.k*.0059
      car.tail.color.setHex(16718086).multiplyScalar(1.02+3.75*pose.brake)
      car.rays.opacity=.39+.54*pose.brake
      for(let j=0;j<4;j++) {
        const side=j%2?1:-1
        const {roll,steer}=pose.wheels[j]
        wheel.position.set(j>1?halfWheelbase:-halfWheelbase,tireRadius,side*halfTrack)
        wheel.rotation.set(0,steer+(side<0?Math.PI:0),roll*side,'YXZ')
        wheel.updateMatrix()
        matrix.multiplyMatrices(car.root.matrix,wheel.matrix)
        tires.userData.actors[tires.count]=actor.index
        tires.setMatrixAt(tires.count++,matrix)
      }
    }
    updateInstances(tires)
  }
  function poseMetro(frame:number,fps:number,edits:CastEdits){
    const pose=sampleActor(train,frame,fps,edits)
    const {x,y,z,yaw,doors,angle}=pose
    const yOffset=y+6.32
    metro.train.visible=pose.visible
    // The local train geometry was authored 13 m ahead of the track origin.
    // Rotate around its nose so an edited yaw never drifts the headlamp off the rails.
    metro.train.rotation.y=yaw
    metro.train.position.set(x-13*Math.sin(yaw),yOffset,z-13*Math.cos(yaw))
    for(const axle of metro.wheels)axle.rotation.z=angle
    metro.doors[0].position.x=-.747*doors
    metro.doors[1].position.x=.747*doors
    const fade=pose.visible?smoother((x+24.4)/1.58)*smoother((23.98-x)/2.4):0
    forward.set(Math.cos(yaw),0,-Math.sin(yaw))
    metro.headlamp.position.set(x,yOffset-4.96,z).addScaledVector(forward,.347)
    metro.headlamp.target.position.set(x,yOffset-6.435,z).addScaledVector(forward,6.25)
    metro.headlamp.intensity=32*fade
    for(const flare of metro.flares)flare.material.opacity=.58*fade
  }
  function posePeople(frame:number,fps:number,edits:CastEdits,only=-1) {
    crowd.paint(people.map(person=>only<0||person.index===only?sampleActor(person,frame,fps,edits):null),only)
  }
  function tick(frame:number,fps:number,edits:CastEdits) {
    poseLead(frame,fps,edits)
    poseMetro(frame,fps,edits)
    poseTraffic(frame,fps,edits)
    posePeople(frame,fps,edits)
    street(frame/fps)
    steam(frame/fps)
  }
  let interior:ReturnType<typeof makeReverseWall>|undefined
  function reverseAngle(amount:number){
    if(amount>0&&!interior){
      interior=makeReverseWall(metro.exitSign)
      block.add(interior.scene)
    }
    interior?.update(amount)
  }
  function reflect(height:number) {
    road.visible=road.userData.sidewalkWet.visible=height>.17
  }
  function identify(hit:Intersection) {
    const node=hit.object as Mesh
    if(node===crowd.sleeves&&hit.faceIndex!=null) {
      const facesPerPerson=crowd.sleeves.geometry.index!.count/3/people.length
      return people[Math.floor(hit.faceIndex/facesPerPerson)]?.id
    }
    if(hit.instanceId!==undefined) {
      const index=node.userData.actors?.[hit.instanceId]
      if(index!==undefined) return (node===tires?cars:people)[index]?.id
    }
    for(let o:Object3D|null=node;o;o=o.parent) if(o.userData.actor)return o.userData.actor as string
  }
  // InstancedMesh caches bounds for ray tests. People and wheels move between picks.
  function preparePicking(){
    for (const mesh of [tires,...crowd.batches] as InstancedMesh[])mesh.computeBoundingSphere()
    crowd.sleeves.geometry.computeBoundingSphere()
  }
  return {block,road,metro,reverseAngle,character,poseLead,vehicles,tires,crowd,tick,reflect,posePeople,poseTraffic,poseMetro,identify,preparePicking}
}
export type Stage = ReturnType<typeof buildStage>
