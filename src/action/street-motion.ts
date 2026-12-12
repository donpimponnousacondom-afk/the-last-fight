import {
  awning,
  fireEscape,
  windowArrival,
  echoParry,
  echoCounter,
  deckFlex,
  windowBeat,
} from '../battle/landings'
import { runPhase } from '../battle/cast-motion'
import { firstCab, firstKick, footprint, implosion, taxiZ } from '../battle/motor'
import { avenueLead, expressClash } from './avenue-duet'
import { roofClash, rooftopLead, boundHeights } from './rooftop'
import { supportLoad, approachWeight } from './support-load'
import { wallKey } from './wall-climb'
import { windowLead } from './window-duet'
import { curbLead } from './curb-duet'
import type { Key, Pulse, Track } from '../silk/patterns'
import { exitRoute, streetBeat, yellowContacts } from './ascent'
import {
  cabStart,
  reboundArc,
  returnAt,
  runningStep,
  throwAt,
  toeOff,
  touchBus,
  yellowArc,
} from './bounds'
import { crossPose } from './crossing'
import { drawing, gate, hitStop, joint, motion, spline } from './motion'
import { stopZ, turnStart } from './orbit'
import { arc, frac, peak, road, smooth, span } from './stage'
const { PI } = Math

export { roofClash }
export { expressClash }
export { awning, fireEscape, windowArrival, echoParry, echoCounter }
export const gustBeats = [
  ...yellowContacts,
  roofClash,
  firstKick,
  touchBus,
  returnAt,
  implosion,
  expressClash,
  awning,
  fireEscape,
  windowArrival,
  echoParry,
  echoCounter,
] as const
const air: Pulse[] = gustBeats.map((t) => ({
  centre: t === firstKick || t === awning || t === touchBus ? [0.03, -0.21, 0.025] : [0.86, 0.992, 0.07],
  start: t - 15,
  strength: t === implosion ? 1.291 : t === firstKick ? 1.176 : t < 37 ? 0.697 : 0.811,
}))
export const rushBeat = (sec: number) => {
  if (sec < firstCab) return streetBeat(sec)
  if (sec < firstKick) return hitStop(sec, roofClash, 0.055, 0.119)
  if (sec < 44) return hitStop(sec, implosion, 0.067, 0.216)
  if (sec < 51) return hitStop(sec, expressClash, 0.07, 0.19)
  return windowBeat(sec)
}

