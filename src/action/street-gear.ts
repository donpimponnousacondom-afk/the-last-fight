import { Euler, Quaternion, Vector3 } from 'three'
import { makeArcade } from '../battle/arcade-gear'
import type { Performer, RelicId } from '../battle/company'
import { implosion } from '../battle/motor'
import type { Vec3 } from '../studio/tracks'
import { steelAngle } from './rooftop'
import { avenueAngle } from './avenue-duet'
import { wallAngle } from './wall-climb'
import { windowAngles } from './window-duet'
import { handDraw } from './curb-duet'
import { throwAt } from './bounds'
import { inkTrail } from './ink-trail'
import { drawing, gate } from './motion'
import { amber, arc, road, smooth, span, type Stage } from './stage'
import { echoCounter, echoParry, expressClash, roofClash, streetPosition } from './street-motion'

const { PI, sin, cos } = Math
const horizontal = new Vector3(1, 0, 0)
type Hand = 'left' | 'right'
type Mark = [angle: number, bend: number, delay: number, size: number, yaw?: number]
type Transfer = { actor: Performer; from: Vec3; hit: number; catchAt: number; angle: number }
type Cue = { id: RelicId; hand: Hand; give?: Transfer; lose: number; dropFrom: Vec3; land: Vec3 }
export const catchTimes = [37.685, 42.392, 46.94] as const

// Every silhouette is an actual child of a wrist, detached only during
// these three arcs. The same transform is used for both ends of a pass.
// The flight is absolute, so the departing hand cannot drag a prop back
// toward the ground as the owner tumbles.
function handAt(sec: number, hand: Hand) {
  const { key, x, y, z, turn, roll } = streetPosition(sec)
  const arm = drawing(key).arms[hand === 'right' ? 1 : 0]
  return arm.wrist
    .clone()
    .applyEuler(new Euler(0, turn, roll, 'YXZ'))
    .add(new Vector3(x, y, z))
}

export function runningMark(t: number, hand: Hand): Mark {
  const right = hand === 'right',
    foot = (t - 27.35) * 5 * PI,
    trail = (t - 24.613) * 13.931
  const lift = gate(t, 49.176, 49.871, 50.614, 51.477)
  const climb = gate(t, 47.053, 47.297, 50.185, 50.458)
  const hold = gate(t, 51.25, 51.646, 52.4, 52.651)
  const plain =
    0.365 +
    0.152 * cos(foot) * (1 - lift) -
    0.225 * gate(t, 30.054, 30.14, 30.181, 30.27) -
    0.098 * gate(t, 31.267, 31.337, 31.396, 31.477) -
    0.051 * gate(t, 30.661, 30.836, 30.927, 31.079) +
    0.308 * climb -
    0.214 * lift
  const corner = gate(t, 30.069, 30.259, 31.329, 31.577)
  const base: Mark = right
    ? [
        avenueAngle(t, true, plain * (1 - hold) + hold * windowAngles(t)[0]),
        -0.211 - 0.481 * sin(foot),
        -0.547 - 0.366 * sin(foot - 0.914),
        0.863 + 0.096 * smooth(t, 30.346, 31.414),
      ]
    : [
        avenueAngle(
          t,
          false,
          -3.054 -
            0.193 * smooth(t, 30.069, 30.533) +
            0.211 * sin(trail) -
            0.041 * gate(t, 49.04, 49.94, 51.032, 51.442) +
            0.073 * gate(t, 30, 30.269, 31.348, 31.665) -
            0.028 * corner -
            0.139 * gate(t, 30.119, 30.213, 30.247, 30.381) -
            0.063 * gate(t, 30.974, 31.042, 31.07, 31.138),
        ),
        0.338 + 0.292 * sin(trail),
        0.562 + 0.402 * sin((t - 24.627) * 13.931),
        0.81 + 0.09 * smooth(t, 30.237, 31.279),
      ]
  function mix(values: number[], amount: number) {
    for (const i of [0, 1, 2] as const) base[i] += (values[i] - base[i]) * amount
  }
  base[0] = wallAngle(t, right, base[0])
  if (right) {
    // Drop the long line under the elbow on the pivot so its print
    // stays visible even when the actor turns edge-on to the camera.
    base[0] -= 0.799 * gate(t, 51.25, 51.374, 51.465, 51.598)
  } else {
    // Stagger the short prop through the turn. There is still a visible
    // length in profile as the other drawing passes through its edge.
    if (t > 51.17 && t < 51.73) base[4] = 1.297 * gate(t, 51.17, 51.342, 51.441, 51.73)
    // Put the short trailing stroke below the scarf throughout the lock.
    const tuck = gate(t, 51.514, 51.774, 53.174, 53.308)
    const duck = gate(t, 52.359, 52.503, 52.726, 52.916)
    const drive = gate(t, 52.851, 53.026, 53.196, 53.308)
    base[0] += (-2.268 + 0.196 * sin(8 * (t - 52.372)) - base[0]) * tuck - 0.794 * duck - 0.384 * drive
  }
  if (t > 31.497 && t < 33.477) mix(handDraw(t, right), gate(t, 31.497, 31.699, 33.354, 33.477))
  // Stagger the two turns through depth to keep each silhouette clear
  // of the raised knee. The moving wrists never share an edge-on frame.
  if (t > 32.025 && t < 32.741)
    base[4] =
      PI * (right ? gate(t, 32.137, 32.263, 32.484, 32.654) : gate(t, 32.048, 32.209, 32.557, 32.701))
  if (right && t > 33.268 && t < 40.496) {
    const steel = steelAngle(t)
    mix(steel, steel[4])
    if (right)
      base[4] =
        0.962 * gate(t, 37.816, 37.955, 38.022, 38.193) - 0.976 * gate(t, 39.282, 39.455, 39.507, 39.666)
  }
  return base
}

