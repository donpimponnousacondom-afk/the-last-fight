import {
  CylinderGeometry,
  DynamicDrawUsage,
  Group,
  Mesh,
  MeshBasicMaterial,
  PointLight,
  Quaternion,
  Sprite,
  Vector3,
  type Object3D,
} from 'three'
import { ease } from './cast-motion'
import type { StreetJoint } from '../diorama/stage'

// Arc-length coordinates for a tapered steel tube. Two short yielded bands
// absorb most of the rotation. Integrating the tangent leaves the footplate
// bolted to the pavement and preserves the length between mounting collars.
function bendTube(pivot: Group, tube: Mesh<CylinderGeometry>, signal: boolean) {
  const g = tube.geometry.parameters
  const sections = 96
  const height = tube.scale.y * g.height
  const lo = tube.position.y - height / 2
  const step = height / sections
  const top = g.radiusTop * tube.scale.x,
    bottom = g.radiusBottom * tube.scale.x
  const geo = new CylinderGeometry(top, bottom, height, Math.max(16, g.radialSegments), sections)
  const position = geo.getAttribute('position')
  const original = position.array.slice()
  tube.geometry = geo
  tube.name = 'Yielding shaft'
  tube.userData.noBatch = true
  tube.position.set(0, 0, 0)
  tube.scale.setScalar(1)
  tube.frustumCulled = false
  geo.attributes.position.needsUpdate = true
  if ('setUsage' in position) position.setUsage(DynamicDrawUsage)
  const mounts: { mount: Group; station: number }[] = []
  function mount(at: number, label: string) {
    const group = new Group()
    group.name = label
    group.position.y = at
    mounts.push({ mount: group, station: (at - lo) / step })
    return group
  }
  const cap = mount(4.58, 'Lantern and crossarm')
  const middle = mount(3.1 - 0.137, 'Keeper ring')
  const originalPool = new Vector3()
  let pool: Mesh | undefined
  for (const part of pivot.children.slice()) {
    if (part === tube) continue
    if (
      part instanceof Mesh &&
      part.material instanceof MeshBasicMaterial &&
      part.material.transparent &&
      part.position.y < 0
    ) {
      pool = part
      pool.userData.noBatch = true
      originalPool.copy(pool.position)
      continue
    }
    if (part.position.y < 0.92) continue
    const frame = part.position.y < 3.27 ? middle : cap
    part.position.y -= frame.position.y
    frame.add(part)
  }
  pivot.add(middle, cap)
  const axis = new Vector3()
  const q = new Quaternion()
  const tangent = new Vector3()
  const centre = new Vector3()
  const ring = new Vector3()
  const locations = Array.from({ length: sections + 1 }, () => new Vector3())
  const rotations = Array.from({ length: sections + 1 }, () => new Quaternion())
  const row = new Uint8Array(position.count)
  for (let i = 0; i < row.length; i++) row[i] = Math.round((original[3 * i + 1] + height / 2) / step)
  const lower = signal ? 0.87 : 1.027
  const upper = signal ? 2.54 : 2.79
  function deformation(y: number) {
    return (
      0.779 * ease(lower, lower + 0.593, y) +
      0.368 * ease(upper, upper + 0.58, y) -
      0.147 * ease(3.71, 4.413, y)
    )
  }
  let previous = NaN,
    lastSpin = NaN
  function sample(tilt: number, spin: number) {
    if (previous === tilt && lastSpin === spin) return
    previous = tilt
    lastSpin = spin
    const inward = Math.abs(tilt)
    axis.set((signal ? 0.194 : 0.149) * Math.sign(tilt) + spin, 0, 1).normalize()
    centre.set(0, lo, 0)
    for (let j = 0; j <= sections; j++) {
      const y = lo + j * step
      if (j) {
        q.setFromAxisAngle(axis, tilt * deformation(y - step * 0.5))
        centre.add(tangent.set(0, step, 0).applyQuaternion(q))
      }
      locations[j].copy(centre)
      rotations[j].setFromAxisAngle(axis, tilt * deformation(y))
    }
    for (let i = 0; i < row.length; i++) {
      const j = row[i],
        y = lo + j * step
      const pinch =
        inward *
        ease(lower - 0.073, lower + 0.071, y) *
        (0.167 * Math.exp(-(((y - lower - 0.346) / 0.159) ** 2)) +
          0.098 * Math.exp(-(((y - upper - 0.234) / 0.126) ** 2)))
      const x = original[3 * i],
        z = original[3 * i + 2]
      // The outside of the bend stretches. The inner face wrinkles where
      // the otherwise round cross section has been squeezed into an oval.
      ring.set(x * (1 - pinch), pinch * Math.sin(y * 57) * x * 1.63, z * (1 + pinch * 0.84))
      ring.applyQuaternion(rotations[j]).add(locations[j])
      position.setXYZ(i, ring.x, ring.y, ring.z)
    }
    position.needsUpdate = true
    geo.computeVertexNormals()
    geo.boundingSphere = null
    geo.boundingBox = null
    for (const { mount, station } of mounts) {
      const j = Math.floor(station)
      mount.position.lerpVectors(locations[j], locations[j + 1], station - j)
      mount.quaternion.slerpQuaternions(rotations[j], rotations[j + 1], station - j)
    }
    if (pool) {
      pool.position
        .copy(originalPool)
        .setY(6.9 - 0.137 - 4.58)
        .applyQuaternion(cap.quaternion)
        .add(cap.position)
      pool.position.y = originalPool.y
    }
  }
  sample(0, 0)
  return sample
}

