import { clamp, ease } from '../battle/cast-motion'
import type { Key, Pattern } from './patterns'

export const ribbonRows = 92
export const ribbonColumns = 30

const bite = (x: number, mid: number, width: number) => clamp(1 - Math.abs(x - mid) / width)
function fringe(p: Pattern, v: number) {
  switch (p.role) {
    case 'blue':
      // The outside corner is a real catch point. Shortening that
      // thread left a visible air gap when the last node snagged.
      return 1 - 0.049 * Math.pow(Math.sin(v * Math.PI * 3), 2) - 0.023 * v * (1 - ease(0.845, 1, v))
    case 'yellow':
      return 1 - 0.241 * bite(v, 0.5, 0.5)
    case 'white':
      return 1 - 0.125 * (p.layer ? v : 1 - v)
    case 'red':
      return 1 - 0.233 * bite(v, 0.32, 0.309) - 0.084 * bite(v, 0.826, 0.165) - 0.039 * v
    case 'hero':
      return 1 - 0.152 * bite(v, 0.364, 0.26) - 0.067 * bite(v, 0.79, 0.111) - 0.026 * v
  }
}
function basis(x: number, n: number) {
  const z = clamp(x) * n,
    k = Math.min(n - 1, Math.floor(z)),
    t = z - k,
    f = 1 - t
  return {
    weights: [
      -0.5 * t * f * f,
      1 - t * t * (2.5 - 1.5 * t),
      0.5 * t + 2 * t * t - 1.5 * t * t * t,
      -0.5 * t * t * f,
    ],
    nodes: [Math.max(0, k - 1), k, k + 1, Math.min(n, k + 2)],
  }
}

// A notch may put the end of the visible cloth several solver rows
// above the last knot. Bake the same bicubic footprints for the mesh
// and for any subset of its vertices used to sample a contact.
export function fabricSamples(p: Pattern, n: number) {
  const strip = p.role === 'red' || p.role === 'hero'
  const ids = new Uint16Array(n * 16),
    weights = new Float32Array(n * 16)
  function bind(k: number, u: number, v: number) {
    const s = u + (fringe(p, v) - 1) * Math.pow(u, 4)
    const top =
      bite(s, 0.612, 0.022) * 0.144 + bite(s, 0.813, 0.017) * 0.161 + bite(s, 0.392, 0.012) * 0.073
    const low =
      bite(s, 0.485, 0.021) * 0.089 + bite(s, 0.751, 0.022) * 0.151 + bite(s, 0.901, 0.013) * 0.09
    const side = strip ? low + (1 - top - low) * v : v
    const x = basis(s, p.rows),
      y = basis(side, p.columns)
    for (let a = 0; a < 4; a++)
      for (let b = 0; b < 4; b++) {
        const l = 16 * k + 4 * a + b
        ids[l] = 3 * (x.nodes[a] * (p.columns + 1) + y.nodes[b])
        weights[l] = x.weights[a] * y.weights[b]
      }
  }
  function write(
    points: Float32Array,
    vertices: Float32Array,
    roll: number,
    rootY: number,
    overhang?: Key['overhang'],
  ) {
    const c = Math.cos(roll),
      s = Math.sin(roll)
    for (let i = 0; i < n; i++) {
      let x = 0,
        y = 0,
        z = 0
      for (let j = 16 * i; j < 16 * i + 16; j++) {
        const w = weights[j],
          a = ids[j]
        x += w * points[a]
        y += w * points[a + 1]
        z += w * points[a + 2]
      }
      const drop = overhang?.(c * x - s * y) ?? 0
      const correction = Math.max(0, 0.013 - rootY - drop - s * x - c * y)
      vertices[3 * i] = x + correction * s
      vertices[3 * i + 1] = y + correction * c
      vertices[3 * i + 2] = z
    }
  }
  return { bind, write }
}
