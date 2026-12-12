import { Vector3 } from 'three'
import { proportions } from '../battle/cast-motion'
import { relay, type Performer } from '../battle/company'
import type { Key } from '../silk/patterns'
import { exitRoute, platformContacts } from './ascent'
import { inkTrail } from './ink-trail'
import { drawing, gate, spline } from './motion'
import { platform, smooth, span, type Stage } from './stage'

const { PI, sin, cos } = Math
type Axis = [angle: number, bend: number, follow: number, scale: number]
type Owner = { x: number; z: number; face: number; key: Key }
type Sentry = (t: number, side: number) => Owner
const right = spline([
  [23.281, 0.522, -0.185, -0.319, 1],
  [23.475, 0.806, -0.146, -0.154, 1],
  [23.557, 0.472, 0.104, 0.267, 1],
  [23.68, -1.289, 0.055, 0.062, 1],
  [23.797, -2.569, 0.182, -0.357, 1],
  [23.941, -2.693, -0.19, -0.479, 1],
  [24.078, -2.439, -0.047, -0.421, 1],
  [24.224, -2.739, -0.096, -0.583, 1],
  [24.321, -1.04, 0.136, 0.476, 1],
  [24.43, 0.255, -0.328, -0.437, 1],
  [24.717, 0.562, -0.327, -0.568, 1],
  [24.811, 0.938, -0.047, -0.116, 1],
  [24.846, 0.839, 0.013, 0.012, 1],
  [24.942, -0.783, -0.074, -0.162, 1],
  [25.02, -0.358, 0.237, 0.477, 1],
  [25.149, -0.337, 0.092, 0.271, 0.965],
  [25.426, 0.243, -0.156, -0.371, 0.894],
  [25.718, 0.361, -0.211, -0.547, 0.863],
])
const left = spline([
  [24.419, -3.837, 0.161, 0.269, 1],
  [24.544, -3.695, 0.362, 0.577, 1],
  [24.673, -3.307, 0.532, 0.68, 1],
  [24.858, -2.945, -0.136, -0.221, 1],
  [25.029, -3.149, 0.293, 0.375, 1],
  [25.298, -3.21, 0.227, 0.294, 0.927],
  [25.663, -3.054, 0.338, 0.562, 0.81],
])
// Roll the wrist under the landing globe as the camera crests the
// stairs. Pitch and yaw have separate turning points on the way out.
const crest = spline([
  [29.275, 0.725, 0],
  [29.361, 0.686, -0.05],
  [29.439, 0.207, -0.694],
  [29.488, -0.747, -0.906],
  [29.531, -1.314, -0.871],
  [29.557, -1.108, -0.421],
  [29.578, -0.724, -0.083],
  [29.598, -0.638, -0.046],
  [29.713, -0.492, 0],
  [29.778, -0.239, 0],
])
const first = platformContacts[1],
  second = platformContacts[2]
const farCrest = (t: number) => gate(t, 29.534, 29.664, 29.765, 29.898)
export const stationPasses = [
  [first, 23.281],
  [second, 24.419],
] as const

