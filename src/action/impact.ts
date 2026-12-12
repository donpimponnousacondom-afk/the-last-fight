import {
  BoxGeometry,
  Color,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  Vector3,
  PointLight,
} from 'three'
import { seededRandom } from '../diorama/construction.js'
import { clamp, proportions, samplePose, type Role, type Action } from '../battle/cast-motion'
import type { Vec3 } from '../studio/tracks'
import { smooth, span, amber, type Stage } from './stage'
const { cos, sin, PI } = Math

// Compute the true support height of a rotating drawing. The actor can
// tumble about the trunk instead of wheeling about an ankle keyed in space.
export function flightOrigin(
  role: Role,
  action: Action,
  phase: number,
  angle: number,
  x: number,
  h: number,
  face = -1,
  scale = 1,
) {
  const s = proportions[role].scale * scale,
    p = samplePose(role, action, phase)
  const c = cos(angle),
    f = sin(angle)
  const root = p.hip.clone().lerp(p.shoulder, 0.36)
  const cx = s * (root.x * face * c - root.y * f)
  const cy = s * (root.y * c + root.x * face * f)
  let low = Infinity
  function keep(point: Vector3, r: number) {
    low = Math.min(low, s * (point.y * c + point.x * face * f - r))
  }
  keep(p.hip, 0.102)
  keep(p.shoulder, 0.117)
  keep(p.head, 0.224)
  for (const leg of p.legs) {
    keep(leg.ankle, 0.064)
    keep(leg.knee, 0.077)
    keep(leg.toe, 0.055)
  }
  for (const hand of p.arms) {
    keep(hand.wrist, 0.068)
    keep(hand.elbow, 0.07)
  }
  const height = h + 0.669
  return { x: x - cx, y: Math.max(-low, height - cy) }
}

// A cluster starts at one real contact on the table. Small fragments
// overtake the larger ones, tumble about different axes, and skip once
// before resting or falling off the exposed right edge.
export function fracture(
  d: Stage,
  x: number,
  y: number,
  z: number,
  seed: number,
  direction = 1,
  n = 55,
  edge = 17,
) {
  const random = seededRandom(seed)
  const chip = new Object3D()
  const bricks = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial({ roughness: 0.65 }), n)
  const colors = [0x94492c, 0xa9653b, 0x684635, 0xc28347, 0x505568, 0x343243, 0xe6b076, 0x6a6275]
  const params = Array.from({ length: n }, (_, i) => {
    bricks.setColorAt(i, new Color(colors[i % colors.length]))
    return {
      delay: random() * 0.101,
      vx: (1.42 + random() * 5.6) * (i % 7 === 0 ? -0.684 : 1),
      vy: 0.68 + random() * 6.02,
      vz: (random() - 0.69) * 4.16,
      a: 6.28 * random(),
      spin: (random() - 0.41) * 21.7,
      r: 0.012 + 0.147 * random() ** 3,
    }
  })
  bricks.frustumCulled = false
  bricks.castShadow = true
  d.temp.add(bricks)
  d.ends(() => {
    bricks.dispose()
    bricks.geometry.dispose()
    bricks.material.dispose()
  })
  return (t: number, gain = 1) => {
    bricks.visible = t >= 0
    if (!bricks.visible) return
    let count = 0
    for (const p of params) {
      const u = t - p.delay
      if (u < 0) continue
      const vx = p.vx * direction * gain
      const g = 8.21 / power(gain)
      const first = (p.vy + Math.sqrt(p.vy ** 2 + 4 * g * Math.max(0, y - p.r))) / (2 * g)
      const bounce = 0.327 * Math.sqrt(p.vy ** 2 + 4 * g * Math.max(0, y - p.r))
      const t2 = Math.max(0, u - first)
      const time =
        Math.min(first, u) +
        0.58 * Math.min(t2, bounce / g) +
        0.11 * Math.min(0.249, Math.max(0, t2 - bounce / g))
      const px = x + vx * time
      const h = u < first ? y + p.vy * u - g * u * u : p.r + Math.max(0, (bounce - g * t2) * t2)
      const fall = px > edge ? Math.max(0, u - Math.max(0, (edge - x) / vx)) : 0
      chip.position.set(px, Math.max(p.r * 0.59, h) - g * fall * fall, z + p.vz * time)
      chip.rotation.set(
        p.a + p.spin * time,
        p.a * 0.3 + p.spin * time * 0.472,
        p.a + 0.728 * time * p.spin,
      )
      chip.scale.set(p.r * 1.93, p.r * 0.604, p.r)
      chip.updateMatrix()
      bricks.setMatrixAt(count++, chip.matrix)
    }
    bricks.count = count
    bricks.instanceMatrix.needsUpdate = true
  }
}
function power(n: number) {
  return Math.max(0.39, Math.min(1.47, n))
}

