import { Euler, Vector3, type Mesh } from 'three'
import { makeArcade } from '../battle/arcade-gear'
import { proportions } from '../battle/cast-motion'
import { performer } from '../battle/company'
import { implosion } from '../battle/motor'
import { inkTrail } from './ink-trail'
import { clasp, clashTimes, curbGuard, highBlue, roofRunner, poseForContact } from './intercepts'
import { drawing, gate } from './motion'
import { smooth, type Stage } from './stage'
import { fallingMark, runningMark } from './street-gear'
import { echoParry, rushBeat, streetPosition } from './street-motion'
import { windowAngles } from './window-duet'

// Samples use camera time. During a contact hold the nib stays put while the
// rest of the line catches up and burns out. No last-frame history is needed.
type Strip = [Vector3, Vector3]
const fps = 60
const subframes = 12

function stroke(
  d: Stage,
  tint: number,
  life: number,
  start: number,
  nodes: Strip[],
  { subs = subframes, softness = 0 } = {},
) {
  const count = nodes.length - 1
  const range = count / (fps * subs)
  const paint = inkTrail(d, tint, life / fps)
  function sample(k: number, j: number) {
    const n = Math.min(count - 1, Math.floor(k))
    return nodes[n][j].clone().lerp(nodes[n + 1][j], k - n)
  }
  return (sec: number, gain: number) => {
    const head = (sec - start) * fps * subs
    // Relax the older part of a long line. The bell-shaped filter shrinks
    // to zero at the moving tip and cannot include a future pose.
    function read(u: number): Strip {
      const k = u * count
      const step = Math.min(softness * subs, k / 2, (head - k) / 2)
      const edge = (j: number) => {
        const p = sample(k, j)
        if (step < 0.001) return p
        return p
          .multiplyScalar(6)
          .addScaledVector(sample(k - step, j), 4)
          .addScaledVector(sample(k + step, j), 4)
          .add(sample(k - 2 * step, j))
          .add(sample(k + 2 * step, j))
          .multiplyScalar(1 / 16)
      }
      return [edge(0), edge(1)]
    }
    paint(sec - start, range, read, gain)
  }
}

// Carry the width on the outside of the curve. A smoothed tangent keeps the
// line from turning inside out when the moving end first comes to rest.
function pressure(points: Vector3[], width: number, halfSpan = subframes / 2) {
  let normal = new Vector3()
  return points.map((at, i): Strip => {
    const back = points[Math.max(0, i - halfSpan)]
    const next = points[Math.min(points.length - 1, i + halfSpan)]
    const n = new Vector3(back.y - next.y, next.x - back.x, 0)
    if (n.lengthSq() > 0.000001) {
      if (n.dot(normal) < 0) n.negate()
      normal = n.normalize()
    }
    return [at.clone().addScaledVector(normal, width), at]
  })
}

// Rehearse the same constrained contact as yellowCompany, once, outside
// the visible cast. The wrist can move a palm's width after the pose is
// drawn. Only the sampled positions survive, never a second set of actors.
function handPath(d: Stage, i: number, times: number[]) {
  const lead = performer('hero')
  const other = performer(i === 7 ? 'blue' : 'yellow')
  try {
    return times.map((sec) => {
      const p = streetPosition(sec, d.m.roof)
      const t = p.t
      const partner =
        i < 3
          ? curbGuard(sec, i)
          : i === 4
            ? roofRunner(Math.min(implosion, t), 0, d.m.roof(4, t))
            : highBlue(t)
      poseForContact(lead, sec, p)
      poseForContact(other, sec, partner)
      clasp(lead, other, i, t)
      return lead.sockets[i === 1 ? 'left' : 'right'].getWorldPosition(new Vector3())
    })
  } finally {
    other.dispose()
    lead.dispose()
  }
}

function shoe(sec: number) {
  const { key, turn, roll, x, y, z } = streetPosition(sec)
  return drawing(key)
    .legs[0].toe.clone()
    .applyEuler(new Euler(0, turn, roll, 'YXZ'))
    .add(new Vector3(x, y, z))
}

// Read the two actual paint outlines. Their tips are not the ends of the
// centre-lines, and the silver point in particular sits well above its axis.
function endOfPrint(id: 'blue-hour' | 'rush-hour') {
  const prop = makeArcade(id)
  try {
    const xy = (prop.body.children[0] as Mesh).geometry.getAttribute('position')
    let j = 0
    for (let i = 1; i < xy.count; i++) if (xy.getX(i) > xy.getX(j)) j = i
    return new Vector3(xy.getX(j), xy.getY(j), 0)
  } finally {
    prop.dispose()
  }
}

