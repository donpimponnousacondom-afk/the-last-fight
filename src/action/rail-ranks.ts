import { Vector3 } from 'three'
import type { Performer, RelicId } from '../battle/company'
import { proportions, runPhase, samplePose, type RigPose } from '../battle/cast-motion'
import { bridge, gate, spline } from './motion'
import { arc, peak, platform, smooth, span, type Stage } from './stage'
import { flightOrigin } from './impact'
import { inkArm } from './rail-forms'

// The stair opening is just a little wider than two people side by side.
// Feed the line through it one by one. The second row draws back when
// the first scout comes hurtling back toward them, then closes the gap.
const east = spline([
  [20.609, 22.728],
  [20.914, 21.372],
  [21.121, 20.331],
  [21.748, 14.119],
  [22.347, 8.984],
  [22.781, 7.218],
  [23.162, 7.115],
  [23.648, 7.417],
  [23.887, 6.91],
  [24.076, 6.594],
  [24.383, 7.322],
  [24.604, 6.952],
  [24.975, 5.991],
])
const west = spline([
  [19.061, -18.54],
  [21.532, -9.173],
  [22.579, -3.249],
  [23.312, -1.488],
  [23.792, -0.423],
  [24.295, -0.398],
  [24.548, -0.317],
  [24.987, 1.13],
])
const racks: Partial<Record<number, RelicId>> = {
  1: 'transfer',
  4: 'third-rail',
  6: 'double-take',
  9: 'transfer',
}
const { sin, cos, PI } = Math

function charge(t: number, j: number) {
  const k = j % 5,
    right = j >= 5
  const gap = right ? 1.18 : 1.11
  const close = smooth(t, 24.273 + 0.028 * k, 24.968)
  const space = gap + (right ? 0.347 : 0.296) * (1 - close)
  const lane = right || k === 0 ? 0 : 2.537 * (1 - smooth(t, 24.576, 24.948))
  const position = right ? east(t)[0] + space * k : west(t)[0] - space * k - lane
  const x = right ? Math.min(position, 22.728) : position
  const phase = runPhase(right ? 22.728 - x : x + 18.54, 'white') + 0.083 * k
  const running = samplePose('white', 'run', phase)
  const wait = right
    ? gate(t, 22.804 + 0.064 * k, 23.128 + 0.056 * k, 24.032 + 0.023 * k, 24.494 + 0.017 * k)
    : gate(t, 23.124 + 0.076 * k, 23.509 + 0.041 * k, 24.295 + 0.017 * k, 24.578 + 0.01 * k)
  const stop = smooth(t, 24.799 + 0.016 * k, 25.012 + 0.014 * k)
  const rise = 0.185 + 0.357 * (1 + sin(t * 3.812 + j * 3.191)) * 0.5
  const nervous = gate(t, 24.043 + 0.045 * k, 24.324 + 0.064 * k, 24.412 + 0.061 * k, 24.739 + 0.039 * k)
  const brace = samplePose('white', 'brace', rise)
  const low = samplePose('white', 'land', 0.227 + 0.183 * rise)
  let pose = bridge(running, brace, Math.max(wait, stop))
  // The front rank flinches when the scout recoils into their lane.
  pose = bridge(pose, low, nervous * (right ? 1 - 0.147 * k : 0.526 - (k % 2) * 0.303))
  if (racks[j]) escort(pose, j, phase)
  return { x, phase, pose, hidden: right ? position >= 22.728 : t < 19.061 }
}

// The near bars are carried low, on the outside of each runner. Stop the
// elbow short of the next runner's bandanna even as the file compresses.
function escort(p: RigPose, j: number, phase: number) {
  const lag = sin(phase * 2 * PI + 0.17 * j)
  const arm = j === 4 ? 0 : 1
  const sign = arm ? 1 : -1
  const x = sign * (0.339 + 0.041 * lag),
    y = -0.228 - 0.095 * lag
  inkArm(p, arm, x, y, 0.143 * sign)
}

