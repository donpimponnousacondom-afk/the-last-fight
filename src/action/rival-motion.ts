import { ease, samplePose } from '../battle/cast-motion'
import type { Key, Pulse } from '../silk/patterns'
import type { Vec3 } from '../studio/tracks'
import { echoLead } from './last-echo'
import { crossPose } from './crossing'
import { turnStart, turnEnd } from './orbit'
import { crownRise } from './rival-ink'
import { bridge, lens, spline } from './motion'
import {
  contacts,
  crossingHit,
  heelsAt,
  horizon,
  pencil,
  release,
  touchdown,
  type Rival,
} from './rival-duel'
import { peak, platform, road, span, tween } from './stage'

export const crownHit = release + 1.211
// A broken circlet catches the first exchange. Keep the full eruption
// and its light on the original release, after the last of the six beats.
const circlet = (s: number) => ease(81.738, 82.155, s)
export const crownAt = (s: number) =>
  0.457 * circlet(s) + 0.076 * ease(82.287, 85.076, s) + 0.467 * crownRise(s)
// The head socket is at the centre of the printed circle. Bud at its
// upper edge and seat the band on the brow as it opens to its full span.
export const crownLift = (s: number) => 0.245 * (1 - circlet(s) ** 2)
const { PI, sin, cos, exp } = Math
const clock = (s: number) => s - 76
export const descent = (s: number) => span(s, 79.636, touchdown) ** 2
const lane = 13.119

// The first movement of the launch is almost entirely downstage. Both
// figures clear the station lights and the cutaway lip before accelerating
// up past the model. The same rail carries the focus plane throughout.
const lift = spline([
  [85.478, platform, horizon],
  [85.563, -6.487, 11.632],
  [85.744, -5.736, 14.548],
  [85.96, -3.464, 15.135],
  [86.377, 2.957, 16.844],
  [crownHit, 4.657, 17.963],
  [87.13, 7.045, 22.341],
  [88, 7.803, 27.115],
])
// Same clock, but with staggered takeoff and a slight delay at the crest.
const part = spline([
  [85.478, -0.909, 0.6295, 0],
  [85.721, -0.991, 0.829, 0.156],
  [86.226, -1.682, 1.203, 0.317],
  [crownHit, -1.815, 1.349, 0.414],
  [87.124, -2.496, 2.102, 0.125],
  [88, -2.36, 2.38, 0.127],
])
function altitude(s: number) {
  const [height, depth] = lift(s)
  return [height + (road - platform) * (1 - descent(s)), depth]
}
const air: Record<Rival, Pulse[]> = { hero: [], red: [] }
for (const role of ['hero', 'red'] as const) {
  const sign = role === 'hero' ? 1 : -1
  for (const event of contacts) {
    const [x, y, z] = event.point
    const ground = event.at < 82 ? road : platform
    air[role].push({
      centre: [sign * x + (role === 'hero' ? 3.156 : 0), y - ground, z - lane],
      start: clock(event.at),
      strength: sign > 0 === event.left ? 0.247 : 0.478,
    })
  }
  air[role].push({
    centre: [role === 'hero' ? 4.12 : -1, 10.64, 4.12],
    start: clock(crownHit),
    strength: 0.917,
  })
}

// The first two segments use precisely the history of the previous shot.
// Even one different gust before the cut can move a torn hem by many pixels.
const echoGusts = echoLead(6).key.gusts?.map((gust) => ({
  ...gust,
  start: gust.start + turnEnd - turnStart,
}))
const continuation = air.hero.map((gust) => ({ ...gust, start: gust.start + 76 - turnStart }))
export function rivalLead(t: number): Key {
  if (t <= turnEnd - turnStart) return crossPose(t)
  if (t <= 76 - turnStart) return { ...echoLead(t - (turnEnd - turnStart)).key, gusts: echoGusts }
  return { ...rivalPose(turnStart + t, 'hero').key, gusts: continuation }
}

