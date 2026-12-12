import { Vector3 } from 'three'
import { ease } from '../battle/cast-motion'
import type { Anchor, Pattern } from './patterns'

const across = new Vector3(),
  warp = new Vector3(),
  tangent = new Vector3(),
  seam = new Vector3()
const { cos, sin, PI } = Math
const mix = (x: number, y: number, t: number) => x + (y - x) * t

// The live cloth follows an art-directed *air field*. Integrating a path
// of unit tangents keeps the preferred shape the same length at any wind
// speed. The solver is free to lag, wrinkle, collide, and leave this field.
// Wind is removed progressively when a body goes down.
export function drape(p: Pattern, a: Anchor, guide: Vector3[], rest = false, shear = 0) {
  const { length, width, layer, rows, columns, seed, side, role } = p
  const cape = role === 'blue',
    hero = role === 'hero',
    short = role === 'white' || role === 'yellow'
  const t = rest ? 0 : a.t
  const tempo = t * p.wave + seed
  const surge = hero ? a.power : 0,
    wing = layer % 3
  const current = a.wind,
    spin = a.frontal
  const extra = hero && layer >= 2
  const dx = side * Math.cos(0.127)
  seam.copy(a.knot)
  if (hero) {
    seam.x = mix(seam.x, a.neck.x + 0.078 * side, spin)
    seam.z = mix(seam.z, a.neck.z - 0.085, spin)
  }
  if (!cape) {
    seam.z -= wing * 0.035 * (1 - a.drop)
    seam.y -= (wing === 1 ? 0.035 : 0) * (1 - a.drop)
  }
  const ripple = 0.5 + 0.5 * sin(0.865 * t + 0.8 * seed)
  const power = role === 'red' ? a.power : 0
  for (let i = 0; i <= rows; i++) {
    const u = i / rows
    const late = t - u * (cape ? 0.79 : short ? 0.19 : 0.51)
    const phase = tempo - u * (cape ? 7.34 : short ? 7.2 : 8.45) + 0.49 * sin(0.91 * late + seed * 0.68)
    const angle = tempo * 0.687 + 1.79 - u * 5.42
    const breath = sin(late * 1.52 + 0.919 + seed) * 0.159 + 0.087 * cos(late * 2.35 + seed * 0.79)
    const wave = sin(phase) + 0.263 * sin(phase * 1.761 + 1.441) + 0.255 * sin(angle)
    const tip = sin(tempo * 1.89 - 15 * u + 0.45) * (0.21 * u * u)
    const open = extra ? 1 : surge
    // First a shallow belly, then a kick up at the trailing corners. The
    // top and bottom have different wavelengths and slightly different mass.
    let pitch = p.pitch + p.curvature * u + breath - 0.229 * sin(u * PI)
    pitch += (current - 1) * 0.471 + a.lift * (0.739 + 0.28 * cos(u * 4.68))
    if (hero && a.key.fork && wing < 2)
      pitch += a.key.fork * (wing === 0 ? 1 : -0.413) * (0.92 - 0.219 * u)
    pitch += (0.233 + (0.499 + (short ? 0.163 : 0)) * u) * wave + tip
    if (cape) pitch += 0.17 - 0.09 * wave + 0.105 * cos(u * 14.1 + tempo)
    if (power) pitch += power * (0.277 + 0.36 * sin(angle) + 0.247 * wave) * (0.36 + 0.81 * u)
    if (hero) {
      const root = wing === 0 ? 0.146 : wing === 1 ? -0.346 : 0.787
      const arc = wing === 0 ? 0.22 : wing === 1 ? -0.316 : 0.474
      const flame =
        root +
        arc * u +
        0.082 * sin(t * 2.53 + seed) +
        (0.208 + 0.519 * u) * sin(phase + 0.411) +
        0.267 * tip
      pitch = mix(pitch, flame, open)
    }
    pitch = mix(pitch, -0.281 - 0.35 * sin(5.17 * u), a.drop)
    // Reverse the airflow through the upper hemisphere. The head and
    // thorax are still obstacles while the trailing edges catch up.
    if (a.key.reverse) pitch = mix(pitch, PI - pitch, a.key.reverse)
    let yaw = 0.092 * sin(angle - 0.421) + 0.096 * sin(phase * 0.954 + 0.617) + 0.103 * (wing - 1)
    yaw += cape ? 0.09 * cos(tempo * 0.33 - u * 4) : 0
    yaw += a.drop * 0.273 + 0.087 * (side > 0 ? -1 : 1) * open
    // The shoulder wake catches the long upper strip first and spills
    // around it onto the shorter one. Separate in depth on a turn so
    // the two hems cross the line of sight at different times.
    if (hero && shear) yaw += (wing === 0 ? -0.874 : 0.856) * shear * ease(0.026, 0.404, u)
    if (rest) {
      pitch = 0
      yaw = 0
    }
    const tx = side * cos(pitch) * cos(yaw),
      ty = sin(pitch),
      tz = cos(pitch) * sin(yaw)
    tangent.set(tx, ty, tz)
    if (i) seam.addScaledVector(tangent, length / rows)
    across.set(-side * ty * cos(yaw), cos(pitch), -ty * sin(yaw))
    let roll = cape
      ? 0.564 + 0.146 * sin(angle) + 0.316 * cos(phase - 0.85)
      : 0.151 + 0.411 * sin(phase + 0.945) + 0.252 * sin(angle * 1.264)
    roll += 0.071 * tip + 0.044 * seed + 0.021 * ripple
    roll = mix(roll, 1.462, a.drop)
    if (rest) roll = 0
    across.applyAxisAngle(tangent, roll * dx)
    warp.crossVectors(tangent, across).normalize().multiplyScalar(side)
    const span = cape ? width * (0.107 + 0.893 * u) : width * (0.413 + 0.587 * ease(0, 0.239, u))
    for (let j = 0; j <= columns; j++) {
      const v = j / columns - 0.5
      const g = guide[i * (columns + 1) + j]
      let pleat = 0
      if (!rest) {
        if (cape) {
          const ridge = sin(18.86 * v + 1.13 * cos(phase * 0.644) + 0.955 * u + seed)
          pleat =
            span *
            ((0.059 + 0.023 * cos(phase + 0.81)) * ridge + 0.017 * sin(35 * v - 4.1 * u + 0.235 * t))
          pleat *= 0.991 - a.drop * 0.707
        } else pleat = span * 0.118 * cos(5.72 * v + 1.13 * sin(phase) + 0.7 * wing)
      }
      // A pleated surface has more material than its projected span.
      g.copy(seam)
        .addScaledVector(across, v * span * (rest ? 1 : cape ? 0.829 : 0.958))
        .addScaledVector(warp, pleat)
      if (!rest && cape) {
        const billow = u * u * sin(phase + 2.55 * v)
        g.y += 0.21 * billow
        g.z += 0.246 * u * cos(phase * 0.731 + 2.98 * v)
        g.x += 0.12 * side * billow
      }
      if (!rest && a.drop > 0) {
        const q = ease(0.038, 0.37, u) * a.drop
        const ridge = 0.025 + 0.081 * Math.sin(10.16 * u - 3.49 * v) ** 2
        g.y = mix(g.y, ridge, q)
        g.z += q * (0.193 + 0.23 * sin(5.325 * u))
        g.x += q * u * -side * (0.289 + 0.297 * u)
      }
    }
  }
}
