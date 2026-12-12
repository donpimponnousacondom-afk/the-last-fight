import { Vector3 } from 'three'
import { ease, runPhase, samplePose, type Action, type Blend, type Role } from '../battle/cast-motion'
import { bridge } from './motion'
import { release, stopZ, turnStart } from './orbit'
import { road, span, type Stage } from './stage'

const { sin, cos, hypot, PI, max, min } = Math

// Locked drawings in world space. Angle is measured from the front edge of
// the block towards +X. Air marks give chest heights. Street entrances give
// starting X, Z relative to stopZ and a launch delay in seconds.
// Vary the silhouettes at neighbouring depths, leaving a hollow for the dolly
// below the near arch, above the far row, then between the two low skaters.
type Mark = [
  colour: 'blue' | 'yellow' | 'white',
  degrees: number,
  radius: number,
  entry: number | [x: number, z: number, delay: number],
  action: Action,
  key: number,
  bank: number,
  cant: number,
  scale: number,
  current?: [kind: 'gust' | 'drift', x: number, y: number, z: number],
]
const marks: Mark[] = [
  // The captain dives through the light on the right. The nearest bodies
  // hang just beyond the hero, broken up by white ties and amber pennants.
  ['blue', 101, 2.78, 3.54, 'snap', 0.444, -0.73, 0.19, 1.304],
  ['yellow', 124, 2.28, [7.121, -0.832, 0.039], 'skid', 0.548, 0, -0.32, 0.93],
  ['blue', 156, 2.48, [5.812, -2.262, 0.18], 'snap', 0.442, 0, 0.402, 0.989],
  [
    'white',
    185,
    2.63,
    [-7.643, -3.019, 0.333],
    'surge',
    0.547,
    0,
    -0.42,
    0.917,
    ['gust', 0, 1.064, 0.225],
  ],
  [
    'blue',
    219,
    2.21,
    [-5.973, -3.39, 0.21],
    'brace',
    0.423,
    0,
    0.362,
    0.92,
    ['drift', 1.47, 3.456, 2.55],
  ],
  ['white', 249, 2.32, 3.53, 'spin', 0.396, -0.593, -0.244, 0.862, ['gust', 0.135, 0.19, 0.083]],
  ['yellow', 280, 2.45, 3.04, 'leap', 0.442, -0.692, 0.24, 0.848],
  ['blue', 311, 2.65, 3.12, 'snap', 0.435, -0.659, 0.295, 0.953],
  ['white', 356, 2.36, 3.14, 'leap', 0.451, -0.733, -0.487, 0.851],
  ['blue', 48, 2.42, 3.17, 'surge', 0.491, -0.61, -0.273, 0.961],
  ['yellow', 69, 2.43, [6.786, 3.12, 0.539], 'skid', 0.407, 0, 0.254, 0.793, ['gust', 0, 0.147, 0.328]],
  ['white', 267, 2.39, [-8.673, 1.147, 0.052], 'skid', 0.473, 0, -0.267, 0.793],
  // Alternating floor level and roofline. The reverse side must read as a
  // different composition when the camera comes around behind the lead.
  ['blue', 289, 5.15, 1.88, 'run', 0.394, -0.343, 0.391, 0.951],
  ['white', 317, 3.97, 4.27, 'leap', 0.389, -0.714, -0.352, 0.803],
  ['blue', 11, 3.82, 4.11, 'spin', 0.382, -0.424, 0.162, 0.91],
  ['yellow', 40, 4.126, 2.97, 'run', 0.685, -0.408, -0.312, 0.832],
  ['blue', 75, 4.087, 4.12, 'leap', 0.541, -0.496, 0.184, 0.96],
  ['white', 110, 3.493, [8.878, -1.286, 0.258], 'skid', 0.483, 0, -0.54, 0.895],
  ['blue', 136, 3.973, [7.383, -2.886, 0.42], 'surge', 0.51, 0, -0.32, 1.017],
  ['yellow', 156, 3.637, [9.166, -3.862, 0.64], 'run', 0.417, 0, -0.248, 0.941],
  [
    'blue',
    179,
    3.91,
    [6.353, -4.169, 0.145],
    'dodge',
    0.426,
    0,
    0.323,
    0.926,
    ['gust', 0.817, -0.021, 0],
  ],
  ['white', 199, 3.743, 1.511, 'leap', 0.509, -0.411, -0.31, 0.875, ['gust', 0.082, -0.844, -1.095]],
  [
    'blue',
    231,
    3.84,
    [-9.183, -3.111, 0.691],
    'snap',
    0.47,
    0,
    -0.364,
    0.921,
    ['drift', -3.065, -2.059, 0.55],
  ],
  ['blue', 258, 4.33, 4.206, 'leap', 0.368, -0.323, 0.19, 0.922],
  // Loose outer ranks give the release a third, noticeably later beat.
  ['blue', 304, 6.69, 3.42, 'surge', 0.49, -0.585, 0.44, 0.966],
  ['blue', 345, 6.22, 4.852, 'leap', 0.455, -0.571, 0.226, 0.875],
  ['yellow', 31, 7.25, 4.36, 'spin', 0.515, -0.32, -0.428, 0.939],
  ['blue', 66, 7.3, 2.35, 'leap', 0.579, -0.331, 0.205, 0.983, ['gust', -0.306, 0.112, 0.386]],
  // The wrist in this drawing crosses the near plane of the composition
  // on the first quarter turn. The torso stays beyond the travelling camera.
  ['blue', 91, 4.598, 2.895, 'snap', 0.468, -1.35, 0.16, 0.979],
  ['yellow', 116, 6.66, 2.27, 'surge', 0.421, -0.351, 0.404, 0.895],
  // Keep the outside capes clear of the cornice and the hanging sign
  // on either side of the seal during the final metre of the push-in.
  ['blue', 143.6, 4.38, 2.5, 'snap', 0.462, -0.84, -0.49, 0.859],
  ['white', 168, 5.33, 5.49, 'spin', 0.558, -0.452, -0.273, 0.947],
  ['blue', 203, 4.18, 2.3, 'run', 0.566, -0.45, -0.62, 0.821, ['gust', -0.057, -0.64, -1.088]],
  ['blue', 230, 6.42, 3.55, 'leap', 0.506, -0.598, 0.284, 1.043, ['gust', -0.532, 0.396, -0.017]],
  ['blue', 252, 7.21, 2.82, 'run', 0.712, -0.205, -0.372, 0.9],
  ['blue', 278, 6.77, 3.974, 'spin', 0.335, -0.284, 0.387, 0.981],
]