// Evaluate each departing drawing in space. Ink, prop and contact
// checks all use this exact curve, including at a fractional shutter.
const releaseMarks = new Map<number, { origin: Vector3; rotation: number }>()
export function fallingMark(t: number, first: boolean) {
  const at = first ? echoParry : echoCounter
  const hand = first ? 'right' : 'left'
  let mark = releaseMarks.get(at)
  if (!mark) {
    mark = { origin: handAt(at, hand), rotation: runningMark(at, hand)[0] }
    releaseMarks.set(at, mark)
  }
  const u = Math.max(0, Math.min(1.48, t - at))
  const p = mark.origin.clone()
  p.x += first ? 1.061 * u + 1.538 * u * u : -3.1 * u
  p.y += (first ? -1.773 : 0.71) * u - 5.86 * u * u
  p.z += u * (first ? 2.36 : 1.83)
  const angle =
    mark.rotation +
    (first ? 0.845 * smooth(u, 0, 0.151) + 8.32 * Math.max(0, u - 0.293) ** 1.17 : 8.53 * u)
  return { p, angle }
}

function lightPass(d: Stage, hero: Performer, c: Cue) {
  const item = makeArcade(c.id),
    mesh = item.body,
    g = c.give
  const trail = inkTrail(d, g ? amber : 0x9ffff6, 0.126)
  const take = g ? handAt(g.catchAt, c.hand) : new Vector3()
  const catchMark = g ? runningMark(g.catchAt, c.hand) : [0, 0, 0, 1]
  const catchPose = g ? streetPosition(g.catchAt) : null
  const endYaw = catchPose?.turn ?? 0
  const release = runningMark(c.lose, c.hand)
  const dropTurn = streetPosition(c.lose).turn
  d.ends(item.dispose)
  const pin = (a: Performer, [angle, bend, delay, size, yaw = 0]: Mark, t: number) => {
    const node = a.sockets[c.hand]
    if (mesh.parent !== node) node.add(mesh)
    mesh.position.set(0, 0, 0)
    mesh.rotation.set(0, 0, 0)
    mesh.scale.setScalar(size)
    node.rotation.set(0, yaw, angle, 'YXZ')
    item.mount()
    item.setMotion(bend, delay)
    item.animate(t, 0.74)
  }
  const fly = (p: Vector3, yaw: number, angle: number, u: number, s: number) => {
    if (mesh.parent !== d.b.leads) d.b.leads.add(mesh)
    mesh.position.copy(p)
    mesh.rotation.set(0, yaw, angle, 'YXZ')
    mesh.scale.setScalar(s)
    item.mount(false)
    // Carry the secondary stroke through release instead of resetting
    // both lags to zero for a single drawing when the parent changes.
    const retain = g ? 0 : 1 - smooth(u, 0, 0.262)
    const late = g ? 0 : 1 - smooth(u, 0, 0.384)
    item.setMotion(
      release[1] * retain - 0.719 * sin(u * PI) * (1 - retain),
      release[2] * late + 0.673 * sin(u * PI) * (1 - late),
    )
  }
  function flight(u: number) {
    const x = new Vector3(...g!.from).lerp(take, u)
    // Each arc has an empty patch of sky. Lift first and turn above
    // eye level, then let the wrist arrive underneath the falling ink.
    const top = g!.hit === roofClash,
      last = g!.hit === expressClash
    x.y += arc(u) * (top ? 1.676 : last ? 1.181 : 1.837)
    x.x += arc(u) * (top ? -0.138 : last ? -0.601 : -0.302)
    if (g!.hit === implosion) {
      // Clear the two heads that cross behind the first half turn. Keep
      // the apex under the top matte and the last part of the catch low.
      x.x -= 0.663 * arc(span(u, 0, 0.444))
      x.y += 0.246 * arc(u) * (1 - u) ** 3
    }
    x.z += arc(u) * 0.317
    return x
  }
  return (t: number) => {
    const age = t - c.lose
    mesh.visible = age < 1.665
    if (g)
      trail(
        t - g.hit,
        g.catchAt - g.hit,
        (u) => {
          const p = flight(u)
          const delta = flight(Math.min(1, u + 0.022)).sub(flight(Math.max(0, u - 0.022)))
          const w = new Vector3(delta.y, -delta.x, 0).setLength(0.143)
          return [p.clone().sub(w), p.add(w)]
        },
        0.95,
      )
    if (!mesh.visible) return
    if (g && t <= g.hit) {
      const offset = sin((t - g.hit) * 12)
      const swing =
        g.hit === expressClash
          ? (0.301 - g.angle) * (1 - smooth(t, 45.967, 46.283))
          : g.hit === implosion
            ? 0.371 - 0.371 * smooth(t, 41.267, 41.708) + 1.026 * gate(t, 34.298, 34.632, 36.443, 36.761)
            : 0
      const angle = g.hit === roofClash ? steelAngle(t)[3] : g.angle + 0.173 * offset + swing
      pin(g.actor, [angle, 0.284 * offset, 0.48 * offset, 0.933], t)
      return
    }
    if (g && t < g.catchAt) {
      const v = span(t, g.hit, g.catchAt)
      // Reverse the print around its *long* axis. A yaw through π
      // turned the drawing into a ball for half of every airborne pass.
      const turn = smooth(v, 0.224, 0.801)
      const yaw = Math.atan2(sin(endYaw - PI), cos(endYaw - PI)) * turn
      const end = PI - catchMark[0] - (catchPose?.roll ?? 0)
      const delta = Math.atan2(sin(end - g.angle), cos(end - g.angle))
      const spin = g.hit === expressClash ? 2 * PI : 0
      const angle = g.angle + (delta + spin) * (0.67 * v + 0.33 * smooth(v, 0, 1))
      fly(flight(v), yaw, angle, v, 0.933 + (catchMark[3] - 0.933) * v)
      mesh.quaternion.multiply(new Quaternion().setFromAxisAngle(horizontal, PI * turn))
    } else if (age <= 0) {
      pin(hero, runningMark(t, c.hand), t)
      return
    } else {
      if (c.lose === roofClash) {
        const u = span(age, 0, 0.817),
          v = span(age, 0.817, 1.027)
        const p = new Vector3(...c.dropFrom).lerp(new Vector3(...c.land), u)
        p.y += 0.486 * arc(u) + 0.101 * arc(v)
        p.z += 0.432 * arc(u)
        p.x += 0.738 * arc(u) + 0.571 * v
        fly(
          p,
          dropTurn,
          release[0] + (3 * PI - release[0]) * u,
          u,
          (1 - smooth(age, 1.28, 1.66)) * release[3],
        )
        mesh.rotation.x = 1.35 * smooth(u, 0.422, 0.941)
        item.animate(t, 0.77)
        return
      }
      if (c.lose === implosion) {
        const u = span(age, 0, 0.457),
          v = span(age, 0.457, 0.659)
        const p = new Vector3(...c.dropFrom).lerp(new Vector3(...c.land), u)
        p.y += 0.037 * arc(u) + 0.117 * arc(v)
        p.z += 0.413 * arc(u)
        p.x -= 0.369 * v + 0.135 * smooth(age, 0.659, 0.97)
        const angle = release[0] * (1 - u) ** 1.85 + 0.149 * arc(v)
        fly(p, dropTurn, angle, u, (1 - smooth(age, 1.28, 1.66)) * release[3])
        mesh.rotation.x = 1.258 * smooth(u, 0.432, 0.935)
        item.animate(t, 0.77)
        return
      }
      if (c.lose === echoParry || c.lose === echoCounter) {
        // Both pass through the break in the landing. The long staff
        // turns down in the space between the figures as the hero slips
        // under the next arc. Let gravity carry it out of the picture.
        const first = c.lose === echoParry
        const { p, angle } = fallingMark(t, first)
        fly(p, dropTurn, angle, Math.min(1, age), release[3])
        item.animate(t, 0.921)
        mesh.visible = age < 1.447
        return
      }
      const u = span(age, 0, 0.634),
        v = span(age, 0.634, 0.853)
      const h = arc(u) * 0.86 + arc(v) * 0.196
      const p = new Vector3(...c.dropFrom).lerp(new Vector3(...c.land), u)
      p.y += h - 0.777 * arc(u)
      p.x += 0.319 * v
      const q = 1 - smooth(age, 1.28, 1.66)
      fly(p, dropTurn, release[0] + (-PI - release[0]) * u, u, q * release[3])
      mesh.rotation.order = 'YXZ'
      mesh.rotation.x = 1.358 * smooth(u, 0.677, 1) + 0.117 * v
    }
    item.animate(t, 0.921)
  }
}

