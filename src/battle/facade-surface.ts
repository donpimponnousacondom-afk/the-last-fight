import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, type Material } from 'three'
import type { Hit, LoosePieces } from './facade-debris'

export type XYZ = [x: number, y: number, z: number]
export type Bay = {
  index: number
  x: number
  height: number
  width: number
  front: number
}
export type Piecework = {
  bay: Bay
  source: Mesh<BufferGeometry, Material>
  shape: BufferGeometry
  group: Group
  random: () => number
  debris: LoosePieces
  animate: (callback: (clock: number) => void) => void
  own: <T extends Material>(material: T) => T
}

type Strike = Hit & { rx: number; ry: number }
const street = (x: number, z: number) => 5 + Math.hypot(x, 10.12 - z) / 13
const hits = new WeakMap<Bay, Strike[]>()
function impacts(b: Bay) {
  const prior = hits.get(b)
  if (prior) return prior
  const i = b.index
  const list: Strike[] = []
  if (i === 4) list.push({ x: 2.41, y: 3.37, rx: 1.55, ry: 1.15, at: 0.058, strength: 0.89 })
  if (i === 3) list.push({ x: -3.24, y: 3.788, rx: 1.69, ry: 1.398, at: 2.63, strength: 1.09 })
  if (i === 2) list.push({ x: -7.68, y: 3.67, rx: 1.53, ry: 1.18, at: 2.943, strength: 0.938 })
  const x = b.x + [0.521, 0.047, -1.073, 0.701, -0.935, 0.948][i]
  const y = [5.036, 5.531, 6.339, 6.252, 6.147, 5.49][i]
  list.push({
    x,
    y,
    rx: [1.53, 1.73, 1.43, 2.083, 2.037, 2.137][i],
    ry: [1.67, 2.13, 1.874, 2.712, 2.583, 2.04][i],
    at: street(x, b.front),
    strength: 1.139,
  })
  const edge = i % 2 ? 1 : -1
  list.push({
    x: b.x + edge * b.width * 0.272,
    y: b.height - 3.38,
    rx: 2.237,
    ry: 3.911,
    at: 9.073 + Math.abs(x) * 0.016,
    strength: 0.909,
  })
  hits.set(b, list)
  return list
}

// Leave the hero's one warm fourth-floor pane and its masonry surround
// alone. The warm window is pulled free on its own track.
export function protectedPane(b: Bay, x: number, y: number) {
  return b.index === 2 && Math.abs(x + 8.42) < 1.224 && y > 9.878 && y < 12.953
}

export function breach(b: Bay, x: number, y: number, extra = 0): Hit | undefined {
  if (protectedPane(b, x, y)) return
  const noise =
    0.112 * Math.sin(2.41 * x + 2.32 * y) +
    0.087 * Math.cos(3.27 * x - 1.621 * y) +
    0.077 * Math.sin(x * 18.6 + y * 13.4)
  for (const h of impacts(b)) {
    const dx = x - h.x,
      dy = y - h.y
    const radius = Math.hypot((dx + dy * 0.219) / (h.rx + extra), dy / (h.ry + extra))
    if (radius > 1 + noise) continue
    return {
      x: h.x,
      y: h.y,
      at: h.at + Math.hypot(dx, dy) / 14.41,
      strength: h.strength * (1.109 - 0.248 * radius),
    }
  }
}

export function pressure(b: Bay, x: number, y: number): Hit {
  const list = impacts(b)
  const low = y < 3.41
  const h = low ? list[0] : y < b.height * 0.683 ? list[list.length - 2] : list[list.length - 1]
  const dist = Math.hypot(x - h.x, y - (low ? 1.77 : h.y))
  return { x: h.x, y: low ? 1.77 : h.y, at: h.at + dist / 17.72, strength: h.strength }
}

export const phase = (u: number, a: number, b: number) => {
  const t = Math.max(0, Math.min(1, (u - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export function corners(g: BufferGeometry, start: number) {
  const pos = g.attributes.position
  let l = Infinity,
    r = -Infinity,
    b = Infinity,
    t = -Infinity
  for (let j = start; j < start + 4; j++) {
    const x = pos.getX(j),
      y = pos.getY(j)
    l = Math.min(l, x)
    r = Math.max(r, x)
    b = Math.min(b, y)
    t = Math.max(t, y)
  }
  return { l, r, b, t, z: pos.getZ(start) }
}

// Each face is present until a particular fracture, or revealed by it.
// Sorting the index buffer once makes seeking an exact range change. No
// regenerated geometry or per-tick CSG is needed for either direction.
export class Surface {
  private p: number[] = []
  private uv: number[] = []
  private color: number[] = []
  private patches: { time: number; start: number; count: number }[] = []
  poly(time: number, points: XYZ[], tint?: Color, map?: (x: number, y: number) => [number, number]) {
    const start = this.p.length / 3
    for (const [x, y, z] of points) {
      this.p.push(x, y, z)
      if (tint) this.color.push(tint.r, tint.g, tint.b)
      if (map) this.uv.push(...map(x, y))
    }
    this.patches.push({ time, start, count: points.length })
  }
  get empty() {
    return this.p.length === 0
  }
  bake(work: Piecework, material: Material, name: string, reveal = false) {
    if (this.empty) return
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.p, 3))
    if (this.color.length) geometry.setAttribute('color', new Float32BufferAttribute(this.color, 3))
    if (this.uv.length) geometry.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    const times: number[] = [],
      indices: number[] = []
    for (const { time, start, count } of this.patches.sort((a, b) =>
      reveal ? a.time - b.time : b.time - a.time,
    )) {
      for (let j = 1; j < count - 1; j++) {
        indices.push(start, start + j, start + j + 1)
        times.push(time)
      }
    }
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    const out = new Mesh(geometry, material)
    out.name = name
    out.castShadow = work.source.castShadow && !material.transparent
    out.receiveShadow = work.source.receiveShadow
    work.group.add(out)
    work.animate((clock) => {
      let low = 0,
        high = times.length
      while (low < high) {
        const mid = (low + high) >>> 1
        if (reveal ? times[mid] <= clock : times[mid] > clock) low = mid + 1
        else high = mid
      }
      out.visible = low > 0
      geometry.setDrawRange(0, 3 * low)
    })
    return out
  }
}

export function roomBox(
  sheet: Surface,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  tint: Color,
  until = Infinity,
) {
  const l = x - w * 0.5,
    r = x + w * 0.5,
    b = y - h * 0.5,
    t = y + h * 0.5,
    f = z + d * 0.5,
    k = z - d * 0.5
  sheet.poly(
    until,
    [
      [l, b, f],
      [r, b, f],
      [r, t, f],
      [l, t, f],
    ],
    tint,
  )
  sheet.poly(
    until,
    [
      [r, b, k],
      [l, b, k],
      [l, t, k],
      [r, t, k],
    ],
    tint,
  )
  sheet.poly(
    until,
    [
      [l, b, k],
      [l, b, f],
      [l, t, f],
      [l, t, k],
    ],
    tint,
  )
  sheet.poly(
    until,
    [
      [r, b, f],
      [r, b, k],
      [r, t, k],
      [r, t, f],
    ],
    tint,
  )
  sheet.poly(
    until,
    [
      [l, t, f],
      [r, t, f],
      [r, t, k],
      [l, t, k],
    ],
    tint,
  )
  sheet.poly(
    until,
    [
      [l, b, k],
      [r, b, k],
      [r, b, f],
      [l, b, f],
    ],
    tint,
  )
}
