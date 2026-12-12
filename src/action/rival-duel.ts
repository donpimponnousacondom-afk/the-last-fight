import { Vector3 } from 'three'
import { clamp, ease, proportions, samplePose } from '../battle/cast-motion'
import type { Vec3 } from '../studio/tracks'
import { platform, road } from './stage'
import { joint, spline, type Row } from './motion'
import { aroundShoulder, followMark, inkArm } from './rival-cel'

export type Rival = 'hero' | 'red'
const { cos, sin, PI, sqrt, min, max } = Math
const mix = (a: number, b: number, q: number) => a + (b - a) * q
const windowed = (t: number, a: number, b: number, c: number, d: number) =>
  ease(a, b, t) * (1 - ease(c, d, t))

const timing = [0, 0.651, 1.235, 1.815, 2.369, 2.873, 3.334]
export const duelHits = timing.slice(0, -1).map((v, i) => 82 + (v + (timing[i + 1] - v) * 0.441))
export function beatTime(t: number, i: number) {
  const u = clamp((t - timing[i]) / (timing[i + 1] - timing[i]))
  const w = 0.074 + (i % 3) * 0.008
  return u < 0.441 ? u : u < 0.441 + w ? 0.441 : u - w * (1 - ease(0.441 + w, 0.799, u))
}
export const crossingHit = 76 + 8 / 3 + 0.594
export const touchdown = 81.243
export const release = 85 + 1 / 3
export const horizon = 10.486
// A mark is two pairs of world-space heels, forward and trailing. The
// previous pair stays put until a foot has actually left the platform.
type Heels = [number, number, number, number]
const street: Heels = [0.852, 0.044, 1.63, 2.52]
const landed: Heels = [-0.91, -1.69, 1.65, 2.43]
const marks: Heels[] = [
  [-0.1, -0.89, 0.826, 1.444],
  [0.349, -0.13, 1.251, 2.113],
  [-0.149, -0.982, 0.901, 1.277],
  [-0.77, -1.354, 0.651, 1.103],
  [-0.247, -0.839, 0.832, 1.701],
  [-0.552, -1.266, 0.224, 1.035],
]
type Step = [begin: number, end: number, to: number, height: number, z?: number]
const heroSteps: Step[][] = [
  [
    [76.33, 76.74, -1.093, 0.138, 13.404],
    [77.087, 77.377, -1.139, 0.091, 12.962],
    [78.502, 78.821, -0.478, 0.184],
  ],
  [
    [76.747, 77.082, -1.894, 0.124, 13.276],
    [78.174, 78.498, -1.329, 0.134],
  ],
]
const redSteps: Step[][] = [
  [[78.647, 79.029, street[2], 0.163]],
  [
    [78.386, 78.641, 2.96, 0.084],
    [79.034, 79.199, street[3], 0.105],
  ],
]
const run: Step[][] = [
  [[81.644, 81.89, -0.1, 0.194]],
  [
    [81.447, 81.636, -1.161, 0.118],
    [81.911, 82.114, -0.89, 0.142],
  ],
  [[81.734, 81.966, marks[0][2], 0.192]],
  [
    [81.514, 81.724, 1.878, 0.127],
    [81.989, 82.16, marks[0][3], 0.11],
  ],
]
// A travelling shuffle after each recoil. The foot on the outside of
// the move opens first, the other only follows once it has support.
for (let i = 1; i < marks.length; i++) {
  const start = duelHits[i - 1] + (i === 3 ? 0.107 : 0.067),
    end = duelHits[i] - 0.033
  const forward = marks[i][0] > marks[i - 1][0]
  for (let j = 0; j < 4; j++) {
    const first = (j === 0 || j === 3) === forward
    const hold = (start + end) * 0.5 + (j < 2 ? -0.023 : 0.021)
    run[j].push([
      first ? start : hold + 0.005,
      first ? hold - 0.005 : end,
      marks[i][j],
      first ? 0.129 : 0.091,
    ])
  }
}