export function stageLights(d: Stage, hero: Performer, runner: Performer, last: Performer) {
  const roof = d.m.roof(4, roofClash) - 1.493
  const g: Cue[] = [
    {
      id: 'third-rail',
      hand: 'left',
      lose: throwAt,
      dropFrom: handAt(throwAt, 'left').toArray(),
      land: [-5.516, road + 0.056, 13.293],
    },
    {
      id: 'double-take',
      hand: 'right',
      lose: roofClash,
      dropFrom: handAt(roofClash, 'right')
        .add(new Vector3(0, roof, 0))
        .toArray(),
      land: [9.494, road + 0.064, 13.064],
    },
    {
      id: 'daybreak',
      hand: 'right',
      give: {
        actor: runner,
        hit: roofClash,
        catchAt: catchTimes[0],
        angle: 1.588,
        from: [5.261, 2.715 + roof, 12.4],
      },
      lose: implosion,
      dropFrom: [-0.63, 1.064, 13.114],
      land: [-4.434, road + 0.063, 13.335],
    },
    {
      id: 'express',
      hand: 'left',
      give: {
        actor: runner,
        hit: implosion,
        catchAt: catchTimes[1],
        angle: -3.341,
        from: [-1.172, 0.942, 12.846],
      },
      lose: echoCounter,
      dropFrom: handAt(echoCounter, 'left').toArray(),
      land: [-11.318, 3.396, 5.714],
    },
    {
      id: 'rush-hour',
      hand: 'right',
      give: {
        actor: last,
        hit: expressClash,
        catchAt: catchTimes[2],
        angle: 1.283,
        from: [0.559, 1.174, 13.387],
      },
      lose: echoParry,
      dropFrom: handAt(echoParry, 'right').toArray(),
      land: [-3.242, 4.154, 6.094],
    },
  ]
  const tracks = g.map((c) => lightPass(d, hero, c))
  const pings = catchTimes.map((when, i) =>
    d.spark(handAt(when, i === 1 ? 'left' : 'right').toArray(), 0.519, 0xffdb73, 11),
  )
  return (t: number) => {
    for (const cue of tracks) cue(t)
    for (const [i, spark] of pings.entries()) spark(t - catchTimes[i], 0.171)
  }
}
