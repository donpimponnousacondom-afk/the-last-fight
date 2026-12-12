import { people, sampleActor, walkPlans } from '../studio/cast'
import type { buildCrowd } from '../diorama/crowd.js'
import { clamp, ease, tau } from './cast-motion'

type Point = [x: number, z: number]
type Foot = {
  q: number
  fx: number
  fy: number
  fz: number
  yaw: number
  pitch: number
  planted?: boolean
}
type Walker = {
  id: string
  time: number
  x: number
  y: number
  z: number
  yaw: number
  visible: boolean
  phase: number
  feet: Foot[]
}
type Crowd = Pick<ReturnType<typeof buildCrowd>, 'people' | 'paint' | 'batches'>

// Coordinates from the station doors, platform columns, benches and the
// opening in foundations.js. Stair travellers reach the pavement facing -Z.
const run = 0.249,
  rise = 0.1725,
  flight = 40 * run,
  stride = 4 * run
const sidewalk = 0.1401
const alarm = 15.7
const west: Point[] = [
  [-21.11, 8.48],
  [-21.11, 4.87],
]
const east: Point[] = [
  [20.55, 6.2],
  [19.65, 5.66],
  [19.65, 4.87],
]
const right = (z: number): Point[] => [[20.55, z], ...east]
const north = (x: number): Point => [x, -15.86]
const left: Point[] = [
  [-20.1, 5.21],
  [-24.82, 4.99],
]
const turn = (x: number): Point[] => [[x, 5.21], north(x)]
// Reaction delay, running speed and centreline. The two stair runners
// separate after the last column. Everyone else keeps to their own level.
const blocking: [number, number, ...Point[]][] = [
  [0.39, 4.51, [4.7, 5.31], ...turn(12.88)],
  [0.49, 4.58, ...turn(12.89)],
  [0.21, 5.05, ...turn(13.59)],
  [0.31, 4.78, ...turn(12.83)],
  [0.14, 4.82, [-0.4, 5.32], [-2.2, 4.84], [-3.99, 4.84], [-5.37, 5.3], ...left],
  [0.43, 4.45, [-8.31, 5.37], ...left],
  [0.46, 4.63, [-16.1, 5.37], ...left],
  [0.19, 4.51, [-23.06, 5.02], [-24.82, 5.03]],
  [0.38, 4.73, [-24.82, 4.86]],
  [0.18, 4.96, ...left],
  [0.23, 4.95, [-11.47, 5.08], ...left],
  [0.26, 4.78, north(12.82)],
  [0.19, 4.91, north(12.81)],
  [0.38, 4.68, north(12.87)],
  [0.33, 5.16, north(13.63)],
  [0.35, 4.99, north(13.6)],
  [0.21, 4.98, north(13.61)],
  [0.14, 5.28, [17.5, 8.02], ...right(8.02)],
  [0.17, 4.41, ...right(7.47)],
  [0.24, 5.02, [14.52, 8.05], ...right(8.05)],
  [0.34, 4.83, [-21.11, 10.05], ...west],
  [0.32, 5.03, [-20.08, 8.21], [-21.11, 8.1], west[1]],
  [0.13, 5.16, [-21.11, 10.61], ...west],
  [0.25, 5.08, [-21.11, 10.55], ...west],
  // Duck behind the second column before the west rank occupies the front lane.
  [0.19, 5.29, [-6.38, 10.55], [-7.21, 8.29], [-21.11, 8.28], west[1]],
  [0.28, 5.14, [6.68, 10.47], [7.24, 8.24], ...right(8.27)],
  [0.18, 4.95, [11.14, 10.48], [11.68, 7.91], ...right(7.91)],
  [0.12, 5.49, [21.95, 10.54], [23.16, 10.54], north(23.16)],
  [0.16, 4.94, [21.28, 10.55], [22.46, 10.55], north(22.46)],
  [0.77, 4.72, [-10.26, 7.47], [-21.11, 7.6], west[1]],
  [1.01, 4.91, [-9.61, 7.56], [-21.11, 7.59], west[1]],
  [0.79, 5.12, [7.85, 7.51], ...right(7.51)],
  [0.81, 4.42, [18.73, 7.47], ...right(7.47)],
]

