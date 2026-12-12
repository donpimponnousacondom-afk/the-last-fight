import { Vector3 } from 'three'
import { samplePose } from '../battle/cast-motion'
import type { Key } from '../silk/patterns'
import { aroundShoulder, inkArm } from './rival-cel'
import { bridge, gate, joint, spline } from './motion'
import type { Rival } from './rival-duel'
import { smooth } from './stage'

const { sin, cos } = Math

// There are twelve short calls and four long answers. Bend the body *into*
// each answer. The flare arrives, then the shoulder and the feet give way
// on separate drawings. Both actors and the light sample the same count.
export const meetCount = 1.726
export function reply(beat: number) {
  const index = Math.min(3, Math.floor(beat / 3))
  const count = beat - index * 3
  return {
    index,
    count,
    load: gate(count, 0, 0.398, 0.62, 1.073),
    send: gate(count, 0.696, 1.173, 1.752, 2.355),
    bend: gate(count, meetCount, 2.106, 2.208, 2.932),
    drag: gate(count, 1.892, 2.347, 2.487, 3),
  }
}

// Lean, then pairs of x/y offsets from the two shoulders and hips.
// Red recovers from the expanding ring before the exchange, folds into
// the turn, then opens again as the block rolls past. The lead draws
// the street across, spots the dropping window, catches the slack and
// gives with it before taking the weight. All offsets are in rig units.
const travel = {
  red: spline([
    [92.79, 0.453, -0.428, -0.284, 0.518, -0.174, 0.366, -0.481, -0.565, -0.407],
    [93.19, -0.224, -0.57, 0.14, 0.565, -0.163, 0.506, -0.581, -0.284, -0.338],
    [93.82, -0.521, -0.371, 0.33, 0.567, 0.125, 0.437, -0.212, -0.558, -0.452],
    [94.44, 0.085, -0.399, -0.162, 0.418, -0.376, 0.267, -0.581, -0.414, -0.229],
    [95.15, 0.496, -0.461, -0.267, 0.522, 0.061, 0.335, -0.358, -0.624, -0.436],
    [95.75, 0.39, -0.429, -0.255, 0.439, -0.087, 0.292, -0.574, -0.578, -0.306],
    [96.88, 0.655, -0.511, 0.031, 0.51, 0.069, 0.352, -0.329, -0.504, -0.533],
    [97.973, 0.463, -0.41, -0.321, 0.394, -0.066, 0.259, -0.604, -0.577, -0.332],
    [99.049, 0.547, -0.497, -0.146, 0.529, 0.081, 0.391, -0.291, -0.548, -0.536],
    [99.505, 0.139, -0.5, 0.063, 0.409, -0.22, 0.373, -0.57, -0.29, -0.441],
    [100.195, -0.271, -0.451, 0.216, 0.558, 0.045, 0.503, -0.441, -0.306, -0.655],
    [100.85, 0.429, -0.308, -0.475, 0.334, -0.296, 0.205, -0.315, -0.462, -0.413],
    [101.44, 0.773, -0.332, -0.382, 0.429, -0.211, 0.119, -0.274, -0.371, -0.259],
    [102.197, 0.37, -0.566, -0.247, 0.537, 0.156, 0.444, -0.646, -0.51, -0.398],
    [102.87, 0.603, -0.602, -0.213, 0.294, -0.417, 0.181, -0.341, -0.421, -0.259],
    [103.51, 0.293, -0.536, -0.149, 0.517, -0.178, 0.306, -0.448, -0.557, -0.492],
    [104.119, 0.095, -0.492, 0.217, 0.472, 0.137, 0.331, -0.689, -0.41, -0.511],
    [104.811, 0.468, -0.465, -0.213, 0.448, -0.171, 0.392, -0.44, -0.514, -0.358],
  ]),
  hero: spline([
    [93.46, 0, -0.243, -0.55, 0.243, -0.55, 0.221, -0.659, -0.263, -0.807],
    [94.095, -0.082, -0.373, -0.433, 0.317, -0.503, 0.221, -0.659, -0.263, -0.807],
    [94.886, 0.059, -0.531, -0.202, 0.521, -0.143, 0.221, -0.659, -0.263, -0.807],
    [95.735, 0.015, -0.393, -0.334, 0.387, -0.302, 0.221, -0.659, -0.263, -0.807],
    [96.717, -0.048, -0.485, -0.171, 0.378, -0.343, 0.221, -0.659, -0.263, -0.807],
    [97.716, 0.125, -0.349, -0.307, 0.492, -0.077, 0.221, -0.659, -0.263, -0.807],
    [98.578, -0.068, -0.476, -0.276, 0.338, -0.359, 0.221, -0.659, -0.263, -0.807],
    [99.496, 0.158, -0.577, -0.072, 0.541, -0.158, 0.213, -0.619, -0.216, -0.754],
    [100.138, 0.334, -0.446, 0.122, 0.443, -0.264, 0.427, -0.338, -0.541, -0.499],
    [100.604, 0.556, -0.522, -0.134, 0.462, -0.17, 0.239, -0.384, -0.435, -0.34],
    [100.839, 0.721, -0.52, -0.274, 0.383, -0.377, 0.168, -0.321, -0.53, -0.214],
    [101.304, 0.38, -0.544, -0.259, 0.571, 0.091, 0.491, -0.629, -0.693, -0.408],
    [102.066, 0.534, -0.569, -0.174, 0.454, -0.265, 0.293, -0.336, -0.629, -0.414],
    [102.762, 0.208, -0.381, -0.417, 0.563, 0.043, 0.346, -0.683, -0.429, -0.323],
    [103.393, 0.46, -0.536, -0.272, 0.483, 0.06, 0.36, -0.358, -0.634, -0.425],
    [103.988, 0.237, -0.453, -0.202, 0.537, 0.237, 0.415, -0.591, -0.548, -0.458],
    [104.44, 0.081, -0.562, -0.194, 0.539, 0.296, 0.363, -0.688, -0.613, -0.482],
    [104.635, 0.479, -0.452, -0.321, 0.413, -0.111, 0.232, -0.326, -0.536, -0.281],
    [104.986, 0.174, -0.508, -0.162, 0.563, 0.221, 0.347, -0.51, -0.548, -0.416],
    [105.568, 0.439, -0.557, 0.046, 0.483, -0.175, 0.424, -0.462, -0.611, -0.411],
    [106.07, 0.224, -0.476, -0.278, 0.52, 0.064, 0.411, -0.61, -0.374, -0.691],
    [106.362, 0.546, -0.501, -0.184, 0.33, -0.381, 0.278, -0.548, -0.543, -0.419],
  ]),
}

