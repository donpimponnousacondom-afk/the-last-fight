import { Euler, Group, Matrix4, Mesh, MeshPhysicalMaterial, Quaternion, Vector3 } from 'three'
import { halfTrack, halfWheelbase, tireRadius } from '../diorama/paths.js'
import { taxiFrame, skinWeights, type TaxiFrame } from './taxi-frame'
import { taxiGlass } from './taxi-glass'
import { splitLid } from './taxi-lid'
import { panel, updateNormals } from './taxi-topology'

// Keep placement, animation and visibility on the director's original
// objects. The clone owns only its deformed buffers, never the material,
// shadow cards, reflection map or a vertex buffer from the traffic model.
function bind(mesh: Mesh, transform: Matrix4, frame: TaxiFrame) {
  const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
  const paint = material instanceof MeshPhysicalMaterial
  const mapped = 'map' in material && !!material.map
  const glass = material.transparent && !mapped
  const decal = mapped && material.transparent
  const p = panel(
    mesh,
    transform,
    glass ? 0.082 : paint ? 0.101 : decal ? 0.075 : mapped ? 0.082 : 0.224,
    mapped,
  )
  const fold = new Float32Array(p.rest.length)
  const lightBox: number[] = []
  const drive = skinWeights(p.rest)
  const v = new Vector3(),
    delta = new Vector3(),
    out = new Vector3()
  for (let k = 0; k < fold.length; k += 3) {
    v.fromArray(p.rest, k)
    if (!paint && v.y > 1.47 && v.x > -0.8 && v.x < 0.21 && Math.abs(v.z) < 0.225) lightBox.push(k)
    frame.grain(v, delta).toArray(fold, k)
  }
  function vertex(k: number, result: Vector3) {
    return frame.sample(v.fromArray(p.rest, k), delta.fromArray(fold, k), result)
  }
  function draw(grid: Float32Array) {
    mesh.geometry = p.geometry
    drive(grid, fold, frame.height, p.target)
    for (const k of lightBox) frame.sample(v.fromArray(p.rest, k), delta, out, true).toArray(p.target, k)
    if (p.local)
      for (let k = 0; k < p.rest.length; k += 3) {
        v.fromArray(p.target, k).applyMatrix4(p.local).toArray(p.target, k)
      }
    updateNormals(p.geometry)
  }
  return { ...p, paint, glass, vertex, draw }
}

// The roof is sampled at the runner's planted foot, in the cab's own
// coordinate system. Intersect the actual moving sheet rather than using
// the centre of its bounding box (which would include the TAXI sign).
function support(top: ReturnType<typeof bind>) {
  const indices = top.geometry.index!.array
  const candidates: number[] = []
  const rest = top.rest
  for (let i = 0; i < indices.length; i += 3) {
    const a = 3 * indices[i],
      b = 3 * indices[i + 1],
      c = 3 * indices[i + 2]
    if (
      Math.min(rest[a + 1], rest[b + 1], rest[c + 1]) > 1.19 &&
      Math.max(rest[a], rest[b], rest[c]) > -0.66 &&
      Math.min(rest[a], rest[b], rest[c]) < 0.69 &&
      Math.max(rest[a + 2], rest[b + 2], rest[c + 2]) > -0.13
    )
      candidates.push(a, b, c)
  }
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3()
  return () => {
    let highest = -Infinity
    for (let k = 0; k < candidates.length; k += 3) {
      top.vertex(candidates[k], a)
      top.vertex(candidates[k + 1], b).sub(a)
      top.vertex(candidates[k + 2], c).sub(a)
      const det = b.x * c.z - b.z * c.x
      if (Math.abs(det) < 1e-10) continue
      const dz = 0.43 - a.z
      const u = (-a.x * c.z - dz * c.x) / det,
        v = (dz * b.x + a.x * b.z) / det
      if (u >= -1e-6 && v >= -1e-6 && u + v <= 1.000001)
        highest = Math.max(highest, a.y + b.y * u + c.y * v)
    }
    return highest
  }
}