function walk(t: number, x: number, z: number, steps: Step[]) {
  for (const [a, b, target, h, depth = z] of steps) {
    if (t < a) break
    if (t < b) {
      const u = ease(a, b, t)
      return new Vector3(mix(x, target, u), h * sin(PI * u), mix(z, depth, u))
    }
    x = target
    z = depth
  }
  return new Vector3(x, 0, z)
}
export function heelsAt(t: number, role: Rival) {
  const a = role === 'hero',
    k = a ? 0 : 2,
    scale = proportions[role].scale
  const shift = ease(78.821, 79.21, t)
  const crossing = ease(79.343, 79.701, t)
  const fall = ease(79.677, touchdown, t)
  const enter = ease(80.828, touchdown, t)
  return [0, 1].map((i) => {
    const s = i ? 1 : -1,
      z = s * 0.157 * scale
    if (t >= touchdown) return walk(t, landed[k + i], horizon + z, run[k + i])
    const heel = a
      ? walk(t, -1.578 + s * 0.322, 13.119 - z, heroSteps[i])
      : walk(t, 2.881 + s * 0.329 * scale, 13.119 + z, redSteps[i])
    if (a) {
      heel.x = mix(heel.x, street[i], shift)
      heel.y += sin(PI * shift) * (i ? 0.285 : 0.123)
    }
    heel.z = mix(heel.z, 14.61 + z, crossing)
    heel.z = mix(heel.z, horizon + z, enter)
    heel.x = mix(heel.x, landed[k + i], fall)
    if (a) {
      heel.y += sin(PI * fall) * (i ? 0.517 : 0.208)
    } else {
      // Red draws his front knee up and drops the other heel first.
      heel.y += (i ? 0.073 : 0.437) * windowed(t, 79.591, 80.203, 80.899, touchdown)
    }
    return heel
  })
}

// Hip weight, height, spine, then the two hands relative to the shoulders.
// Opposing shapes leave a patch of air between the faces even at full reach.
type Shape = [number, number, number, number, number, number, number]
const ready: Shape = [-0.018, 0.767, 0.209, -0.315, -0.382, 0.385, -0.082]
const gather: Shape = [-0.037, 0.598, 0.537, 0.286, -0.128, -0.418, -0.291]
const rush: Shape = [-0.064, 0.569, 0.743, 0.401, -0.022, -0.411, -0.327]
const tuck: Shape = [0.018, 0.646, 0.307, -0.491, 0.163, 0.41, 0.202]
const fallBack: Shape = [-0.042, 0.701, 0.472, -0.505, 0.201, 0.321, -0.295]
const closeIn: Shape = [0.035, 0.587, 0.688, -0.417, 0.207, 0.461, -0.183]
const floating: Shape = [-0.025, 0.855, 0.019, -0.549, -0.138, 0.512, -0.222]
const sink: Shape = [0.029, 0.405, 0.982, -0.51, -0.283, 0.266, -0.588]
const reach: Shape = [0.021, 0.828, 0.147, -0.501, -0.184, 0.424, 0.318]
const open: Shape = [-0.011, 0.856, 0.06, -0.419, -0.372, 0.325, -0.467]
const spring: Shape = [0.037, 0.719, 0.41, -0.398, -0.406, 0.527, 0.133]
// Six poses with different weight, levels, hands, and timing for the return.
// Screen left takes the first initiative. Red delays the final answer by
// half a step, then keeps the hand closed while the crown begins to open.
type Touch = {
  at: number
  left: boolean
  hand: 0 | 1
  point: Vec3
  foot?: Rival
  hero: [number, number, number]
  red: [number, number, number]
}
function touch(
  at: number,
  left: boolean,
  hand: 0 | 1,
  x: number,
  y: number,
  hero: Touch['hero'],
  red: Touch['red'],
  foot?: Rival,
): Touch {
  return {
    at,
    left,
    hand,
    foot,
    point: [x, (at < 82 ? road : platform) + y, (at < 82 ? 13.119 : horizon) + (hand ? 0.169 : -0.169)],
    hero,
    red,
  }
}
export const contacts: Touch[] = [
  touch(crossingHit, false, 1, 1.091, 1.005, [-0.007, 0.566, 0.527], [0.041, 0.754, 0.419]),
  // First reach straight across. Red gives ground, high over a low guard.
  touch(duelHits[0], true, 1, 0.539, 1.181, [0.129, 0.708, 0.549], [-0.058, 0.742, 0.198]),
  touch(duelHits[1], false, 0, 0.751, 0.958, [-0.098, 0.437, 0.503], [0.072, 0.746, 0.511]),
  // The hero springs up onto one foot, then sweeps low into Red's hand.
  touch(duelHits[2], true, 1, 0.287, 1.55, [0.047, 0.847, 0.402], [0.056, 0.535, 0.265]),
  touch(duelHits[3], true, 0, -0.011, 0.439, [0.035, 0.418, 0.564], [0.082, 0.462, 0.677], 'hero'),
  // Red answers at shoulder height. A double guard traps the last beat.
  touch(duelHits[4], false, 0, 0.065, 1.295, [0.006, 0.657, 0.049], [0.052, 0.782, 0.083], 'red'),
  touch(duelHits[5], false, 0, -0.259, 1.187, [0.018, 0.472, 0.401], [0.095, 0.739, 0.376]),
]