const mix = (a: number, b: number, q: number) => a + (b - a) * q
const angular = (a: number, b: number, q: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * q
const distance = ([x, z]: Point, [u, v]: Point) => Math.hypot(u - x, v - z)
const between = (a: Point, b: Point, q: number): Point => [mix(a[0], b[0], q), mix(a[1], b[1], q)]

// Bake a small arc length table once. Cut corners with a quadratic so the
// facing direction and foot plants stay continuous at a bend.
function route(points: Point[]) {
  const rows: { x: number; z: number; yaw: number; d: number }[] = []
  function add(p: Point, a: Point, b: Point) {
    const last = rows.at(-1)
    const d = last ? last.d + distance(p, [last.x, last.z]) : 0
    rows.push({ x: p[0], z: p[1], d, yaw: Math.atan2(a[1] - b[1], b[0] - a[0]) })
  }
  add(points[0], points[0], points[1])
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1],
      b = points[i],
      c = points[i + 1]
    const radius = Math.min(0.91, 0.42 * distance(a, b), 0.42 * distance(b, c))
    const p = between(b, a, radius / distance(a, b)),
      q = between(b, c, radius / distance(b, c))
    for (let n = 0; n <= 12; n++) {
      const t = n / 12,
        l = between(p, b, t),
        r = between(b, q, t)
      add(between(l, r, t), l, r)
    }
  }
  const end = points.length - 1
  add(points[end], points[end - 1], points[end])
  function at(d: number) {
    let l = 0,
      h = rows.length - 1
    while (h - l > 1) {
      const m = (l + h) >> 1
      if (rows[m].d < d) l = m
      else h = m
    }
    const a = rows[l],
      b = rows[h],
      q = (d - a.d) / (b.d - a.d)
    return { x: mix(a.x, b.x, q), z: mix(a.z, b.z, q), yaw: angular(a.yaw, b.yaw, clamp(q)) }
  }
  return { at, length: rows.at(-1)!.d }
}

function prepare(i: number) {
  const actor = people[i]
  const [delay, speed, ...points] = blocking[i]
  const start = alarm + delay
  const seat = walkPlans[i].flag === 'seat'
  const scale = walkPlans[i].scale
  // .44 s at walking pace and .22 s of braking advance the original clock
  // by .55 s (33 frames) before any authored escape begins.
  const base: Walker = sampleActor(actor, 1079 + 33, 60, {})
  const path = route([[base.x, base.z + (seat ? 0.61 : 0)], ...points])
  const heading = path.at(0).yaw
  const upstairs = actor.underground && points.at(-1)![1] < 0
  const entry = upstairs ? path.length + points.at(-1)![1] - flight : Infinity
  const exit = entry + flight
  // Integrate a short start from rest, braking into the stairs and opening
  // out to a sprint again after the last tread. No state persists across seeks.
  const acceleration = 0.34,
    stairPace = 3.03
  const slower = (speed + stairPace) * 0.15
  function travelled(u: number) {
    const d = speed * (u < acceleration ? (0.5 * u * u) / acceleration : u - 0.5 * acceleration)
    if (d <= entry - slower) return d
    const on = (d - entry + slower) / speed
    if (on < 0.3) return entry - slower + on * mix(speed, stairPace, on / 0.6)
    const after = on - 0.3 - flight / stairPace
    if (after < 0) return exit + after * stairPace
    if (after < 0.3) return exit + after * mix(stairPace, speed, after / 0.6)
    return exit + slower + speed * (after - 0.3)
  }
  const long = 2.24 * scale
  // A cycle comprises four treads. Each planted shoe is a fixed point in
  // world space, including when a leg goes from pavement onto the staircase.
  const cycle = (d: number) =>
    !upstairs
      ? d / long + 0.139
      : d < entry
        ? (d - entry) / long
        : d <= exit + stride / 2
          ? (d - entry) / stride
          : 10.5 + (d - exit - stride / 2) / long
  function plant(clock: number) {
    const along = !upstairs
      ? (clock - 0.139) * long
      : clock < 0
        ? entry + clock * long
        : clock <= 10.5
          ? entry + clock * stride
          : exit + stride / 2 + (clock - 10.5) * long
    const step = upstairs && clock >= 0 && clock <= 10
    const y = !upstairs || clock <= 0 ? base.y : clock >= 10 ? sidewalk : -6.76 + clock * 4 * rise
    return { d: along + (step ? 0.026 : 0.139 * long), y }
  }
  const offset = angular(base.phase * tau, cycle(0) * tau, 1) / tau - cycle(0)
  function at(seconds: number): Walker {
    // Continue the original 60 Hz walk from the exact arrival cut, easing
    // to a startled stop over the last .22 seconds before the alarm.
    const elapsed = Math.max(0, seconds - 15)
    if (elapsed < 0.66) {
      const partial = Math.max(0, elapsed - 0.44)
      return sampleActor(actor, 1079 + 60 * (elapsed - (partial * partial) / 0.44), 60, {})
    }
    const u = seconds - start
    const time = base.time + (elapsed - 0.66)
    const stand = seat ? ease(-0.42, 0, u) : 1
    const fromZ = base.z + (seat ? 0.61 * stand : 0)
    const initial = seat
      ? base.feet.map((f) => ({ ...f, fx: 0.47 + 0.23 * ease(-0.62, -0.42, u) - 0.61 * stand }))
      : base.feet
    const facing = angular(base.yaw, heading, ease(seat ? -0.11 : -0.22, seat ? 0.17 : 0.09, u))
    if (u <= 0) return { ...base, time, z: fromZ, yaw: facing, feet: initial }
    const d = travelled(u)
    if (d >= path.length)
      return { ...base, ...path.at(path.length), y: upstairs ? sidewalk : base.y, visible: false }
    const root = path.at(d)
    const y = d <= entry ? base.y : d >= exit ? sidewalk : mix(base.y, sidewalk, (d - entry) / flight)
    const yaw = angular(facing, root.yaw, ease(0, 0.18, u))
    const clock = cycle(d)
    const motion = ease(0, 0.235, u)
    const phase = mix(base.phase, clock + offset, motion)
    const feet = initial.map((f, j) => {
      const q = clock + j * 0.5 - Math.floor(clock + j * 0.5)
      const contact = Math.floor(clock + j * 0.5) - j * 0.5
      const a = plant(contact),
        b = plant(contact + 1)
      const climb = a.y !== b.y
      const release = climb && contact >= 0 ? 0.286 : 0.247
      const v = clamp((q - release) / (1 - release))
      // The forward tip extends .195 m. Lift the shoe before advancing it
      // to avoid cutting the next nosing. Set it flat before loading it.
      const weight = climb ? ease(contact < 0 ? 0 : 0.17, 0.95, v) : ease(0, 1, v)
      const p = path.at(mix(a.d, b.d, weight))
      const lateral = (j ? 1 : -1) * 0.095
      const x = (p.x - root.x) / scale + Math.sin(p.yaw) * lateral
      const z = (p.z - root.z) / scale + Math.cos(p.yaw) * lateral
      const h = mix(a.y, b.y, climb ? ease(0, 0.81, v) : weight)
      const lift = Math.sin(Math.PI * v) ** 2
      // The trailing leg on the outside of a corner swings back under
      // that hip before the next plant. A straight chord would cross legs.
      const pass = ease(0, 0.2, v) * ease(1, 0.8, v)
      const transverse = mix(Math.sin(yaw) * x + Math.cos(yaw) * z, lateral, pass)
      return {
        q: phase + j * 0.5 - Math.floor(phase + j * 0.5),
        fx: mix(f.fx, Math.cos(yaw) * x - Math.sin(yaw) * z, motion),
        fz: mix(f.fz, transverse, motion),
        fy: mix(f.fy, 0.086 + (h - y) / scale + lift * (climb ? 0.218 : 0.226), motion),
        yaw: angular(f.yaw, angular(yaw, p.yaw, 1) - yaw, motion),
        pitch: mix(f.pitch, climb ? 0 : -0.43 * Math.sin(tau * v) * lift, motion),
        planted: v === 0 && motion === 1,
      }
    })
    return { ...base, x: root.x, y, z: root.z, yaw, time, feet, phase: phase - Math.floor(phase) }
  }
  return { at, runningAt: seat ? start - 0.42 : start - 0.06 }
}