type Beat = { beat: number; side: number; q: number; accent: number }
export function airDrawing(key: Key, role: Rival, s: number, power: number, beat: Beat) {
  const hero = role === 'hero'
  const mix = hero ? gate(s, 93.49, 94.08, 106.191, 106.523) : gate(s, 92.251, 92.919, 104.164, 105.153)
  if (!mix) return
  const p = key.drawing ?? samplePose(role, key.action, key.phase, power, key.blend)
  const { index, load, send, bend, drag } = reply(beat.beat)
  const [base, lx, ly, rx, ry, fx, fy, bx, by] = travel[role](s)
  const side = index % 2 ? 1 : -1
  const sketch = samplePose(role, 'leap', 0.47)
  const lean = hero
    ? base + [0.143, -0.126, 0.196, 0.231][index] * send - 0.116 * load - 0.093 * bend
    : base + 0.246 * send - 0.18 * load - (0.286 + 0.054 * index) * bend
  const gaze =
    lean * 0.34 -
    0.083 * send +
    0.061 * drag -
    (hero ? 0.241 * gate(s, 103.3, 103.99, 104.49, 105.316) : 0)
  sketch.hip.copy(p.hip)
  const axis = new Vector3(sin(lean), cos(lean), 0)
  sketch.lean = lean
  sketch.gaze = gaze
  sketch.shoulder.copy(p.hip).addScaledVector(axis, 0.446)
  sketch.neck.copy(sketch.shoulder).addScaledVector(axis, 0.052)
  sketch.head
    .copy(sketch.neck)
    .add(new Vector3(0.038 * (1 - p.frontal) + 0.267 * sin(gaze), 0.256 * cos(gaze), 0.124 * p.frontal))
  sketch.knot.copy(sketch.neck).add(p.knot.clone().sub(p.neck))
  sketch.frontal = p.frontal
  sketch.wind = p.wind + 0.147 * bend
  sketch.updraft = p.updraft + 0.124 * drag
  sketch.lift = p.lift
  sketch.sway = p.sway
  sketch.recoil = p.recoil
  const reach = [new Vector3(lx, ly, -0.132), new Vector3(rx, ry, 0.118)]
  // As the skyline rolls overhead the outside arm reads edge on.
  // Unwind that shoulder towards the lens to preserve the silhouette.
  const roll = gate(s, 100.471, 101.106, 102.91, 103.645)
  const lead = reach[1],
    rear = reach[0]
  rear.z += 0.14 * roll
  const tilt = hero ? [-0.679, 0.478, -0.463, 0.029][index] : [-0.437, -0.721, -0.339, -0.575][index]
  const sendTo = new Vector3(0.622 * cos(tilt), 0.622 * sin(tilt), 0.102)
  if (hero) {
    const active = reach[beat.side === 1 ? 1 : 0]
    active.lerp(
      new Vector3(beat.side * 0.507, -0.284 + 0.131 * cos(Math.PI * beat.q), active.z),
      beat.accent,
    )
    lead.lerp(new Vector3(0.35, -0.284, 0.155), load)
    lead.lerp(sendTo, send)
    rear.lerp(new Vector3(-0.481, [-0.371, -0.234, 0.23, -0.33][index], -0.124), 0.88 * send)
    lead.lerp(new Vector3(0.289, -0.412, 0.124), 0.83 * bend)
    // Both palms lead the flying silk as the hero opens to camera.
    // The far wrist used to disappear beneath an entire blue count.
    rear.z += 0.231 * gate(s, 95.511, 95.997, 99.025, 99.591)
    // Let the elbow open on the two long silhouettes. The rear end
    // travels in clear space, away from the torso and raised knee.
    const carry =
      gate(beat.beat, 4.896, 5.236, 5.796, 6.162) + gate(beat.beat, 7.897, 8.236, 8.768, 9.121)
    lead.lerp(new Vector3(0.623, -0.164, 0.111), carry)
  } else {
    lead.lerp(new Vector3(0.334, -0.255, 0.187), load)
    rear.lerp(new Vector3(-0.535, 0.147 * side, -0.134), load)
    lead.lerp(sendTo, send)
    rear.lerp(new Vector3(-0.501, [-0.348, 0.252, -0.311, -0.348][index], -0.092), send)
    lead.lerp(new Vector3(0.381, -0.276, 0.149), bend)
    rear.lerp(new Vector3(-0.469, 0.199, -0.153), bend)
  }
  const legWeight = hero ? smooth(s, 99.245, 99.904) : 1
  for (const i of [0, 1]) {
    const sign = i ? 1 : -1
    const a = sketch.arms[i],
      l = sketch.legs[i],
      old = p.legs[i]
    a.start.copy(sketch.shoulder).add(p.arms[i].start.clone().sub(p.shoulder))
    if (!i) a.start.z += 0.093 * roll
    inkArm(sketch, i, aroundShoulder(reach[i]))
    l.socket.copy(old.socket)
    const offset = i
      ? new Vector3(bx, by + 0.152 * drag - 0.103 * send, 0.129)
      : new Vector3(fx, fy + 0.124 * load - 0.122 * drag, -0.14)
    offset.clampLength(0, 0.88)
    l.ankle.copy(old.ankle).lerp(offset.add(l.socket), legWeight)
    const pole = new Vector3(1, 0.145, sign * 0.453).add(l.socket)
    l.knee = joint(l.socket, l.ankle, old.knee.clone().lerp(pole, legWeight), 0.45)
    const pitch = i ? -1.087 - 0.28 * send : -0.339 - 0.35 * drag
    const toe = new Vector3(0.125 * cos(pitch), 0.125 * sin(pitch), 0)
    l.toe.copy(old.toe).sub(old.ankle).lerp(toe, legWeight).add(l.ankle)
  }
  key.drawing = bridge(p, sketch, mix)
}