function reshape(a: Shape, b: Shape, u: number) {
  for (let i = 0; i < a.length; i++) a[i] = mix(a[i], b[i], u)
}
// Every beat has four drawings, a gather, a contact held on the mark,
// a recoil and the shape the next beat inherits. Do not return to neutral
// between beats. In particular the raised knee on the third meeting
// folds directly into the low fourth exchange. During each transfer one
// partner is still moving while the other has already changed direction.
type Beat = {
  lead: number
  set: Shape
  hands: [number, number, number, number]
  out: number
  carry: Shape
}
const poses: Record<Rival, Beat[]> = {
  hero: [
    {
      lead: 0.182,
      set: [0.074, 0.706, 0.467, -0.458, -0.277, 0.347, -0.21],
      hands: [-0.438, -0.342, 0.343, 0.066],
      out: 0.207,
      carry: [-0.123, 0.431, 0.323, -0.437, -0.341, 0.294, -0.333],
    },
    {
      lead: 0.184,
      set: [-0.118, 0.567, 0.393, 0.414, 0.057, 0.091, -0.327],
      hands: [-0.564, -0.133, 0.574, 0.088],
      out: 0.169,
      carry: [0.097, 0.572, 0.756, -0.513, -0.345, 0.537, -0.085],
    },
    {
      lead: 0.166,
      set: [0.027, 0.689, 0.409, 0.239, -0.215, 0.405, 0.084],
      hands: [0.349, 0.15, -0.344, -0.417],
      out: 0.181,
      carry: [-0.123, 0.405, 0.775, 0.337, -0.193, -0.413, -0.349],
    },
    {
      lead: 0.181,
      set: [-0.071, 0.509, 0.641, 0.438, 0.064, 0.241, 0.024],
      hands: [-0.497, -0.282, 0.527, 0.266],
      out: 0.182,
      carry: [0.059, 0.717, 0.638, -0.499, -0.284, 0.422, 0.077],
    },
    {
      lead: 0.158,
      set: [-0.095, 0.653, 0.421, 0.393, 0.022, 0.322, 0.127],
      hands: [0.522, 0.213, -0.477, -0.316],
      out: 0.16,
      carry: [0.098, 0.431, 0.718, 0.503, -0.074, -0.507, -0.286],
    },
    {
      lead: 0.142,
      set: [0.046, 0.512, 0.552, 0.312, -0.197, 0.209, -0.247],
      hands: [0.447, 0.127, 0.326, -0.125],
      out: 0.167,
      carry: [-0.136, 0.532, -0.087, 0.389, 0.163, -0.134, -0.426],
    },
    {
      lead: 0.138,
      set: [0.021, 0.651, 0.182, 0.266, -0.19, 0.321, -0.038],
      hands: [0.405, 0.169, 0.383, 0.092],
      out: 0.207,
      carry: [-0.118, 0.537, 0.051, 0.365, 0.071, 0.465, 0.128],
    },
  ],
  red: [
    {
      lead: 0.168,
      set: [-0.067, 0.618, 0.488, 0.328, 0.091, 0.094, -0.338],
      hands: [-0.535, -0.193, 0.479, -0.241],
      out: 0.187,
      carry: [0.083, 0.637, 0.627, -0.435, -0.309, 0.425, -0.201],
    },
    {
      lead: 0.154,
      set: [0.052, 0.708, 0.503, -0.322, -0.314, 0.392, 0.11],
      hands: [-0.516, -0.138, 0.442, -0.105],
      out: 0.199,
      carry: [-0.108, 0.589, -0.131, -0.431, -0.298, 0.408, 0.157],
    },
    {
      lead: 0.163,
      set: [-0.058, 0.621, 0.321, 0.094, -0.329, 0.38, 0.093],
      hands: [0.506, -0.329, -0.537, -0.22],
      out: 0.143,
      carry: [0.032, 0.604, 0.588, 0.413, -0.071, -0.261, -0.421],
    },
    {
      lead: 0.155,
      set: [0.073, 0.667, 0.311, -0.408, -0.272, 0.363, 0.129],
      hands: [-0.487, -0.318, 0.362, 0.28],
      out: 0.193,
      carry: [-0.052, 0.725, 0.045, -0.423, -0.348, 0.376, 0.122],
    },
    {
      lead: 0.132,
      set: [-0.032, 0.608, 0.333, 0.301, -0.137, -0.287, -0.243],
      hands: [0.319, -0.485, -0.54, -0.076],
      out: 0.171,
      carry: [-0.077, 0.611, 0.367, 0.401, -0.347, -0.539, -0.18],
    },
    {
      lead: 0.146,
      set: [-0.082, 0.634, 0.372, 0.356, -0.065, -0.36, -0.273],
      hands: [0.516, 0.277, -0.483, -0.251],
      out: 0.187,
      carry: [0.064, 0.679, 0.401, 0.431, 0.061, -0.325, -0.219],
    },
    {
      lead: 0.137,
      set: [-0.039, 0.633, 0.31, 0.069, -0.332, -0.22, -0.13],
      hands: [0.506, -0.143, -0.488, -0.247],
      out: 0.193,
      carry: [0.032, 0.689, 0.214, 0.433, -0.102, -0.483, -0.226],
    },
  ],
}