// Integral of a smoothstep rate. The blast travels at 13 m/s, but a body
// it has reached hangs for a fraction of a second before time opens up.
function ramp(x: number, width: number) {
  const u = span(x, 0, width)
  return width * u * u * u * (1 - 0.5 * u) + max(0, x - width)
}

// The rear elbow bends in opposite directions in the running, sliding
// and tumbling drawings. A linear blend sent the joint across the full
// hinge circle in one exposure. Guide the bend through the outside of the
// turn while leaving the shoulders, wrists and planted shoes untouched.
const slideElbow = new Vector3(-0.031, 0.017, -0.019)
const foldKnee = new Vector3(0.004, 0.025, 0.121)
const rollElbow = new Vector3(0.01, -0.076, 0.054)
function foldingPose(
  role: Role,
  action: Action,
  phase: number,
  blend: Blend | undefined,
  t: number,
  x0: number,
  height: number,
) {
  if (!blend || blend.weight <= 0 || blend.weight >= 1) return
  const slide = action === 'skid' && blend.action === 'run'
  const tumble =
    height > 0 && role === 'yellow' && action === 'run' && blend.action === 'fall' && t < release + 1.987
  if (!slide && !tumble) return
  const a = samplePose(role, action, phase)
  const b = samplePose(role, blend.action, blend.phase)
  const w = blend.weight
  const bend = (4 * w * (1 - w)) ** 2 * (slide ? 1 : 1 - ease(release + 1.57, release + 1.987, t))
  // Bridge resolves both links again at their exact original lengths.
  for (const p of [a, b]) {
    // The skater approaching from the left tucks the far leg instead.
    if (slide && x0 < 0) p.legs[0].knee.addScaledVector(foldKnee, bend)
    else p.arms[0].elbow.addScaledVector(slide ? slideElbow : rollElbow, bend)
  }
  return bridge(a, b, w)
}