// The two wrists travel on different paths. They do not have a shared
// oscillator. Recover the exact street timing before the corner.
export function holding(t: number, near: boolean): Axis {
  const beat = (t - 27.35) * 5 * PI
  const h = (t - 24.613) * 13.931
  const a = (near ? right(t) : left(t)) as Axis
  const u = smooth(t, 25.41, 25.766)
  const stairs = gate(t, 27.037, 27.422, 29.178, 29.678)
  const corner = gate(t, 29.384, 29.541, 29.773, 29.967)
  const bank = gate(t, 29.272, 29.364, 29.733, 29.824)
  const clearTread = 0.172 * gate(t, 27.176, 27.369, 27.997, 28.391)
  const tilt = 0.365 + 0.152 * cos(beat) + 0.282 * stairs - 0.742 * corner + clearTread
  const go: Axis = near
    ? [
        tilt + (crest(t)[0] - tilt) * bank,
        -0.211 - 0.481 * sin(beat) + 0.582 * corner,
        -0.547 -
          0.366 * sin(beat - 0.914) +
          1.064 * corner -
          0.195 * gate(t, 29.416, 29.51, 29.582, 29.703),
        0.863,
      ]
    : [
        -3.054 +
          0.211 * sin(h) -
          0.294 * stairs -
          0.622 * gate(t, 25.678, 25.863, 26.496, 26.875) -
          0.306 * farCrest(t),
        0.338 + 0.292 * sin(h) - 0.258 * stairs,
        0.562 + 0.402 * sin((t - 24.627) * 13.931) - 0.366 * stairs,
        0.81,
      ]
  return a.map((v, i) => v + (go[i] - v) * u) as Axis
}

function whiteMark(t: number, near: boolean): Axis {
  if (near) {
    const approach = smooth(t, 22.128, 22.476)
    const release = smooth(t, 22.456, first)
    return [
      0.298 + 0.336 * approach - 0.176 * release + 0.089 * sin((t - first) * 8),
      -0.242 + 0.297 * approach,
      -0.528 + 0.417 * release,
      1,
    ]
  }
  const cross = gate(t, 19.946, 20.269, 20.578, 20.795)
  const lift = smooth(t, 23.36, second)
  return [
    -3.104 + 1.629 * cross - 0.378 * lift + 0.094 * sin((t - second) * 9) * (1 - cross),
    0.145 + 0.307 * cross - 0.326 * lift,
    0.276 + 0.297 * cross - 0.565 * lift,
    1 - 0.254 * gate(t, 19.933, 20.197, 20.682, 20.945),
  ]
}

const bankAt = (t: number) =>
  -1.467 * gate(t, 23.45, 23.612, 23.737, 23.901) -
  1.294 * gate(t, 24.173, 24.293, 24.392, 24.517) -
  1.327 * gate(t, 24.756, 24.874, 24.916, 25.076) +
  crest(t)[1]

// Trace the actual outer edge of the moving shoe and the two returning
// hands. Sample the live animation clock, including each impact hold, so
// a pressure stroke cannot lead the pose through a frame-by-frame seek.
export function railStrokes(d: Stage) {
  const sole = inkTrail(d, 0xd4fff5, 0.079)
  const rights = inkTrail(d, 0x83ffeb, 0.091)
  const lefts = inkTrail(d, 0xdefffc, 0.086)
  const hand = (s: number, near: boolean): [Vector3, Vector3] => {
    const r = exitRoute(s)
    const w = drawing(r.key)
      .arms[near ? 1 : 0].wrist.clone()
      .add(new Vector3(r.x, r.y, r.z))
    const [angle, , , size] = holding(r.t, near)
    const tilt = near ? bankAt(r.t) : 0
    const hinge = new Vector3(cos(angle) * cos(tilt), sin(angle) * cos(tilt), -sin(tilt))
    return [w.clone().addScaledVector(hinge, 0.13 * size), w.addScaledVector(hinge, 0.426 * size)]
  }
  return (s: number) => {
    sole(
      s - 23.949,
      0.117,
      (u) => {
        const route = exitRoute(23.949 + 0.117 * u)
        const l = drawing(route.key).legs[0]
        const root = new Vector3(route.x, route.y, route.z)
        return [l.ankle.clone().lerp(l.knee, 0.247).add(root), l.toe.clone().add(root)]
      },
      0.887,
    )
    rights(s - 24.724, 0.191, (u) => hand(24.724 + 0.191 * u, true), 0.76)
    lefts(s - 24.872, 0.148, (u) => hand(24.872 + 0.148 * u, false), 0.791)
  }
}

