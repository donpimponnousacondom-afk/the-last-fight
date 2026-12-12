import {
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  type Material,
  type Object3D,
} from 'three'
import { halfTrack, halfWheelbase, tireRadius } from '../diorama/paths.js'
import { makeTaxiDamage } from './taxi-damage'
import { bodyDamage, firstKick, loose, ricochet, spring, tireY, unseat, type Motor } from './motor'
import { ease } from './cast-motion'

// Use the actual cab from the peaceful set. The production clones can leave
// the edges of the street, carry their own light failures and distort their
// own vertices without writing into the original traffic's materials.
export function wreckableCab(source: Group, tire: Mesh, index: number) {
  const cab = source.clone(true)
  cab.name = 'Cab ' + (index + 1)
  cab.position.set(0, 0, 0)
  cab.rotation.set(0, 0, 0)
  cab.visible = true
  const materials = new Map<Material, Material>()
  const lights: { material: MeshBasicMaterial; initial: Color }[] = []
  const chassis = cab.children.find((c) => c instanceof Group)!
  const springs = chassis.position.clone()
  function isolate(original: Material) {
    if (!materials.has(original)) {
      const clone = original.clone()
      clone.onBeforeCompile = original.onBeforeCompile
      clone.customProgramCacheKey = original.customProgramCacheKey
      clone.clippingPlanes = null
      if (clone instanceof MeshPhysicalMaterial) {
        clone.clearcoat = 0.91
        clone.clearcoatRoughness = 0.142
      }
      if (clone instanceof MeshBasicMaterial && !clone.transparent && !clone.map) {
        lights.push({ material: clone, initial: clone.color.clone() })
      }
      materials.set(original, clone)
    }
    return materials.get(original)!
  }
  cab.traverse((node: Object3D) => {
    if (!(node instanceof Mesh)) return
    if (node.parent === cab && (node.material as Material).transparent && node.position.y < 0.09)
      node.visible = false
    node.material = Array.isArray(node.material) ? node.material.map(isolate) : isolate(node.material)
  })
  const wheels = Array.from({ length: 4 }, (_, j) => {
    const wheel = tire.clone()
    const side = j % 2 ? 1 : -1
    wheel.userData.wheelIndex = j
    wheel.rotation.y = side > 0 ? 0 : Math.PI
    wheel.position.set(j > 1 ? halfWheelbase : -halfWheelbase, tireRadius, side * halfTrack)
    cab.add(wheel)
    return wheel
  })
  const damage = makeTaxiDamage(cab, index)
  const removal = loose.findIndex((s) => s.cab === index)
  function pose(amount: number, time: number, liveSuspension = false) {
    damage.pose(amount)
    const age = time - ricochet(index)
    const fall = ease(0.043, 0.312, age)
    const spark = ease(0.481, 0.524, age) * (1 - ease(0.541, 0.616, age))
    const drain = (1 - 0.918 * fall + 0.65 * spark) * (1 - 0.81 * ease(0.62, 2.1, age))
    for (const { material, initial } of lights) material.color.copy(initial).multiplyScalar(drain)
    chassis.position.copy(springs)
    chassis.rotation.set(0, 0, 0)
    if (liveSuspension) {
      const { heave, pitch, roll } = spring(index, time)
      const damp = 1 - ease(firstKick, firstKick + 0.109, time)
      chassis.position.y += damp * heave
      chassis.rotation.set(roll * damp, 0, pitch * damp)
    }
    if (removal >= 0) wheels[loose[removal].wheel].visible = time < unseat(removal)
  }
  function roof(time: number) {
    const { heave, roll } = spring(index, time)
    return (
      tireY +
      damage.roof(bodyDamage(index, time)) +
      (heave - 0.43 * roll) * (1 - ease(firstKick, firstKick + 0.109, time))
    )
  }
  function dispose() {
    damage.dispose()
    materials.forEach((m) => m.dispose())
    cab.removeFromParent()
  }
  return { cab, wheels, pose, roof, dispose }
}

export function buildFleet(source: Group, tire: Mesh) {
  const root = new Group()
  const cabs = Array.from({ length: 5 }, (_, i) => wreckableCab(source, tire, i))
  for (const { cab } of cabs) root.add(cab)
  const free = loose.map(({ cab, wheel }) => {
    const hub = new Group()
    const part = tire.clone()
    part.rotation.y = wheel % 2 ? 0 : Math.PI
    hub.name = 'Loose wheel · cab ' + (cab + 1)
    hub.add(part)
    hub.visible = false
    root.add(hub)
    return hub
  })
  function reset() {
    for (const hub of free) hub.visible = false
    for (const { cab } of cabs) {
      cab.visible = false
      cab.scale.setScalar(1)
    }
  }
  function direct(t: number, motor: Motor, physical: boolean) {
    for (const [j, { cab, pose }] of cabs.entries()) {
      if (physical) motor.place(j, t, cab)
      if (!cab.visible) continue
      pose(bodyDamage(j, t), t, physical)
    }
    for (const [j, hub] of free.entries()) {
      if (physical) motor.place(5 + j, t, hub)
      else hub.visible = false
    }
  }
  return { root, reset, direct, cabs, free }
}