const holds = [0.059, 0.052, 0.054, 0.056, 0.055, 0.057, 0.071]
const approach = [0.161, 0.159, 0.143, 0.163, 0.136, 0.143, 0.139]
const slope = [-0.257, 0.236, -0.292, 0.826, -0.133, 0.727, 0.112]

// Measure angles from straight down so the hand passes under the shoulder.
// Open the free arm a few drawings early so the elbow carries one arc
// into the next silhouette. Leave the opposite hand on its contact mark.
export function carryArm(
  offset: Vector3,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  at: number,
  weight = 1,
) {
  const from = aroundShoulder(new Vector3(ax, ay, 0))
  const to = aroundShoulder(new Vector3(bx, by, 0))
  const radius = mix(from.length(), to.length(), at)
  const angle = mix(Math.atan2(from.x, -from.y), Math.atan2(to.x, -to.y), at)
  offset.x = mix(offset.x, sin(angle) * radius, weight)
  offset.y = mix(offset.y, -cos(angle) * radius, weight)
}
function sweep(offset: Vector3, t: number, role: Rival, arm: number) {
  if (role === 'red' && arm === 1 && t >= 85.563 && t <= 85.91)
    return carryArm(offset, gather[5], gather[6], reach[5], reach[6], ease(85.563, 85.91, t))
  if (role === 'hero' && arm === 0 && t >= 85.278 && t <= 85.487) {
    const from = poses.hero[6].carry
    return carryArm(
      offset,
      from[3],
      from[4],
      sink[3],
      sink[4],
      ease(85.278, 85.487, t),
      ease(85.278, 85.326, t),
    )
  }
  const x = 2 * arm
  for (const [j, contact] of contacts.entries()) {
    if (arm === contact.hand) continue
    const age = t - contact.at
    const { lead, set, hands } = poses[role][j]
    // Reserve the swing for a reversal wider than a full arm span.
    if (age <= -lead - 0.091 || age >= 0.033 || Math.abs(set[3 + x] - hands[x]) < 0.67) continue
    const at = ease(-lead - 0.056, 0, age)
    const strength = windowed(age, -lead - 0.091, -lead, 0, 0.033)
    return carryArm(offset, set[3 + x], set[4 + x], hands[x], hands[x + 1], at, strength)
  }
}