export type RivalPose = {
  position: Vec3
  face: number
  turn: number
  roll: number
  scale: number
  key: Key
  wear: number
  flash: number
}
export function rivalPose(s: number, role: Rival): RivalPose {
  const hero = role === 'hero',
    face = hero ? 1 : -1
  if (hero && s <= 76) {
    const { x, z, turn, key } = echoLead(6 + s - 76)
    return { position: [x, road, z], face, turn, roll: 0, scale: 1, key, wear: 0.09, flash: 0 }
  }
  const t = clock(s),
    feet = heelsAt(s, role)
  const turn = hero ? -PI * (1 - ease(76.26, 77.229, s)) : 0
  const emergence = hero ? 1 : ease(76.373, 77.164, s)
  const [height, depth] = altitude(s)
  const surge = sin(PI * ease(78.821, 79.21, s))
  const edge = ease(79.343, 79.701, s)
  const [hx, rx, delay] = part(s)
  const travelling = s >= 85.478
  const spread = ease(85.529, 87.143, s)
  const floor = height - (1 - emergence) * 1.534
  const hang = ease(79.59, 80.062, s) * (1 - ease(80.382, 80.94, s))
  const rise = 0.172 * surge * (hero ? 1 : 0) + 0.125 * sin(PI * edge) + (hero ? -0.163 : 0.278) * hang
  const position: Vec3 = [
    travelling ? (hero ? hx : rx) : (feet[0].x + feet[1].x) * 0.5,
    floor + rise - face * delay,
    travelling ? depth + face * 0.075 * spread : (feet[0].z + feet[1].z) * 0.5,
  ]
  const scale = 1 + (hero ? 0.248 : 0.252) * ease(85.642, 87.834, s)
  const flight = sin(PI * ease(79.587, 81.224, s))
  const roll = (hero ? 0.213 : -0.216) * ease(86.143, 87.916, s) + (hero ? 0.175 : 0.104) * flight
  // Articulate the body in its own travelling frame. After takeoff there
  // is no ground contact to constrain the horizontal heel coordinates.
  if (travelling)
    for (const [i, heel] of feet.entries()) {
      heel.x += position[0] - (hero ? -0.909 : 0.6295)
      heel.z += position[2] - horizon
      const float = ease(85.493, 85.923, s) * (1 - ease(86.611, 87.569, s))
      heel.y += float * (hero ? (i ? 0.084 : 0.435) : i ? 0.174 : 0.062)
      heel.x += face * float * (hero ? (i ? -0.135 : 0.114) : i ? 0.193 : -0.216)
    }
  const { p, flash } = pencil(s, role, position, turn, feet)
  const phase = hero ? 0.469 : 0.578
  const launch = ease(86.167, 87.864, s)
  const drawing =
    hero && s < 76.33
      ? bridge(samplePose(role, 'land', 1), p, ease(76.025, 76.329, s))
      : launch > 0
        ? bridge(p, samplePose(role, 'leap', phase), launch)
        : p
  const heat = ease(76.458, 78.583, s) * 0.271 + ease(81.591, 85.118, s) * 0.423 + 0.306 * crownRise(s)
  const grounded = s < 79.4 || (s >= touchdown && s < 85.485)
  const key: Key = {
    action: s < 77.62 && !hero ? 'rise' : s < 76.33 ? 'land' : grounded ? 'brace' : 'leap',
    phase: hero && s < 76.33 ? 1 : !hero && s < 77.62 ? emergence : grounded ? 0.453 : phase,
    drawing,
    seed: hero ? 1.074 : 1.021,
    clock: (hero ? 15.552 : 0) + t,
    power: hero ? 0 : heat,
    // Use the unmirrored root for the cloth, and a moving floor through
    // the tunnel. Keep the same solver origin as the preceding Blue exit.
    root: [
      (hero ? 3.156 : 0) + face * position[0],
      rise + flight * 0.489 + ((height - platform) * ease(85.465, 85.531, s)) / scale,
      position[2] - lane,
    ],
    roll: face * roll,
    wind: (hero ? 0.76 : 0.613) + 0.312 * ease(76.307, 78.13, s) + 0.232 * flight,
    lift:
      0.31 * peak(s, 76.91, 0.261) +
      0.79 * flight -
      0.48 * peak(s, 81.387, 0.128) -
      0.517 * peak(s, 86.113, 0.324),
    gusts: air[role],
  }
  const wear = (hero ? 0.09 : 0) + 0.129 * ease(crossingHit, 81.46, s) + 0.421 * ease(82.31, 85.498, s)
  return { position, turn, face, scale, roll, key, wear, flash }
}

