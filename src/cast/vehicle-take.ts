import { Group, Mesh, MeshStandardMaterial } from 'three'
import { batchMeshes, createKit } from '../diorama/construction.js'
import { makeCarFactory, makeContactShadow, wheelGeometry } from '../diorama/cars.js'
import { wreckableCab } from '../battle/fleet'
import { bodyDamage, footprint, ricochet, tireY } from '../battle/motor'
import { clamp } from '../battle/cast-motion'

export const contacts = [
  { title: 'Rear quarter', yaw: -.78, pitch: .283 },
  { title: 'Door & sill', yaw: .29, pitch: .216 },
  { title: 'Hood', yaw: .76, pitch: .324 },
  { title: 'Front pillar', yaw: 2.58, pitch: .301 },
  { title: 'Roof', yaw: .488, pitch: .356 },
] as const

// Hold the undercarriage in the inspection rig. Retain the wheels on their
// bent hubs here, so a change of viewing angle reveals the suspension travel.
// Free-flight and detached wheel transforms live in the street simulation.
export function makeCabStudy() {
  const body = new Group()
  const kit = createKit(new Group())
  const {root} = makeCarFactory(kit,makeContactShadow())(16755971)
  batchMeshes(kit.root)
  const tire = new Mesh(wheelGeometry(), new MeshStandardMaterial({
    vertexColors: true, metalness: .28, roughness: .43
  }))
  const variants = new Map<number,ReturnType<typeof wreckableCab>>()
  let selected = 4
  function select(index:number) {
    if (!contacts[index]) throw new RangeError('Choose a cab from 1 to 5.')
    if (!variants.has(index)) {
      const set = wreckableCab(root,tire,index)
      set.cab.position.y=tireY
      variants.set(index,set)
      body.add(set.cab)
    }
    selected=index
    for (const [i,v] of variants) v.cab.visible=i===index
  }
  function pose(seconds:number){
    const c=variants.get(selected)!
    // Stretch the two short contacts, preserving the original time inside
    // both pulses. Skip the long float between the running step and the hit.
    const land=footprint(selected)
    const impact=ricochet(selected)
    const enter=selected===4?land:impact
    const front=selected===4?.202:.226
    const time=seconds<1.38 && selected!==4
      ? land-.08+clamp(seconds/1.38)*.56
      : seconds<1.38 ? land-.46+seconds/3
      : seconds<3.96 ? enter+front*clamp((seconds-1.38)/2.58)
      : enter+front+(seconds-3.96)*(selected===4?1.39:1)
    c.pose(bodyDamage(selected,time),time,true)
    for (const wheel of c.wheels) wheel.visible=true
  }
  return {body,select,pose}
}
