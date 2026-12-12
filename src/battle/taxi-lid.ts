import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Mesh,
  MeshStandardMaterial,
} from 'three'
import type { Panel } from './taxi-topology'
import { updateNormals } from './taxi-topology'

// Separate the actual painted bonnet (or boot lid) along its panel edges.
// Only its far seam gives way. The returned metal lip, under-skin and
// stamped tray remain visible as the lamp catches the inside of the fold.
export function splitLid(paint: Panel, index: number) {
  const front = index === 2,
    sign = front ? 1 : -1
  const hinge = front ? 1.147 : 1.757
  const lip = (z: number) => (front ? 1.719 + 0.193 * z : 2.182 - 0.14 * z)
  const extent = (x: number) => (front ? 0.666 - 0.206 * (x - 1.11) : 0.636 - 0.159 * (x - 1.66))
  const { geometry, rest } = paint
  const ix = geometry.index!.array
  const chosen: number[] = [],
    fixed: number[] = [],
    source: number[] = []
  const ids = new Map<number, number>()
  const rim = new Map<number, [number, number]>()
  function add(i: number) {
    if (!ids.has(i)) {
      ids.set(i, ids.size)
      source.push(3 * i)
    }
    return ids.get(i)!
  }
  function edge(a: number, b: number) {
    const key = Math.min(a, b) * 65536 + Math.max(a, b)
    if (rim.has(key)) rim.delete(key)
    else rim.set(key, [a, b])
  }
  for (let k = 0; k < ix.length; k += 3) {
    const a = ix[k],
      b = ix[k + 1],
      c = ix[k + 2]
    const x = (sign * (rest[a * 3] + rest[b * 3] + rest[c * 3])) / 3
    const z = (rest[a * 3 + 2] + rest[b * 3 + 2] + rest[c * 3 + 2]) / 3
    const top = Math.min(rest[a * 3 + 1], rest[b * 3 + 1], rest[c * 3 + 1])
    if (top > 0.732 && x > hinge && x < lip(z) && Math.abs(z) < extent(x)) {
      const i = add(a),
        j = add(b),
        l = add(c)
      chosen.push(i, j, l)
      edge(i, j)
      edge(j, l)
      edge(l, i)
    } else fixed.push(a, b, c)
  }
  // Keep the lid triangles in the draw range until the metal separates.
  // This keeps the earlier footfall pristine across the entire bonnet.
  const attached = chosen.map((i) => source[i] / 3)
  geometry.setIndex(fixed.concat(attached))
  const edges = Array.from(rim.values())
  const left = new Uint32Array(source.length),
    right = new Uint32Array(source.length)
  for (const [a, b] of edges) {
    left[b] = a
    right[a] = b
  }
  const relaxed = new Float32Array(source.length * 3)
  const skin = new BufferGeometry()
  const count = source.length
  const position = new BufferAttribute(new Float32Array(count * 4 * 3), 3).setUsage(DynamicDrawUsage)
  const normal = new BufferAttribute(new Float32Array(count * 4 * 3), 3).setUsage(DynamicDrawUsage)
  const colors = new BufferAttribute(new Float32Array(count * 4 * 3), 3)
  const folds = new Float32Array(count * 3)
  const charcoal = new Color(0x141920),
    lipColor = new Color(0x66696d),
    ribs = new Color(0x3e4951)
  for (let j = 0; j < count; j++) {
    const k = source[j],
      x = rest[k] * sign,
      z = rest[k + 2]
    const u = Math.max(0, Math.min(1.05, (x - hinge) / (lip(z) - hinge)))
    const part = u * u * (0.66 + 0.295 * Math.cos(4.281 * z - 0.45) + 0.106 * Math.sin(z * 12.761))
    folds[j * 3] = -sign * 0.092 * part
    folds[j * 3 + 1] = part * (front ? 0.241 : 0.159)
    folds[j * 3 + 2] = 0.037 * part
    colors.setXYZ(j, 1, 1, 1)
    const strip = Math.cos(38 * z + 0.617 * x)
    const metal = strip > 0.56 ? ribs : charcoal
    const liner = strip > 0.47 ? lipColor : ribs
    colors.setXYZ(j + count, liner.r, liner.g, liner.b)
    colors.setXYZ(j + count * 2, metal.r, metal.g, metal.b)
    colors.setXYZ(j + count * 3, ribs.r, ribs.g, ribs.b)
  }
  const faces = chosen.slice()
  for (let j = 0; j < chosen.length; j += 3) {
    const a = chosen[j],
      b = chosen[j + 1],
      c = chosen[j + 2]
    faces.push(a + count, c + count, b + count)
    faces.push(a + count * 2, b + count * 2, c + count * 2)
  }
  for (const [a, b] of edges) {
    faces.push(a, b, b + count, a, b + count, a + count)
    faces.push(a + count * 2, b + count * 3, b + count * 2, a + count * 2, a + count * 3, b + count * 3)
  }
  skin.setIndex(faces)
  skin.setAttribute('position', position)
  skin.setAttribute('normal', normal)
  skin.setAttribute('color', colors)
  skin.addGroup(0, chosen.length, 0)
  skin.addGroup(chosen.length, faces.length - chosen.length, 1)
  const inner = new MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.59,
    roughness: 0.468,
    side: DoubleSide,
  })
  const shell = Array.isArray(paint.mesh.material) ? paint.mesh.material[0] : paint.mesh.material
  inner.clippingPlanes = shell.clippingPlanes
  const mesh = new Mesh(skin, [shell, inner])
  mesh.name = front ? 'Buckled bonnet' : 'Twisted trunk lid'
  mesh.castShadow = mesh.receiveShadow = true
  function pose(bend: number) {
    const pressure = Math.min(1, Math.max(0, bend / 0.421))
    mesh.visible = pressure > 0.015
    geometry.setDrawRange(0, mesh.visible ? fixed.length : geometry.index!.count)
    if (!mesh.visible) return
    // Let adjacent sheet edges pull one another straight. The original
    // triangle tessellation should not imprint saw teeth on the opening.
    const relax = 0.286 * pressure
    for (let i = 0; i < 3; i++) {
      for (const [j] of edges) {
        const k = source[j],
          a = source[left[j]],
          b = source[right[j]]
        for (let q = 0; q < 3; q++) {
          const value = paint.target[k + q]
          relaxed[3 * j + q] = value + relax * (paint.target[a + q] + paint.target[b + q] - 2 * value)
        }
      }
      for (const [j] of edges)
        for (let q = 0; q < 3; q++) paint.target[source[j] + q] = relaxed[3 * j + q]
    }
    updateNormals(geometry)
    for (let j = 0; j < count; j++) {
      const k = source[j]
      const x = paint.target[k],
        y = paint.target[k + 1],
        z = paint.target[k + 2]
      const dx = folds[3 * j] * pressure,
        dy = folds[3 * j + 1] * pressure,
        dz = folds[3 * j + 2] * pressure
      position.setXYZ(j, x + dx, y + dy, z + dz)
      position.setXYZ(j + count, x + dx, y + dy - 0.024 - 0.009 * Math.cos(38 * rest[k + 2]), z + dz)
      position.setXYZ(j + count * 2, x, y - 0.057 - 0.013 * Math.cos(38 * rest[k + 2]), z)
      position.setXYZ(j + count * 3, x, y, z)
    }
    updateNormals(skin)
  }
  function dispose() {
    mesh.removeFromParent()
    inner.dispose()
    skin.dispose()
  }
  return { mesh, pose, dispose }
}