// Camera Y is authored above the moving floor. From takeoff its depth
// travels with the casting plane too, keeping the same gesture readable
// below, through and above the cutaway. No cue resets the lens.
const rail = lens([
  [76, -2.7, 0.94 - road, 18.55, -1.578, 1.016 - road, lane, 29.5, 2, 51],
  [76.722, -0.546, 0.312, 20.79, 0.537, 0.819, lane, 31.87, -0.793, 56],
  [77.205, 0.371, 0.211, 20.382, 0.629, 0.836, lane, 32.51, -1.268, 64],
  [77.888, 2.369, 0.494, 21.244, 0.725, 1.084, lane, 33.442, -1.778, 39],
  [78.55, 3.051, 1.411, 20.627, 0.837, 1.036, lane, 32.917, -0.957, 36],
  [79.226, 2.037, 2.038, 19.914, 1.284, 0.952, lane, 31.017, 1.625, 48],
  [79.412, 2.119, 2.69, 20.996, 1.253, 0.977, 13.332, 32.16, 2.914, 31],
  [79.9, 3.751, 2.541, 24.512, 1.02, 1.157, 14.59, 35.86, 5.183, 26],
  [80.522, 2.87, 0.397, 24.713, 0.572, 1.146, 14.567, 36.728, 8.822, 28],
  [80.944, 1.569, 0.441, 23.911, 0.359, 1.167, 13.114, 34.133, 3.41, 31],
  [81.266, 0.893, 1.112, 21.87, 0.332, 0.954, 10.591, 30.311, 1.16, 28],
  [81.623, 0.347, 1.02, 19.585, 0.303, 0.94, horizon, 29.774, 0.517, 42],
  [82.132, 0.21, 0.977, 17.991, 0.211, 1.028, horizon, 28.422, 0, 45],
  [82.437, 0.207, 1.012, 18.004, 0.207, 1.047, horizon, 28.327, 0, 49],
  [82.932, 0.329, 1.042, 18.164, 0.329, 0.973, horizon, 28.68, 0, 44],
  [83.577, 0.207, 1.067, 18.305, 0.207, 1.082, horizon, 28.23, 0, 39],
  [84.101, 0.081, 0.926, 17.824, 0.081, 0.893, horizon, 27.544, 0, 43],
  [84.576, 0.151, 0.977, 18.141, 0.151, 0.999, horizon, 28.457, 0, 45],
  [85.091, -0.093, 1.019, 17.967, -0.093, 0.924, horizon, 27.821, 0, 49],
  [85.296, -0.081, 0.984, 18.111, -0.081, 0.981, horizon, 28.491, -0.468, 51],
  [85.483, 0.381, 0.839, 18.593, 0.131, 1.097, horizon, 30.249, -1.471, 42],
  [85.776, 1.331, 0.991, 20.733, 0.207, 1.347, horizon, 34.119, -3.482, 41],
  [86.226, 1.684, 1.166, 22.386, 0.068, 1.557, horizon, 35.891, -4.931, 39],
  [crownHit, 0.976, 1.595, 22.957, 0.071, 1.648, horizon, 36.121, -2.297, 28],
  [87.19, -1.318, 2.712, 25.456, -0.222, 1.685, horizon, 39.646, 0.672, 26],
  [87.722, -1.621, 2.836, 23.169, -0.052, 2.253, horizon, 40.641, -2.617, 38],
  [
    88,
    0,
    10.731 - 7.803,
    39.171 - 27.115 + horizon,
    0,
    10.12 - 7.803,
    27.231 - 27.115 + horizon,
    41,
    -3.423,
    42,
  ],
])
const shocks = [
  [crossingHit, 0.64, 1],
  [touchdown, 0.71, -1],
  ...contacts.slice(1).map(({ at, left }, i) => [at, 0.232 + 0.029 * i, left ? 1 : -1]),
  [crownHit, 0.775, 1],
]
export function rivalCamera(s: number) {
  const shot = rail(s)
  const [height, z] = altitude(s)
  const follow = height + 0.213 * peak(s, touchdown, 0.112)
  shot.position[1] += follow
  shot.target[1] += follow
  shot.position[2] += z - horizon
  shot.target[2] += z - horizon
  for (const [at, strength, sign] of shocks) {
    const dt = s - at
    if (dt < 0 || dt > 0.45) continue
    const q = strength * exp(-9.1 * dt) * ease(0, 0.026, dt) * (1 - ease(0.296, 0.45, dt))
    shot.target[0] += 0.116 * sign * q * cos(47 * dt)
    shot.target[1] += 0.092 * q * sin(53 * dt)
    shot.roll += sign * q * 1.429 * cos(43 * dt)
    shot.position[2] -= 0.268 * q
  }
  return shot
}