const routes = people.map((_, i) => prepare(i))
export const evacuationAt = (seconds: number) => routes.map((r) => r.at(seconds))

// Crowd shadows are metre-long horizontal decals. Keep each one within
// the tread below the runner instead of hanging over the open stairwell.
function stairShadows(crowd: Crowd, poses: Walker[]) {
  const shadows = crowd.batches.find((batch) => batch.geometry.type === 'PlaneGeometry')
  if (!shadows) return
  const a = shadows.instanceMatrix.array
  for (let i = 0; i < shadows.count; i++) {
    const p = poses[shadows.userData.actors[i]]
    if (!p.visible || p.x < 21.8 || p.z < 0 || p.z >= flight) continue
    const row = Math.floor(p.z / run)
    const n = i * 16
    a[n] = 0
    a[n + 2] = -run * 0.94
    a[n + 13] = 0.14 - (row + 1) * rise + 0.016
    a[n + 14] = (row + 0.5) * run
  }
}

export function paintEvacuation(crowd: Crowd, seconds: number) {
  const poses = evacuationAt(seconds)
  // The original renderer decides whether someone sits or swings their
  // arms from its own plan. Restore every plan before the next stage.tick.
  const plans = crowd.people.slice()
  try {
    for (let i = 0; i < plans.length; i++)
      if (plans[i].flag && seconds >= routes[i].runningAt)
        crowd.people[i] = { ...plans[i], flag: undefined, route: plans[0].route }
    crowd.paint(poses)
    stairShadows(crowd, poses)
  } finally {
    for (let i = 0; i < plans.length; i++) crowd.people[i] = plans[i]
  }
}