// Freeze the release and reception in world space. A live interpolation
// between two moving hands used to drag the free item down with the scout.
// Here the painted centre travels on a single arc, so its spin cannot
// reverse as the receiver turns. Seek direction never enters the solve.
export function railPass(d: Stage, hero: Performer, owner: Performer, sentry: Sentry, near: boolean) {
  const hand = near ? 'right' : 'left'
  const index = near ? 1 : 0
  const [at, catchAt] = stationPasses[near ? 0 : 1]
  const pass = relay(near ? 'double-take' : 'third-rail', owner, hero, d.b.leads)
  const item = pass.item
  const who = sentry(at, near ? -1 : 1)
  const actor = exitRoute(catchAt)
  const world = (key: Key, x: number, z: number, sign: number, scale: number, white: boolean) => {
    const w = drawing(key, white ? 'white' : 'hero').arms[index].wrist
    return new Vector3(x + w.x * sign * scale, platform + w.y * scale, z + w.z * scale)
  }
  const release = world(who.key, who.x, who.z, who.face, proportions.white.scale, true)
  const take = world(actor.key, actor.x, actor.z, 1, 1, false)
  const a = whiteMark(at, near),
    b = holding(catchAt, near)
  const from = near ? a[0] : -PI - a[0]
  const to = 2 * PI + b[0]
  const offset = 0.526
  const arm = (rad: number) => new Vector3(offset * cos(rad), offset * sin(rad), 0)
  const source = release.clone().add(arm(from)),
    dest = take.clone().add(arm(to))
  const trail = inkTrail(d, 0x93f5ed, 0.074)
  const frame = (u: number) => {
    const sweep = u * u * (3 - 2 * u)
    const spin = from + (to - from) * (0.68 * u + 0.32 * sweep)
    const arc = 4 * u * (1 - u)
    const centre = source.clone().lerp(dest, u)
    centre.y += arc * (near ? 0.572 : 1.021)
    if (!near) centre.x -= 0.609 * arc * u * u * u
    else centre.x -= 0.501 * arc * u * u
    centre.z += arc * (near ? 0.136 : 0.293)
    const h = arm(spin)
    return { hub: centre.clone().sub(h), edge: centre.add(h), spin }
  }
  d.ends(pass.dispose)
  const spark = d.spark(take.toArray(), 0.347, 0x8cfff3, 7)
  return (t: number) => {
    const u = span(t, at, catchAt)
    pass.sample(u, t)
    if (u === 0) owner.present(hand, ...whiteMark(t, near))
    else if (u === 1) {
      hero.present(hand, ...holding(t, near))
      // Stagger the wrist rolls as the camera overtakes the runner so
      // the two flat silhouettes never turn edge-on together.
      const roll = near
        ? -1.226 * gate(t, 27.979, 28.678, 29.424, 29.511) +
          1.15 * gate(t, 29.511, 29.591, 29.818, 29.972)
        : 1.174 * gate(t, 27.959, 28.669, 29.467, 29.553) -
          1.16 * gate(t, 29.553, 29.652, 29.833, 29.982)
      item.body.rotation.set(roll, near ? bankAt(t) : -0.417 * farCrest(t), 0, 'YXZ')
    } else {
      const { hub, spin } = frame(u)
      item.body.position.copy(hub)
      const twist = near ? 0 : PI * (1 - smooth(u, 0.094, 0.344))
      item.body.rotation.set(twist, 0, spin, 'ZXY')
      item.body.scale.setScalar(1)
      const lag = sin(PI * u)
      item.setMotion(a[1] + u * (b[1] - a[1]) - 0.454 * lag, a[2] + u * (b[2] - a[2]) - 0.721 * lag)
      item.animate(t, 0.909 * lag)
    }
    trail(
      t - at,
      catchAt - at,
      (u) => {
        const { hub, edge } = frame(u)
        return [hub.lerp(edge, 0.838), edge]
      },
      0.551,
    )
    spark(t - catchAt, 0.151)
  }
}