export function encircle(d: Stage): (t: number, angle: number, distance: number) => void {
  const group = marks.map(
    ([role, bearing, radius, entry, action, key, bank, cant, scale, current], i) => {
      const actor = d.cast(role, {
        remote: role === 'white',
        equips:
          i === 2
            ? ['stillwater']
            : i === 7
              ? ['afterimage']
              : i === 17
                ? ['transfer']
                : i === 23
                  ? ['blue-hour']
                  : i === 15
                    ? ['express']
                    : [],
      })
      const captain = i === 0
      const pass = i === 28
      const home = role === 'white' ? d.b.chorus : d.b.actors
      actor.body.name = captain ? 'Echo captain' : 'Orbit ' + (i + 1) + ' · ' + role
      const a = (bearing * PI) / 180
      const s = i % 2 ? 1 : -1
      const seed = i * 2.39996323 + 0.236
      const far = radius + 5.61 + 2.344 * (1 + sin(seed))
      const height = typeof entry === 'number' ? entry : 0
      // Descend on the street side of the iron canopy by the bakery.
      const overDeck = i === 21 || i === 32
      const [x0, z0, start] =
        typeof entry === 'number'
          ? [
              overDeck ? -0.797 * far : sin(a) * far + cos(a) * s * 2.87,
              overDeck ? -0.127 - 0.573 * s : cos(a) * (radius + 3.16) - sin(a) * s * 1.52,
              0.452 * (1 + cos(3.43 * seed)),
            ]
          : entry
      const speed = captain ? 17.42 : 17.329 + 2.842 * sin(1.715 * seed)
      const arc = captain ? 8.451 : 9.286 + 2.278 * cos(2.91 * seed)
      const releaseAt = release + radius / 13
      const target = a + (captain ? 0.126 : 0.163 * sin(1.144 * seed))
      return {
        actor,
        home,
        captain,
        pass,
        radius,
        height,
        action,
        key,
        bank,
        cant,
        scale,
        a,
        s,
        seed,
        x0,
        z0,
        start,
        speed,
        arc,
        releaseAt,
        target,
        current,
      }
    },
  )
  const pivot = new Vector3()
  return (t, angle, distance) => {
    const hold = ease(2.6, release, t)
    const away = max(0, t - release)
    const accelerate = 0.164 * ramp(away - 0.834, 0.542) + 0.692 * ramp(away - 1.602, 0.783)
    const clock = min(t, 2.23) + 0.37 * (1 - (1 - span(t, 2.23, 2.6)) ** 2) * 0.5 + 0.326 * hold
    const vx = sin(angle),
      vz = cos(angle)
    // Keep the orbit cast out of the street composition until the camera
    // has climbed to the catwalk. The lens is above the staging lanes
    // here, so all entries are motivated by the dive back to street level.
    if (t < -2.104) {
      for (const { actor } of group) actor.body.visible = false
      return
    }
    for (const p of group) {
      const {
        actor,
        home,
        captain,
        pass,
        radius,
        height,
        action,
        key,
        bank,
        cant,
        scale,
        a,
        s,
        seed,
        x0,
        z0,
        start,
        speed,
        arc,
        releaseAt,
        target,
      } = p
      const age = max(0, t - releaseAt)
      const flight = 0.093 * age + accelerate
      const beat = span(t, start, 2.574 + 0.021 * sin(seed))
      // Constant travel through the middle of the approach. Round only
      // the last few frames to preserve the sense of an interrupted rush.
      const arrival = (beat - ramp(beat - 0.768, 0.232)) / 0.884
      const loose = 1 - arrival
      const breath = sin(PI * hold)
      const bend = a + s * (0.039 * (1 - hold) + 0.013 * breath)
      const r = radius + (0.223 + 0.072 * sin(seed)) * (1 - hold)
      // Enter from beyond the banks of taxis. The same paths are already
      // visible as the hero falls past the fourth storey.
      const inbound = Math.max(0, start - t)
      // Keep the ground rank in the gap between the cabs and coach while
      // the airborne rank dives in from beyond the roofs.
      const runway = height
        ? inbound * 5.916
        : min(inbound * 3.088, max(0, (x0 < 0 ? 9.183 : z0 > 2 ? 11.146 : 12.693) - Math.abs(x0)))
      let x =
        x0 * loose + sin(bend) * r * arrival + sin(target) * speed * flight + Math.sign(x0) * runway
      let z = z0 * loose + cos(bend) * r * arrival + cos(target) * speed * flight
      // Stay in the clear lanes beside the two banks of cabs. Only cut
      // in after the lead foot has passed the end of the nearest hood.
      if (!height && t < 2.6) z += (z0 - z) * ease(3.21, 4.76, Math.abs(x)) * (1 - ease(2.139, 2.573, t))
      // Split the rear rank above and below the falling canopy. The front
      // lip sweeps down between two neighbours. The lingering pressure
      // carries two more along the storefront before the arc opens out.
      let heave = 0
      if (p.current && age > 0) {
        const [kind, dx, dy, dz] = p.current
        const u = min(1, age / 0.415)
        const drift =
          kind === 'drift'
            ? flight * (1 - ease(0.536, 1.312, flight))
            : u * (1 + u * (1 - u)) * (1 - ease(1.1, 2.18, age))
        x += dx * drift
        z += dz * drift
        heave = dy * drift
      }
      const side = x * vz - z * vx,
        front = x * vx + z * vz
      let yaw =
        PI * 0.5 +
        bend +
        cant +
        0.089 * s * breath +
        (captain ? 0.365 : s * (0.88 + 0.544 * cos(seed))) * flight
      const flare = ease(0, 0.044, age) * (1 - ease(0.048, 0.179, age))
      const stagger = 0.251 + 0.103 * cos(seed)
      let pose =
        action === 'run'
          ? key - 2.612 * loose - 0.086 * (1 - hold) + flight * 1.31
          : key * (0.101 + 0.899 * ease(0.119, 0.996, beat)) -
            0.038 * (1 - hold) +
            (captain ? 0.261 : min(0.409, 0.923 - key)) * ease(0, 0.899, flight)
      // Feet work backwards from each runner's own stopping point. Turning
      // the entire ground rank in towards the hero for the *whole* run
      // made their steps track sideways across the wet pavement.
      let blend: Blend | undefined
      if (t < 2.6) {
        const finish = p === group[2] ? 0.982 : 2.328 + 0.18 * sin(2.16 * seed)
        const weight = 1 - ease(finish - (height ? 0.971 : 0.567), finish, t)
        if (!height) {
          const left = sin(bend) * r - x,
            depth = cos(bend) * r - z
          const stride = runPhase(-hypot(left, depth), actor.role, scale)
          if (action === 'run') pose = key - 0.086 + stride
          if (weight > 0) {
            const facing = Math.atan2(-depth * ease(4.37, 2.77, Math.abs(x)), left)
            yaw += Math.atan2(sin(facing - yaw), cos(facing - yaw)) * weight
            if (action !== 'run') blend = { action: 'run', phase: 0.108 * sin(seed) + stride, weight }
          }
        } else if (weight > 0 && action !== 'spin') {
          // A hanging silhouette should still have a leading knee, trailing
          // foot and changing line of action as it rolls over the cars.
          blend = { action: 'leap', phase: 0.297 + 0.079 * sin(seed) + 0.326 * arrival, weight }
        }
      } else if (flight > 0) {
        // The chest takes the wave first. Let hands and feet catch up at
        // different rates before the whole figure goes into free rotation.
        const slack = ease(0.009, 0.186 + 0.056 * cos(seed), flight)
        if (slack > 0)
          blend = {
            action: sin(seed) > 0.356 ? 'rebound' : 'fall',
            phase: 0.214 + 0.349 * ease(0.018, 0.824 + 0.215 * sin(seed), flight),
            weight: slack * (0.832 + 0.123 * sin(seed)),
          }
      }
      const tumble = captain ? 0.334 : s * (2.13 + 0.721 * cos(seed) + 0.167 * sin(3 * seed))
      const roll =
        bank * (0.61 + 0.39 * arrival) + 0.077 * breath * s * (height ? 1 : 0) + tumble * flight
      const pitch =
        (height ? 0.14 * sin(seed + 0.77 * hold) : 0) + (captain ? -0.247 : 0.853 * sin(seed)) * flight
      const ascent = height
        ? height +
          loose * (1.97 + 0.755 * cos(seed)) +
          1.659 * sin(PI * arrival) +
          0.112 * breath * sin(seed)
        : 0
      const rise = arc * flight - 4.905 * flight * flight
      const altitude = ascent + rise + heave + (height ? inbound * 3.863 : 0)
      const floor = height === 0 && Math.abs(x) < 23.8 && z > -3.12 && z < 3.36 ? road : undefined
      const offstage = hypot(x, z) > 43 && altitude < -3
      // Only the passing wrist crosses the hero. Change layers out of
      // frame, while the parent body is still off to the side of the lens.
      const near = pass && t < release && front > 0.81 * distance && Math.abs(side) < 3.06
      const layer = near ? d.b.foreground : home
      if (actor.body.parent !== layer) layer.add(actor.body)
      d.animate(turnStart + clock + seed * 0.317 + flight)
      d.act(actor, x, road + altitude, stopZ + z, action, pose, {
        scale,
        blend,
        drawing: foldingPose(actor.role, action, pose, blend, t, x0, height),
        turn: yaw,
        roll,
        pitch,
        wear: captain ? 0 : stagger * ease(0, 0.283, age),
        flash: flare * 0.872,
        visible: !offstage,
        floor,
      })
      if (offstage) continue
      // Rotate about the chest rather than swinging the whole silhouette
      // around the feet. Grounded drawings retain their exact foot contacts.
      pivot.copy(actor.sockets.core.position).multiplyScalar(scale)
      if (!height) actor.body.position.y += pivot.y
      actor.body.position.sub(pivot.applyQuaternion(actor.body.quaternion))
      if (p === group[2])
        actor.present?.(
          'right',
          0.588 +
            0.737 * ease(0.617, 0.983, t) -
            1.141 * ease(1.009, 1.394, t) +
            0.547 * ease(1.4, 1.869, t) +
            0.463 * ease(0.033, 0.367, flight),
          0,
          0,
          0.97,
        )
      actor.body.updateMatrixWorld(true)
    }
    d.animate(turnStart + t)
  }
}