function sequence(role: Rival, start: number, end: number) {
  const keys: Row[] = []
  for (let i = start; i < end; i++) {
    const { lead, set, hands, out, carry } = poses[role][i]
    const c = contacts[i]
    const ink: Shape = [...c[role], ...hands]
    const before: Shape = [...ink]
    if (!c.foot && (role === 'hero') === c.left) {
      // The wrist travels on its own Hermite arc. Its low guide should
      // not move towards the same mark while we're interpolating.
      const k = c.hand ? 5 : 3
      before[k] = set[k]
      before[k + 1] = set[k + 1]
    }
    keys.push(
      [c.at - lead, ...set],
      [c.at, ...before],
      [c.at + holds[i], ...ink],
      [c.at + out, ...carry],
    )
  }
  return spline(keys)
}

const streetAct = { hero: sequence('hero', 0, 1), red: sequence('red', 0, 1) }
const underground = { hero: sequence('hero', 1, 7), red: sequence('red', 1, 7) }
function acting(t: number, role: Rival) {
  const hero = role === 'hero'
  const shape: Shape = [...ready]
  if (hero) {
    reshape(shape, open, 1 - ease(76.187, 76.514, t))
    reshape(shape, sink, 0.57 * windowed(t, 76.206, 76.727, 76.79, 77.489))
    reshape(shape, spring, 0.34 * windowed(t, 77.176, 77.682, 77.829, 78.2))
    reshape(shape, rush, windowed(t, 78.009, 78.555, 78.731, 79.136))
  } else {
    reshape(shape, open, 1 - ease(78.025, 78.582, t))
    reshape(shape, sink, 1 - ease(77.093, 77.74, t))
    reshape(shape, rush, 0.637 * windowed(t, 78.114, 78.684, 78.839, 79.151))
  }
  reshape(shape, hero ? tuck : fallBack, windowed(t, 79.464, 80.023, 80.517, 81.152))
  reshape(shape, hero ? reach : closeIn, 0.891 * windowed(t, 80.502, 81.014, 81.096, 81.349))
  reshape(shape, sink, windowed(t, touchdown - 0.111, touchdown + 0.102, touchdown + 0.158, 81.661))
  reshape(shape, spring, windowed(t, 81.482, 81.809, 81.968, 82.164))
  reshape(shape, streetAct[role](t) as Shape, windowed(t, 78.774, 79.073, 79.473, 79.75))
  reshape(shape, underground[role](t) as Shape, ease(81.738, 82.094, t))
  // Keep the low drawing under the take-off. Fading the crouch early
  // brought back the final guard mid-flight and folded the rear elbow
  // into the shoulder for a single drawing.
  reshape(shape, hero ? sink : gather, ease(85.278, 85.487, t))
  reshape(shape, hero ? tuck : reach, ease(85.563, 85.91, t))
  reshape(shape, hero ? tuck : floating, ease(85.946, 86.422, t))
  let flash = 0,
    recoil = 0,
    gaze = 0
  for (const [i, c] of contacts.entries()) {
    const age = t - c.at
    if (age < -0.34 || age > 0.398) continue
    const attack = hero === c.left
    if (!attack) flash = max(flash, 0.39 * windowed(age, 0, 0.009, 0.023, 0.09))
    const after = windowed(age, holds[i], holds[i] + 0.101, 0.188, 0.347)
    recoil += (attack ? 0.29 : -0.447) * after
    if (hero && i === 3) gaze -= 0.14 * windowed(age, -0.127, -0.033, 0.071, 0.156)
    // The defender's head takes the shock one exposure after the chest.
    // The next look precedes the shift in the hips.
    const nod = i === 1 || i === 3 || i === 5 ? -0.187 : 0.141
    gaze += attack
      ? -0.084 * windowed(age, -0.266, -0.163, -0.079, 0)
      : nod * windowed(age, holds[i] + 0.016, holds[i] + 0.103, 0.183, 0.284)
  }
  return { shape, flash, recoil, gaze }
}