function crossing(d: Stage, tint: number) {
  const subs = subframes
  const tip = endOfPrint('blue-hour')
  const start = echoParry - 10 / fps
  const swipe = Array.from({ length: 35 * subs + 1 }, (_, i) => {
    const t = rushBeat(start + i / (fps * subs))
    const { x, y, z, key, turn, roll } = highBlue(t)
    const wrist = drawing(key, 'blue').arms[1].wrist.clone().multiplyScalar(proportions.blue.scale)
    const rotation = new Euler(0, turn, roll, 'YXZ')
    const pivot = wrist.applyEuler(rotation).add(new Vector3(x, y, z))
    const edge = tip
      .clone()
      .applyEuler(new Euler(0, 0, windowAngles(t)[1]))
      .applyEuler(rotation)
      .add(pivot)
    return edge
  })
  // A line pointing back to the wrist goes edge-on halfway through the
  // pass and folds its triangles over one another. Keep a little downward
  // tilt in the path normal so the strip stays open on the tightest bend.
  // The hero's planted hand briefly flexes the steel under both actors.
  // Read the tangent over two frames so that impulse cannot flip the
  // inside edge. The silver tip still tracks every subframe of the flex.
  const swash = pressure(swipe, 0.079, subs)
  const tilt = new Vector3(0.032, -0.079, 0)
  for (const [inner] of swash) inner.add(tilt)
  const silver = stroke(d, tint, 9.5, start, swash, { softness: 1.53 })

  // A separate short amber line starts only when the loose print tips
  // upright. It follows the end cap through the opening, past the landing.
  const drop = echoParry + 9 / fps
  const top = endOfPrint('rush-hour').multiplyScalar(runningMark(echoParry, 'right')[3])
  const yaw = streetPosition(echoParry).turn
  const fall = Array.from({ length: 11.5 * subs + 1 }, (_, i) => {
    const { p, angle } = fallingMark(rushBeat(drop + i / (fps * subs)), true)
    return top
      .clone()
      .applyEuler(new Euler(0, yaw, angle, 'YXZ'))
      .add(p)
  })
  const amber = stroke(d, 0xffb358, 4.7, drop, pressure(fall, -0.059), { softness: 0.77 })
  return (sec: number) => {
    const frame = (sec - echoParry) * fps
    // A small streak precedes the stop. Spend the brighter stroke on the
    // pass above the duck, and lift the pen before the return changes sign.
    const build = 0.321 * gate(frame, -10, -6, -1, 4)
    const cut = 0.642 * gate(frame, 4, 10, 18, 24)
    silver(sec, build + cut)
    amber(sec, 0.519 * gate(frame, 9, 11, 17, 20.5))
  }
}

// Lead, hold and persistence are measured in 60 Hz exposures. A shorter
// trace suits the two long travelling bounds. At the cab roof the hands
// hardly move and the prop already leaves a line of its own.
const marks = [
  [5.5, 2.75, 4.1, 0.114, 0.426],
  [5, 2.75, 2.75, 0.082, 0.32],
  [6, 2.75, 3.8, 0.103, 0.396],
  null,
  [8, 4, 6.7, 0.132, 0.445],
  [10, 4, 8.3, 0.205, 0.615],
  null,
  [10, 4, 7.3, -0.131, 0.492],
] as const

export function streetInk(d: Stage, i: number, tint: number) {
  if (i === 6) return crossing(d, tint)
  const mark = marks[i]
  if (!mark) return () => {}
  const [lead, hold, life, width, gain] = mark
  const at = clashTimes[i]
  const start = at - lead / fps
  // The travelling curb drawings reach full extension within a single frame.
  const subs = i < 3 ? 48 : subframes
  const times = Array.from({ length: (lead + hold) * subs + 1 }, (_, j) => start + j / (fps * subs))
  const path = i === 5 ? times.map(shoe) : handPath(d, i, times)
  const paint = stroke(d, tint, life, start, pressure(path, width, subs / 2), {
    subs,
    softness: i < 3 ? 0.63 : 0,
  })
  return (sec: number) => {
    const f = (sec - at) * fps
    paint(sec, gain * smooth(f, -lead, -lead + 2.5) * (1 - smooth(f, 0, hold)))
  }
}