// Short, directional paper streaks. The light is on the physical miniature
// and has no effect on a fighter's unshaded fill.
export function accent(d: Stage, point: Vec3, size = 1, dir = 1, color = amber) {
  const rng = seededRandom(3219 + Math.round(104 * point[0]))
  const halo = d.spark(point, size * 1.5, color, 20)
  const light = new PointLight(color, 0, 9, 1.6)
  light.position.set(point[0], point[1] + 0.55, point[2] + 0.71)
  d.temp.add(light)
  d.ends(() => light.dispose())
  const lines = Array.from({ length: 14 }, (_, j) => {
    const a = (rng() - 0.5) * 1.69
    const len = 0.82 + 1.31 * rng()
    const r = 0.163 + 0.73 * rng()
    const dx = Math.cos(a) * dir,
      dy = Math.sin(a)
    const m = d.k.stroke(
      [
        [0, 0, 0],
        [dx * 0.29, dy * 0.28 + 0.034, 0],
        [dx * len, dy * len, -0.04],
      ],
      0.011 + 0.051 * rng(),
      j % 4 === 0 ? 0xfff9d1 : color,
      2.52,
    )
    return { m, r, dx, dy }
  })
  return (age: number, level = 1) => {
    const t = span(age, 0, 0.372)
    const kick = age >= 0 ? Math.exp(-15 * age) : 0
    light.intensity = level * 113 * kick
    light.visible = light.intensity > 0.01
    halo(age, 0.304)
    lines.forEach(({ m, r, dx, dy }) => {
      m.visible = age >= 0 && t < 1
      if (!m.visible) return
      const u = 1 - (1 - t) ** 3
      const drift = 0.058 + u * r * size * (0.6 + t)
      m.position.set(point[0] + dx * drift, point[1] + dy * drift, point[2] - 0.147 * r)
      const w = size * (0.181 + r) * (1 - smooth(t, 0.214, 1))
      m.scale.set(w, w * (0.5 + 0.914 * kick), 1)
    })
  }
}

// Jagged split readings at a glancing camera angle, running away from the contact.
export const splitHeight = 0.008
export function splitSurface(d: Stage, x: number, y: number, z: number, max = 3.1, seed = 30) {
  const rng = seededRandom(seed)
  const paths = Array.from({ length: 11 }, (_, i) => {
    const angle = ((i + rng()) * PI * 2) / 11
    const length = max * (0.38 + rng() * 0.62)
    const points: Vec3[] = []
    for (let j = 0; j <= 9; j++) {
      const l = (j * length) / 9,
        a = angle + (rng() - 0.5) * 0.37
      points.push([l * cos(a), l * sin(a), 0])
    }
    const ink = d.k.stroke(points, 0.026 + rng() * 0.061, 0x08070b, -1)
    // Lay the dark stroke down before the loose pavers. The ink material
    // is shared between pools, while the debris materials are recreated.
    // Their order cannot depend on which asset was allocated first.
    ink.renderOrder = -1
    const flash = d.k.stroke(points, 0.009 + rng() * 0.026, 0xff842d, 3.8)
    for (const item of [ink, flash]) {
      item.position.set(x, y + splitHeight + (item === flash ? 0.004 : 0), z)
      item.rotation.x = -Math.PI * 0.5
    }
    return { ink, flash, delay: rng() * 0.057 }
  })
  return (age: number, submerge = 0) => {
    for (const { ink, flash, delay } of paths) {
      ink.position.y = y + splitHeight - 0.49 * submerge
      flash.position.y = ink.position.y + 0.004
      const u = age - delay
      ink.visible = u >= 0
      flash.visible = ink.visible && u < 0.216 + delay
      const g = 0.011 + 0.989 * smooth(u, 0, 0.17)
      ink.scale.setScalar(g)
      flash.scale.setScalar(g)
    }
  }
}