export function pencil(t: number, role: Rival, position: Vec3, turn: number, feet: Vector3[]) {
  const p = samplePose(role, 'brace', 0.46)
  const { shape, flash, recoil, gaze } = acting(t, role)
  const hero = role === 'hero'
  const [, height, lean] = shape,
    [x, y, z] = position
  const size = proportions[role].scale,
    sign = hero ? 1 : -1
  const spread = Math.abs(feet[0].x - feet[1].x) / size
  const hipX = shape[0] * (1 - ease(0.997, 1.373, spread))
  p.lean = lean
  p.gaze = 0.278 * lean + (hero ? 0.005 : 0.103) + gaze
  p.hip.set(hipX, height, 0)
  p.wind = 0.304
  p.recoil = recoil
  const side = (i: number) => (i ? 1 : -1)
  const check = hero ? contacts[4] : contacts[5]
  const footAge = t - check.at
  const footIndex = hero ? 4 : 5
  const stop = windowed(footAge, -approach[footIndex], 0, holds[footIndex], 0.222)
  const fold = windowed(footAge, -0.219, -0.109, 0.054, 0.21)
  const lift = hero ? windowed(t - duelHits[2], -0.191, -0.012, 0.035, 0.101) : 0
  for (const [i, leg] of p.legs.entries()) {
    const heel = feet[i],
      dx = heel.x - x,
      dz = heel.z - z
    const s = side(i)
    const ankle = leg.ankle.set(
      (sign * (cos(turn) * dx - sin(turn) * dz)) / size,
      0.064 + heel.y / size,
      (sin(turn) * dx + cos(turn) * dz) / size,
    )
    const angle = -min(0.96, heel.y * 2.88)
    leg.toe.set(
      ankle.x + 0.125 * cos(angle),
      max(0.055, ankle.y - 0.009 + 0.125 * sin(angle)),
      ankle.z + s * 0.019,
    )
    if (i === 0 && (fold || stop || lift)) {
      // Ankle and toe travel together from the planted foot. Fold first,
      // extend to the shared point only after the rear heel is bearing load.
      const bend = lift || fold
      ankle.lerp(new Vector3(0.169, lift ? 0.453 : hero ? 0.296 : 0.542, -0.136), bend)
      leg.toe.lerp(new Vector3(0.258, lift ? 0.353 : hero ? 0.205 : 0.451, -0.155), bend)
      const [cx, cy, cz] = check.point
      const end = new Vector3(
        (sign * (cx - x) - (hero ? 0.048 : 0.065)) / size,
        (cy - y) / size,
        (cz - z) / size,
      )
      for (const v of [leg.toe, ankle]) {
        const point =
          v === leg.toe ? end : end.clone().add(new Vector3(-0.121, hero ? 0.034 : -0.041, 0.019))
        followMark(
          v,
          point,
          footAge,
          approach[footIndex],
          holds[footIndex],
          0.222,
          hero ? 5.8 : 5.57,
          slope[footIndex],
        )
      }
    }
    const r2 = (hipX - ankle.x) ** 2 + (0.046 * s - ankle.z) ** 2
    const limit = ankle.y + sqrt(max(0.001, 0.888 ** 2 - r2))
    const cushion = 0.038 + 0.121 * ease(0.994, 1.374, spread)
    const slack = max(0, cushion - Math.abs(p.hip.y - limit))
    p.hip.y = min(p.hip.y, limit) - (slack * slack) / (4 * cushion)
  }
  for (const [i, leg] of p.legs.entries()) {
    leg.socket.copy(p.hip).z = side(i) * 0.046
    leg.knee = joint(
      leg.socket,
      leg.ankle,
      new Vector3(
        1,
        0.044 + (i === 0 ? 1.38 * (fold + lift) : 0),
        side(i) * (0.288 + 0.342 * (1 - height)),
      ).add(leg.socket),
      0.45,
    )
  }
  p.shoulder.copy(p.hip).add(new Vector3(0.446 * sin(lean), 0.446 * cos(lean), 0))
  p.neck.copy(p.shoulder).add(new Vector3(0.052 * sin(lean), 0.052 * cos(lean), 0))
  p.head.copy(p.neck).add(new Vector3(0.267 * sin(p.gaze) + 0.038, 0.256 * cos(p.gaze), 0))
  p.knot.copy(p.neck).add(new Vector3(-0.121, 0.012, 0.057))
  for (const [i, arm] of p.arms.entries()) {
    const s = side(i)
    const { start } = arm
    start.copy(p.shoulder).add(new Vector3(s * 0.024, s * 0.011, s * 0.086))
    const offset = aroundShoulder(new Vector3(shape[3 + 2 * i], shape[4 + 2 * i], s * 0.111))
    sweep(offset, t, role, i)
    for (const [k, c] of contacts.entries()) {
      if (c.hand !== i || c.foot === role) continue
      const attack = hero === c.left,
        age = t - c.at
      if (age < -0.25 || age > 0.29) continue
      const palm = hero ? 0.048 : 0.065
      const end = new Vector3(
        (sign * (c.point[0] - x) - palm) / size,
        (c.point[1] - y) / size,
        (c.point[2] - z) / size,
      ).sub(start)
      followMark(
        offset,
        end,
        age,
        attack ? approach[k] : 0.142,
        holds[k],
        attack ? 0.198 : 0.134,
        attack ? (hero ? 7.34 : 6.44) : 1.215,
        attack ? slope[k] : 0,
      )
    }
    // On the low meeting turn the defender's elbow to the outside of
    // the forward knee. A straight side projection otherwise fuses the
    // wrist and shin into one red stroke right at the light.
    const open =
      !hero && i === 0
        ? 1.826 * windowed(t - contacts[4].at, -0.16, -0.032, 0.094, 0.223) +
          0.57 * windowed(t - contacts[5].at, -0.17, -0.021, 0.067, 0.191)
        : 0
    // In the descent the moving camera looks straight down the rear
    // upper arm. Roll it out of depth to keep the bend clear of the head.
    const drop = i === 0 ? 1.239 * windowed(t, 79.426, 79.714, 81.099, 81.327) : 0
    inkArm(p, i, offset, open + drop)
  }
  return { p, flash }
}