// The block is 27.2 m deep. The stunt lane never steps over its lip. The
// extra depth goes into the bank over the moving M6 and the facade climb.
const busLane = spline([
  [returnAt, 5.83, 13.191],
  [40.177, 5.83, 13.191],
  [40.533, 5.438, 13.122],
  [41.341, 1.617, 13.107],
  [41.686, 0.697, 13.119],
  [implosion, 0.465, 13.122],
  [42.108, 1.672, 13.162],
  [42.583, 3.825, 13.242],
  [43.055, 4.515, 13.191],
  [43.746, 4.515, 13.191],
  [44.307, 4.274, 13.154],
  [45.017, 4.102, 13.157],
  [45.541, 3.604, 13.198],
  [46.16, 1.634, 13.191],
  [expressClash, 1.151, 13.185],
  [46.584, 1.122, 13.154],
  [46.854, 1.052, 13.156],
])
const facade = spline(
  [
    [46.854, 1.052, road, 13.156, 3 * PI],
    [47.12, 0.501, 2.067, 11.726, 3 * PI + 0.456],
    [47.385, -0.438, 4.121, 9.037, 3 * PI + 0.673],
    [47.602, -1.296, 4.719, 7.383, 3 * PI + 0.36],
    [awning, -1.91, 4.139, 6.037, 3 * PI + 0.179],
    [47.946, -1.99, 4.139, 5.932, 3 * PI + 0.257],
    // Clear the front of each bay on the way up. The service landing
    // projects out beyond the upper catwalk. Step back over the high
    // rail only after the trailing shoe has cleared the lip.
    [48.214, -2.497, 6.689, 7.018, 3 * PI + 0.174],
    [48.476, -3.014, 8.447, 7.074, 3 * PI + 0.118],
    [48.794, -3.873, 9.299, 6.352, 3 * PI + 0.08],
    [fireEscape, -4.725, 8.52, 6.026, 3 * PI],
    [49.236, -4.784, 8.52, 6.026, 3 * PI],
    [49.511, -5.286, 9.928, 5.958, 3 * PI + 0.061],
    [49.881, -6.111, 10.529, 5.363, 3 * PI + 0.155],
    [windowArrival, -7.228, 9.676, 4.868, 3 * PI],
    [50.982, -7.228, 9.676, 4.868, 3 * PI],
    [51.283, -7.228, 9.676, 4.868, 3 * PI - 0.42],
    [51.596, -7.229, 9.676, 4.868, 2 * PI + 0.073],
    [51.793, -7.249, 9.676, 4.881, 2 * PI - 0.125],
    [echoParry, -7.247, 9.676, 4.882, 2 * PI],
    [52.517, -7.392, 9.676, 4.882, 2 * PI],
    [52.778, -7.219, 9.676, 4.942, 2 * PI],
    [echoCounter, -6.954, 9.676, 4.964, 2 * PI],
    [53.296, -6.284, 10.039, 6.535, 2 * PI - 0.292],
    [53.741, -4.033, 8.846, 8.392, 2 * PI - 0.337],
    [54.159, -2.026, 5.196, 9.623, 2 * PI - 0.164],
    [54.367, -1.532, 3.261, stopZ, 2 * PI],
    [54.543, -0.947, 1.412, stopZ, 2 * PI],
    [54.702, -0.33, 0.68, stopZ, 2 * PI],
  ],
  'through',
)
type Surface = (j: number, t: number) => number
function walls(t: number) {
  const [a, b, c, turn] = facade(t)
  const k = crossPose(t - turnStart),
    [dx, dy] = k.root!
  const w = smooth(t, 54.118, turnStart)
  const sink = deckFlex(t, t < 48.62 ? 0 : t < 50.073 ? 1 : 2)
  const x = a + (dx - a) * w,
    y = b + (road + dy - b) * w + sink,
    z = c + (stopZ - c) * w
  const p =
    t < awning
      ? span(t, 46.854, awning)
      : t < fireEscape
        ? span(t, 47.946, fireEscape)
        : span(t, 49.236, windowArrival)
  let key: Key = motion('leap', p)
  if (t > windowArrival)
    key = motion('land', span(t, windowArrival, 51.231), 'brace', 0.378, smooth(t, 51.132, 51.771))
  // A low landing normally plants the right palm. Here the hand is full.
  // Leave the wrist above the grating and fold the elbow under the grip.
  const brace = gate(t, 50.412, 50.611, 50.869, 51.25)
  if (brace > 0) {
    const pose = drawing(key),
      arm = pose.arms[1]
    arm.wrist.y += 0.232 * brace
    arm.elbow = joint(arm.start, arm.wrist, arm.elbow, 0.331)
    key.drawing = pose
  }
  if (t >= 51.771)
    key = motion(
      'brace',
      0.378,
      'snap',
      0.185 + 0.264 * smooth(t, 52.61, echoCounter),
      smooth(t, 52.41, 52.696),
    )
  if (t > echoCounter)
    key = motion(
      'snap',
      0.449 + 0.55 * smooth(t, echoCounter, 53.617),
      'leap',
      span(t, 53.202, 54.389),
      smooth(t, 53.165, 53.52),
    )
  if (t > 54.16) key = motion('leap', span(t, 53.202, 54.389), 'land', 0, smooth(t, 54.16, 54.454))
  const roll =
    0.136 * peak(t, 47.298, 0.241) * smooth(t, 46.854, 47.02) +
    0.108 * peak(t, 48.638, 0.334) -
    0.327 * peak(t, 53.518, 0.312) * gate(t, echoCounter, 53.327, 53.845, 54.351)
  return { x, y, z, turn: turn - 2 * PI, roll, key: windowLead(t, x, z, wallKey(t, key)) }
}

function avenue(t: number) {
  const [x, z] = busLane(t)
  const kick = arc(span(t, implosion, 42.736))
  const run = runPhase(5.83 - x)
  let key: Key
  if (t < 40.719) key = motion('land', span(t, returnAt, 40.561), 'run', run, smooth(t, 40.129, 40.567))
  else if (t < implosion)
    key = motion('run', run, 'snap', 0.446 * smooth(t, 41.224, implosion), smooth(t, 41.179, 41.576))
  else if (t < 42.736)
    key = motion(
      'snap',
      0.446 + 0.553 * smooth(t, implosion, 42.417),
      'leap',
      span(t, implosion, 42.736),
      smooth(t, 41.889, 42.295),
    )
  else if (t < 44.128)
    key = motion('land', span(t, 42.736, 43.745), 'idle', 0.153, smooth(t, 43.436, 43.844))
  else if (t < 45.704)
    key = motion(
      'idle',
      0.153 + 0.271 * (t - 44.128),
      'run',
      runPhase(4.515 - x),
      smooth(t, 44.764, 45.418),
    )
  else if (t < expressClash)
    key = motion(
      'run',
      runPhase(4.515 - x),
      'snap',
      0.446 * smooth(t, 45.728, expressClash),
      smooth(t, 45.768, 46.162),
    )
  else
    key = motion(
      'snap',
      0.446 + 0.489 * smooth(t, expressClash, 46.854),
      'leap',
      0,
      smooth(t, 46.497, 46.854),
    )
  return {
    x,
    y: road + 0.383 * kick,
    z,
    turn: PI,
    roll: -0.132 * kick,
    key,
  }
}