export const stationWaveSpeed = 14.42
export function railRanks(d: Stage) {
  const rows = Array.from({ length: 10 }, (_, j) => {
    const actor = d.cast('white', { remote: j % 2 === 1 })
    const id = racks[j]
    return { f: actor, prop: id ? spill(d, actor, id, j) : undefined }
  })
  return (t: number) =>
    rows.forEach(({ f, prop }, j) => {
      const side = j < 5 ? -1 : 1,
        k = j % 5
      const lane = k % 2
      const flank = side < 0 ? 1.13 - 1.11 * k : 5.991 + 1.161 * k
      const age = t - 25.02 - Math.abs(flank - 4.241) / stationWaveSpeed
      const flight = Math.max(0, age)
      const q = charge(Math.min(t, 25.017), j)
      const x0 = q.x + (flank - q.x) * smooth(t, 24.685, 25.017)
      const coast = Math.min(1.139, flight - 0.023 * (1 - Math.exp(-flight / 0.039)))
      const x = x0 + side * (7.8 + 0.525 * k) * coast * (1 - (0.5 / 1.139) * coast)
      const duration = 0.661 + 0.047 * k + 0.076 * lane
      const turn = span(flight, 0, duration)
      const flip = -side
      const fall = samplePose('white', 'fall', turn)
      const pose = bridge(q.pose, fall, smooth(flight, 0, 0.179))
      // Give each silhouette a different response to the same pressure
      // front. The track-side pair roll clear, the others skid and bounce.
      const rot =
        -side * (lane ? 2 * PI * smooth(flight, 0, duration + 0.148) : (0.242 + 0.181 * k) * arc(turn))
      const airborne = 0.364 + 0.089 * k + 0.106 * lane
      const h =
        [0.394, 1.573, 0.536, 1.746, 1.031][k] * arc(flight / airborne) +
        0.095 * arc((flight - airborne) / 0.217)
      const path = flightOrigin('white', 'fall', turn, rot, x, h, flip)
      const gain = smooth(flight, 0, 0.133) * (1 - smooth(flight, airborne + 0.028, airborne + 0.337))
      const actX = x + (path.x - x) * gain
      const z =
        9.871 + 0.347 * lane - 0.061 * (k % 3) + (lane ? 4.38 : -2.287) * smooth(flight, 0, 0.823)
      const track = lane * 1.707 * smooth(flight, 0.476, 1.164)
      d.act(
        f,
        actX,
        platform + path.y * gain - track,
        z,
        age > 0 ? 'fall' : 'run',
        age > 0 ? turn : q.phase,
        {
          face: flip,
          floor: lane && flight > 0.214 ? undefined : platform,
          roll: rot,
          visible: !q.hidden && Math.abs(x) < 23.8,
          drawing: pose,
          wear: 0.087 * smooth(t, 23.251, 24.611) + 0.697 * smooth(age, 0, 0.167),
          flash: 0.546 * peak(age, 0.031, 0.039),
        },
      )
      prop?.(t, q.phase, age)
    })
}

// Loose gear separates at the same instant the pressure ring meets the
// owner. Rotate around the centre of the drawing rather than the handle.
// The last short bounce comes to rest flat on the platform, and reverse
// seeking returns the exact same mesh to the same actor.
function spill(d: Stage, f: Performer, id: RelicId, j: number) {
  const item = f.equip(id)
  const g = item.body
  const hand = j === 4 ? 'left' : 'right'
  const socket = f.sockets[hand]
  const size = j === 6 ? 0.785 : 0.916
  const rest = charge(25.017, j)
  const k = j % 5,
    side = j < 5 ? -1 : 1
  const flank = side < 0 ? 1.13 - 1.11 * k : 5.991 + 1.161 * k
  const wrist = rest.pose.arms[hand === 'left' ? 0 : 1].wrist
    .clone()
    .multiplyScalar(proportions.white.scale)
  const z = 9.871 + 0.347 * (k % 2) - 0.061 * (k % 3)
  const at = new Vector3(flank - side * wrist.x, platform + wrist.y, z + wrist.z)
  const angle = (phase: number, height = wrist.y) => {
    // When the line flinches into a crouch the longer drawings turn out
    // above the tiles. The released drawing inherits the same bearing.
    const tip = (j === 6 ? 0.307 : j === 4 ? 0.125 : 0) * smooth(height, 0.774, 0.542)
    const slope = -0.487 + 0.138 * sin(phase * 2 * PI + 0.17 * j) + tip
    return j === 4 ? -PI - slope : slope
  }
  const start = side > 0 ? -PI - angle(rest.phase) : angle(rest.phase)
  const offset = (id === 'transfer' ? 0.29 : 0.511) * size
  const centre = at.clone().add(new Vector3(offset * cos(start), offset * sin(start), 0))
  const landing = k === 1 ? 0.457 : 0.636
  // The track-side pair skim low through the space below the runners.
  // Keep the first spinning past the relief lane before the scout lands.
  const height = j === 6 ? 0.158 : j === 9 ? 0.054 : k === 1 ? 0.184 : 0.571
  const slide = j === 6 ? 2.826 : j === 9 ? 1.751 : k === 1 ? 1.187 : 2.185
  return (t: number, phase: number, age: number) => {
    const lag = sin(phase * 2 * PI + 0.17 * j)
    if (age <= 0) {
      if (g.parent !== socket) socket.add(g)
      g.position.set(0, 0, 0)
      g.rotation.set(0, 0, 0)
      item.mount()
      f.present(hand, angle(phase, socket.position.y), 0.238 * lag, 0.293 * lag, size)
      return
    }
    if (g.parent !== d.temp) d.temp.add(g)
    item.mount(false)
    const u = span(age, 0, landing),
      v = span(age, landing, landing + 0.164)
    const spin =
      start +
      side * 2 * PI * (u + 0.076 * v) -
      start * smooth(u, 0.602, 1) -
      side * 0.076 * 2 * PI * smooth(v, 0, 1)
    const tilt = PI * 0.5 * smooth(u, 0.087, 0.738)
    const floor = platform + 0.017
    const bounce = height * arc(u) + 0.075 * arc(v)
    const travel = (u + 0.158 * v + 0.057 * smooth(age, landing + 0.164, landing + 0.31)) * slide
    g.rotation.set(tilt + (side > 0 ? PI : 0), 0, -side * spin, 'XYZ')
    g.scale.setScalar(size)
    g.position.set(
      centre.x + side * travel - offset * cos(spin),
      centre.y + (floor - centre.y) * u + bounce - offset * sin(spin) * cos(tilt),
      centre.z + u * (k === 1 ? 0.764 : -0.263) - offset * sin(spin) * sin(tilt),
    )
    item.setMotion(0.238 * lag - 0.292 * arc(u), 0.293 * lag - 0.339 * arc(u))
    item.animate(t, 0.173)
  }
}