function suspension(wheel: Mesh, frame: TaxiFrame, index: number) {
  const location = wheel.position.clone(),
    original = wheel.quaternion.clone()
  const bank = Math.sign(location.z),
    end = Math.sign(location.x)
  const d = location.distanceTo(frame.contact)
  const leverage = 0.105 + 0.895 * Math.exp(-0.97 * (d - 0.72) ** 2)
  const tilt = new Quaternion(),
    angle = new Euler(0, 0, 0, 'YXZ')
  return (amount: number) => {
    if (!amount) {
      wheel.position.copy(location)
      wheel.quaternion.copy(original)
      return
    }
    const s = frame.compression * leverage
    frame.project(location, wheel.position)
    // Pivot about the carrier. Keep the tyres round while the surrounding
    // arch and sill fold. The outside edge of the tread still bears weight.
    const camber = (index === 4 ? 0.58 : 0.742) * s * bank
    angle.set(camber, bank * end * (index === 3 ? -0.976 : 0.781) * s, -end * 0.33 * s)
    wheel.quaternion.copy(tilt.setFromEuler(angle)).multiply(original)
    wheel.position.z += bank * 0.176 * s
    wheel.position.x -= end * 0.069 * s
    wheel.position.y = Math.max(
      wheel.position.y + 0.063 * s,
      tireRadius * Math.cos(camber) + 0.094 * Math.abs(Math.sin(camber)),
    )
  }
}

function isWheel(mesh: Mesh) {
  const p = mesh.position
  return (
    Number.isInteger(mesh.userData.wheelIndex) ||
    (Math.abs(Math.abs(p.x) - halfWheelbase) < 0.001 &&
      Math.abs(Math.abs(p.z) - halfTrack) < 0.001 &&
      Math.abs(p.y - tireRadius) < 0.001)
  )
}

export function makeTaxiDamage(cab: Group, index: number) {
  if (!Number.isInteger(index) || index < 0 || index >= 5) throw RangeError('Unknown taxi contact')
  const frame = taxiFrame(index)
  const skins: ReturnType<typeof bind>[] = []
  const wheels: ReturnType<typeof suspension>[] = []
  for (const node of cab.children) {
    if (node instanceof Mesh && isWheel(node)) wheels.push(suspension(node, frame, index))
    if (!(node instanceof Group)) continue
    node.traverse((obj) => {
      if (!(obj instanceof Mesh)) return
      const transform = new Matrix4()
      for (let part: typeof obj.parent = obj; part && part !== cab; part = part.parent) {
        if (part.matrixAutoUpdate) part.updateMatrix()
        transform.premultiply(part.matrix)
      }
      skins.push(bind(obj, transform, frame))
    })
  }
  const top = skins.find((s) => s.paint)
  if (!top) throw Error('Missing painted taxi shell')
  const chassis = top.mesh.parent!
  const glass = skins.find((s) => s.glass)
  const cracks = glass ? taxiGlass(glass, index) : undefined
  const contact = support(top)
  const lid = index === 0 || index === 2 ? splitLid(top, index) : undefined
  const point = new Vector3(0, 1.455, 0.43),
    fallback = new Vector3()
  let current = 0,
    lastDraw = -1,
    released = false
  function position(amount: number) {
    if (!Number.isFinite(amount)) throw RangeError('Invalid taxi damage')
    return Math.max(0, Math.min(1, amount))
  }
  function roof(amount: number) {
    frame.prepare(position(amount))
    const y = contact()
    return Number.isFinite(y) ? y : frame.project(point, fallback).y
  }
  function pose(amount: number) {
    const u = position(amount)
    if (released || current === u) return
    current = u
    if (u) {
      frame.prepare(u)
      // The stage returns all five cars to pristine between cuts. If a
      // settled wreck is shown again its private GPU buffers are still valid.
      if (lastDraw !== u) {
        const grid = frame.grid()
        for (const skin of skins) skin.draw(grid)
        lid?.pose(frame.height)
        cracks?.pose(index === 4 ? u : (u - 0.25) / 0.75)
        lastDraw = u
      } else for (const skin of skins) skin.mesh.geometry = skin.geometry
    } else for (const { mesh, original } of skins) mesh.geometry = original
    if (lid) {
      if (u && lid.mesh.visible) {
        if (lid.mesh.parent !== chassis) chassis.add(lid.mesh)
      } else lid.mesh.removeFromParent()
    }
    if (cracks && glass) {
      if (u && cracks.mesh.visible) {
        if (cracks.mesh.parent !== chassis) chassis.add(cracks.mesh)
      } else cracks.mesh.removeFromParent()
    }
    for (const apply of wheels) apply(u)
  }
  function dispose() {
    if (released) return
    pose(0)
    released = true
    for (const { geometry } of skins) geometry.dispose()
    cracks?.dispose()
    lid?.dispose()
  }
  return { pose, roof, dispose }
}