function lampPower(nodes: Object3D[], signal: boolean) {
  const lamps: ((level: number) => void)[] = []
  for (const node of nodes) {
    if (node instanceof PointLight) {
      const value = node.intensity
      lamps.push((power) => {
        node.intensity = value * power
      })
    } else if (!signal && node instanceof Sprite) {
      const value = node.material.opacity
      lamps.push((power) => {
        node.material.opacity = value * power
      })
    } else if (!signal && node instanceof Mesh && node.material instanceof MeshBasicMaterial) {
      node.userData.noBatch = true
      const bulb = node.material.clone()
      node.material = bulb
      const glow = bulb.color.clone(),
        opacity = bulb.opacity
      lamps.push((power) => {
        if (bulb.transparent) bulb.opacity = opacity * power
        else bulb.color.copy(glow).multiplyScalar(power)
      })
    }
  }
  return (power: number) => {
    for (const illuminate of lamps) illuminate(power)
  }
}

export function fixtures() {
  const pieces: ((seconds: number) => void)[] = []
  const attach: StreetJoint = (kind, x, z, parent, start) => {
    const pivot = new Group()
    pivot.name = kind + ' at ' + x
    pivot.position.set(x, 0.137, z)
    const nodes = parent.children.slice(start)
    const chief = kind === 'tree'
    const first = chief || x === -3.48
    const breakAt = first ? 41.941 + (chief ? 0.131 : 0) : 65.25 + Math.hypot(x, 10.12 - z) / 13
    const door = kind === 'signal'
    const sign = x < 0 || chief ? 1 : -1
    const bend = chief ? 1.347 : door ? 0.639 : x === -3.48 ? 0.655 : 1.074
    const power = lampPower(nodes, door || chief)
    for (const node of nodes) {
      node.position.sub(pivot.position)
      pivot.add(node)
    }
    parent.add(pivot)
    const pole = nodes[0]
    const yieldAt =
      !chief && pole instanceof Mesh && pole.geometry instanceof CylinderGeometry
        ? bendTube(pivot, pole, door)
        : null
    pieces.push((seconds) => {
      const u = Math.max(0, seconds - breakAt)
      const hit = ease(0, chief ? 1.219 : 0.681, u)
      const recoil = 0.187 * Math.sin(12.67 * u) * Math.exp(-2.04 * u) * hit
      const extra = ease(0, 0.84, seconds - 65.91)
      const sweep = ease(100.38, 102.72, seconds)
      const tilt = sign * (bend * hit + recoil + (first ? 0.139 : 0) * extra)
      const spin = 0.079 * Math.sin(u * 4.8) * hit * Math.exp(-0.51 * u)
      if (yieldAt) yieldAt(tilt, spin)
      pivot.rotation.set(
        chief ? -0.722 * hit : 0,
        chief ? spin : 0,
        (yieldAt ? 0 : tilt) + sweep * x * 0.179,
        'XYZ',
      )
      pivot.position.y = 0.137 + sweep * (6.33 + 2.86 * Math.cos(x))
      pivot.position.x = x + sweep * (x * 0.791 + Math.sin(x) * 4.597)
      pivot.position.z = z + 3.516 * sweep * Math.cos(0.58 * x)
      power(1 - 0.934 * hit + Math.sin(69 * u) ** 4 * 0.74 * hit * Math.exp(-0.956 * u))
    })
  }
  function pose(seconds: number) {
    for (const piece of pieces) piece(seconds)
  }
  return { attach, pose }
}
