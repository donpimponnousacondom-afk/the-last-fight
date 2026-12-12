import type { Vector3 } from 'three'
import { clamp, ease, type RigPose } from '../battle/cast-motion'
import type { StairField } from '../battle/ironwork'
import { decks, echoCounter, echoParry } from '../battle/landings'
import type { Key, Track } from '../silk/patterns'
import { highBlue } from './intercepts'
import { gate } from './motion'
import { peak, smooth } from './stage'
import { streetPosition, streetFabric } from './street-motion'
import { supportLoad } from './support-load'

type Place = { x: number; y: number; z: number; turn: number }
function fence(a: Place, wall?: StairField): Key['barrier'] {
  if (!wall || a.z > 8.6) return
  const c = Math.cos(a.turn),
    s = Math.sin(a.turn)
  return {
    x: -s,
    z: c,
    depth(x, y, z) {
      const front = wall.depth(a.x + c * x + s * z, a.y + y)
      const distance = a.z - s * x + c * z - front
      // An air gap protects oblique folds and the few millimetres of
      // movement the balconies pick up just before the camera departs.
      return Math.max(0, 0.085 - distance)
    },
  }
}

// The return on the upper handrail, beside the third upright. The
// height field comes from the damaged geometry. A missing bar can't snag.
export function upperReturn(rail: StairField) {
  const x = -3.13,
    y = 10.639
  if (rail.steel(x, y) < 4.71) return
  return { x, y, z: rail.depth(x, y) + 0.085 }
}
export function railHook(rail: StairField | undefined, t: number, a: Place): Key['snag'] {
  if (!rail || t < echoParry || t >= echoCounter + 0.146) return
  const hook = upperReturn(rail)
  if (!hook) return
  const { x, y, z } = hook
  return {
    point: [a.x - x, y - a.y, a.z - z],
    radius: 0.038,
    open: t < 52.624,
    tension: 1 - smooth(t, echoCounter + 0.086, echoCounter + 0.146),
  }
}

export const windowCape =
  (rail?: StairField): Track =>
  (s) => {
    const t = 50 + s
    const a = highBlue(t)
    // The hem is in front of the setback stair. Beyond the end of the
    // grating it can fall towards the service landing below. Round the
    // outer lip so a fold can slide back on as Blue steps to his left.
    const bay = decks[3]
    const end = bay.x + bay.w / 2
    const fall = gate(t, 51.25, 51.566, 53.209, 53.606)
    return {
      ...a.key,
      clock: t,
      roll: a.roll,
      acceleration: supportLoad(t, a, Math.PI, highBlue, 0.916),
      damage: 0.399 * smooth(t, 52.296, 52.506) + 0.228 * smooth(t, echoCounter, 53.327),
      passage: fall,
      barrier: fence({ ...a, turn: Math.PI }, rail),
      snag: railHook(rail, t, { ...a, turn: Math.PI }),
      allowance: 0.019 * fall,
      overhang: fall
        ? (x) => fall * Math.min(bay.y - decks[1].y, 5 * Math.max(0, a.x - x - end - 0.042) ** 2)
        : undefined,
      root: [0, Math.max(0, a.y - 9.676) * 0.359 + 0.831 * smooth(t, 53.203, 53.667), 0],
      // The first push carries the cape with the air. Relative wind
      // drops until Blue tumbles clear of the slipstream.
      wind:
        1.034 +
        0.596 * peak(t, 51.25, 0.515) -
        0.544 * gate(t, echoCounter, echoCounter + 0.2, 53.42, 53.754),
      lift: 0.372 * peak(t, 51.623, 0.395),
      gusts: [{ centre: [0.946, 1.112, 0], start: echoCounter - 50, strength: 0.881 }],
    }
  }

// In the low pass the scarf falls between the rear elbow and the grate.
// Use the actual articulated strokes, including the planted shoes. Fade
// the response outside the ink so the moving cloth rounds each limb.
function underLimbs(pose: RigPose, weight: number): Key['limbDepth'] {
  if (weight <= 0) return
  const span = (a: Vector3, b: Vector3, r: number) => {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      dz = b.z - a.z
    const inverse = 1 / Math.max(0.000001, dx * dx + dy * dy)
    const limit = r + 0.126
    return (x: number, y: number, z: number) => {
      const u = clamp(((x - a.x) * dx + (y - a.y) * dy) * inverse)
      const dist = (x - a.x - u * dx) ** 2 + (y - a.y - u * dy) ** 2
      if (dist >= limit * limit) return 0
      const depth = z - a.z - u * dz + 0.046
      return Math.max(0, depth) * (1 - ease(r * r, limit * limit, dist))
    }
  }
  const { start, elbow, wrist } = pose.arms[0]
  const strokes = [span(start, elbow, 0.075), span(elbow, wrist, 0.075)]
  for (const leg of pose.legs)
    strokes.push(
      span(leg.socket, leg.knee, 0.087),
      span(leg.knee, leg.ankle, 0.084),
      span(leg.ankle, leg.toe, 0.077),
    )
  return (x, y, z) => {
    let depth = 0
    for (const stroke of strokes) depth = Math.max(depth, stroke(x, y, z))
    return weight * depth
  }
}

const cache = new WeakMap<StairField, Track>()
export function climbSilk(iron?: StairField) {
  if (!iron) return streetFabric
  const cached = cache.get(iron)
  if (cached) return cached
  const track: Track = (s) => {
    const key = streetFabric(s)
    if (s < 31.91 || s >= 39.5) return key
    const t = s + 15
    const limbDepth = key.drawing && underLimbs(key.drawing, gate(t, 51.713, 52.153, 53.16, 53.355))
    return {
      ...key,
      limbDepth,
      allowance: 0.019 * gate(t, 47.41, 47.8, 53.09, 53.473),
      barrier: fence(streetPosition(t), iron),
    }
  }
  cache.set(iron, track)
  return track
}
