import { BufferAttribute, DynamicDrawUsage } from 'three'
import type { Key } from './patterns'
import { clamp, ease } from '../battle/cast-motion'

// Split four warp lines in the weave. The two sides of each cut have
// coincident vertices before the rip arrives. After it passes, each lip
// gets separate normals, curl and tension. A reverse seek joins them again.
const slits = [
  { v: 0.125, begin: 0.56, end: 0.86, depth: 0.198, bend: -0.026, size: 0.068 },
  { v: 0.375, begin: 0.0, end: 0.563, depth: 0.449, bend: 0.088, size: 0.208 },
  { v: 0.625, begin: 0.744, end: 1, depth: 0.336, bend: -0.028, size: 0.112 },
  { v: 0.8125, begin: 0.311, end: 0.599, depth: 0.276, bend: -0.068, size: 0.113 },
]
export const cuts = slits.length

export function tornWeave(rows: number, width: number) {
  const pitch = width + cuts + 1
  const lips = slits.map((s, i) => Math.round(s.v * width) + i)
  const edge = new BufferAttribute(new Float32Array(pitch * (rows + 1)), 1).setUsage(DynamicDrawUsage)
  const bias = new Float32Array(edge.count)
  const threads = new Int8Array(edge.count)
  const seam = (j: number) => lips.includes(j)
  const v = (k: number, j: number, u: number) => {
    const y = (j - lips.filter((n) => n < j).length) / width
    let across = y
    for (const [index, s] of slits.entries()) {
      const delta = y - s.v
      const taper = 1 - ease(0, 0.122, Math.abs(delta))
      if (taper <= 0) continue
      const q = clamp((1 - u) / s.depth)
      const comb = 0.0041 * Math.sin(91 * u + index) + 0.0032 * Math.sin(257 * u + index)
      const waviness = s.bend * q * (1 - q * 0.527) + comb
      across += taper * waviness * ease(0.434, 0.79, u)
      if (Math.abs(bias[k]) < taper) {
        bias[k] = taper * (j > lips[index] ? 1 : -1)
        threads[k] = index
      }
    }
    return across
  }
  function separate(
    points: Float32Array,
    damage: number,
    t: number,
    roll: number,
    rootY: number,
    overhang?: Key['overhang'],
  ) {
    const c = Math.cos(roll),
      s = Math.sin(roll)
    const depths = slits.map((tip) => tip.depth * ease(tip.begin, tip.end, damage))
    edge.array.fill(0)
    if (damage > 0)
      for (let round = 0; round <= rows; round++) {
        const u = round / rows
        for (let j = 0; j < pitch; j++) {
          const k = round * pitch + j,
            b = bias[k]
          if (!b) continue
          const n = threads[k],
            slit = slits[n]
          const d = depths[n] + u - 1
          if (d <= 0) continue
          const q = clamp(d / slit.depth)
          const spring = 1 - Math.cos(Math.PI * 0.5 * q)
          const v = slit.size * (0.57 * q + 0.43 * spring)
          const side = Math.sign(b)
          const gust = Math.sin(8.43 * t - 16.33 * u + n * 3.47 + side * 0.85)
          const curl = Math.cos(7 * t - 18.22 * u + side * 2.038 + n * 2.891)
          const ix = k * 3
          points[ix] += v * Math.abs(b) * (0.965 + 0.381 * side + gust * 0.441)
          points[ix + 1] += b * v * (1.065 + 0.463 * gust)
          points[ix + 2] += v * b * (1.36 * curl + 0.641)
          const drop = overhang?.(c * points[ix] - s * points[ix + 1]) ?? 0
          const floor = Math.max(0, 0.013 - rootY - drop - points[ix] * s - points[ix + 1] * c)
          points[ix] += s * floor
          points[ix + 1] += c * floor
          edge.setX(k, ease(0, 0.026, d) * Math.abs(b) ** 11)
        }
      }
    edge.needsUpdate = true
  }
  function closeNormals(normals: ArrayLike<number> & { [index: number]: number }, damage: number) {
    slits.forEach((slit, n) => {
      const reach = slit.depth * ease(slit.begin, slit.end, damage)
      for (let i = 0; i <= rows; i++) {
        const j = (i * pitch + lips[n]) * 3
        const same = 1 - ease(0, 0.048, reach + i / rows - 1)
        if (!same) continue
        for (let l = j; l < j + 3; l++) {
          const h = (normals[l + 3] - normals[l]) * 0.5 * same
          normals[l] += h
          normals[l + 3] -= h
        }
      }
    })
  }
  return { seam, edge, v, separate, closeNormals }
}