function taxiJump(t: number, roof: Surface) {
  const run = runningStep(t),
    step = Math.floor(run),
    p = frac(run)
  const x = cabStart + 4.9 * run
  const current = step === 0 ? road : roof(step - 1, t) + 0.019
  const next = step === 5 ? current : roof(step, t) + 0.019
  const floor = current + (next - current) * smooth(p, 0.093, 0.88)
  const h = floor + (boundHeights[step] ?? 0) * arc(p)
  // Fold the shoulder upstage. The loose silk now follows behind
  // the head on both half turns, with the drawing facing the lens.
  const turn = 2 * PI - PI * smooth(t, footprint(4) + 0.153, roofClash - 0.138)
  const pivot = gate(t, footprint(4) + 0.354, roofClash - 0.09, roofClash + 0.004, firstKick)
  const key =
    run < 5 ? motion('leap', p) : motion('land', span(t, footprint(4), firstKick), 'brace', 0.428, pivot)
  return { x, y: h, z: taxiZ + 0.43, turn, roll: 0, key }
}
function coachJump(t: number, roof: Surface) {
  const a = reboundArc(t, roof(4, t))
  const turn = PI + PI * smooth(t, touchBus - 0.873, touchBus - 0.148) - PI * smooth(t, 39.16, 39.789)
  // Only 6½ frames on the vent. Anticipate the load in the air, compress
  // on the vent and finish opening the trailing leg after the rebound.
  const brace = 0.711 * gate(t, touchBus - 0.134, touchBus + 0.044, touchBus + 0.054, toeOff + 0.115)
  const key = motion('leap', t < touchBus ? a.leap : a.landing, 'land', 0.226, brace)
  return { x: a.x, y: a.y, z: a.z, turn, roll: -0.179 * a.air, key }
}
function curbRun(sec: number) {
  const t = streetBeat(sec)
  const { x, y, z, air, flight, turn, pace } = yellowArc(sec)
  const [a, b, c] = yellowContacts
  let key = motion('run', pace)
  let height = 0
  if (t >= a && t < c) {
    const first = t < b
    const u = span(t, first ? a + 0.016 : b + 0.016, first ? b - 0.022 : c - 0.022)
    height = arc(u) ** 2 * (first ? 0.174 : 0.116)
    key = motion('leap', u)
  } else if (t >= c) key = motion('leap', air)
  return { x, y: y + height, z, turn, roll: 0.206 * flight, key: curbLead(t, key) }
}

export function streetPosition(sec: number, roof: Surface = () => 1.493) {
  const t = rushBeat(sec)
  const p =
    t < firstCab
      ? curbRun(sec)
      : t < firstKick
        ? taxiJump(t, roof)
        : t < returnAt
          ? coachJump(t, roof)
          : t <= 46.854
            ? avenue(t)
            : walls(t)
  const entry = gate(t, 30.928, 31.25, 32.997, 33.651)
  const dash = gate(t, 33.29, 33.812, 36.16, 36.943)
  const lift =
    peak(t, throwAt + 0.116, 0.159) + peak(t, firstKick + 0.056, 0.213) + peak(t, 46.96, 0.233)
  const key: Key = {
    ...avenueLead(t, p.x, rooftopLead(t, p.key)),
    clock: t,
    seed: 0.39,
    roll: p.roll,
    wind:
      1.198 +
      0.424 * entry +
      0.249 * dash +
      0.134 * lift -
      0.443 * gate(t, 49.981, 50.627, 51.167, 51.783),
    // The blue landing rolls a small updraft under the separate tails.
    // The cloth rides up off the rear grip, then folds as he ducks.
    lift:
      0.61 * lift -
      0.256 * dash -
      0.168 * peak(t, 53.768, 0.315) +
      0.313 * gate(t, 51.441, 51.835, 52.22, 52.443) +
      0.275 * gate(t, 52.773, 52.969, 53.125, 53.34),
    gusts: air,
  }
  return { ...p, key, t }
}

// Shared by the two cast pools. A frame seek across the subway exit uses
// the same 120 Hz ribbons and momentum on both sides, down to each vertex.
export const streetFabric: Track = (elapsed) => {
  const sec = elapsed + 15
  if (sec < 30) return exitRoute(sec).key
  const p = streetPosition(sec)
  p.key.yaw = p.turn
  const w = approachWeight(sec)
  if (w > 0) {
    const load = supportLoad(sec, p, p.turn, streetPosition, w * 0.805)
    // The collapsing row of roofs drives a short oblique gust down
    // the curb. Both strips feel it, only the lower hem skims the water.
    const gust = gate(sec, 39.9, 39.99, 40.141, 40.216)
    load[0] += 30 * gust
    load[1] += 27 * gust
    load[2] -= 8 * gust
    p.key.acceleration = load
  }
  return p.key
}
