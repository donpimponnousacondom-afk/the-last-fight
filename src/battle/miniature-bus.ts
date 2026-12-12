import {
  Box3,
  Color,
  DoubleSide,
  ExtrudeGeometry,
  Matrix4,
  MeshBasicMaterial,
  Shape,
  Vector3,
} from 'three'
import { Workshop, group, clamp, ease, pi, type Miniature, type Part, type V3 } from './miniature-kit'
import { skinBus } from './bus-skin'
import { wetEnamel } from './bus-enamel'
import { crackedGlass, readPanes } from './bus-glass'
import { makeFall } from './bus-debris'

// A hand-set five-column destination board. It stays vector sharp in a close
// shot, runs without font loading or a canvas, and can be read from either side.
const letters: Record<string, number[]> = {
  ' ': [0, 0, 0],
  '•': [0x08, 0x1c, 0x1c, 0x08],
  M: [127, 2, 12, 2, 127],
  '6': [62, 73, 73, 73, 49],
  S: [70, 73, 73, 73, 49],
  P: [127, 9, 9, 9, 6],
  R: [127, 9, 25, 41, 70],
  I: [65, 127, 65],
  N: [127, 2, 12, 16, 127],
  G: [62, 65, 73, 73, 121],
  T: [1, 1, 127, 1, 1],
}
function board(
  part: Part,
  kit: Workshop,
  text: string,
  x: number,
  y: number,
  z: number,
  width: number,
  turn = 0,
) {
  const columns = Array.from(text).flatMap((c) => [...letters[c], 0])
  const dot = width / (columns.length - 1)
  columns.forEach((v, i) => {
    const u = (i - (columns.length - 2) * 0.5) * dot
    for (let j = 0; j < 7; j++)
      if (v & (1 << j)) {
        part.pane(
          x + u * Math.cos(turn),
          y + (3 - j) * dot,
          z - u * Math.sin(turn),
          dot * 0.81,
          dot * 0.83,
          0xffbb4a,
          kit.lit,
          [0, turn, 0],
        )
      }
  })
}

const cream = 0xf3eddd,
  trim = 0xb9c5c6,
  navy = 0x143563,
  blue = 0x1f5590
const seal = 0x101822,
  steel = 0x617687,
  onyx = 0x090e18,
  signal = 0xe55527
const axles = [-3.23, 3.02]
const tyreRadius = 0.477
const wheelHeight = 0.478
const cabinSide = 1.18
const sides = [1, -1] as const

type Landing = {
  position: V3
  angles: V3
  delay: number
  duration: number
  hop: number
  drift?: number
}
// The pickup is staged in normalized shot time. Each piece peels away on
// its own delayed arc and ends with its lowest corner on the tabletop.
function animatePanel(part: Part, landing: Landing) {
  const node = part.node
  // All panel art is authored in a common bus-local coordinate system.
  const localBounds = new Box3().setFromObject(node)
  const center = localBounds.getCenter(new Vector3())
  const half = localBounds.getSize(new Vector3()).multiplyScalar(0.5)
  for (const mesh of node.children) mesh.position.sub(center)
  const target = new Vector3(...landing.position)
  const matrix = new Matrix4()
  return (t: number) => {
    const u = ease(t, landing.delay, Math.min(1, landing.delay + landing.duration))
    const [a, b, c] = landing.angles
    node.rotation.set(a * u, b * u, c * u, 'YXZ')
    const m = matrix.makeRotationFromEuler(node.rotation).elements
    const support = Math.abs(m[1]) * half.x + Math.abs(m[5]) * half.y + Math.abs(m[9]) * half.z
    const pop = 4 * u * (1 - u) * landing.hop
    node.position.lerpVectors(center, target, u)
    node.position.x += (landing.drift ?? 0) * 4 * u * (1 - u)
    node.position.y = support + Math.max(0, center.y - half.y) * (1 - u) + target.y * u + pop
  }
}

function wheel(part: Part, x: number, side: number) {
  const z = side * 1.065,
    y = wheelHeight
  part.disk(x, y, z, tyreRadius, 0.225, 0x161b22, undefined, 'z', 44)
  for (const offset of [-0.096, 0.096]) part.hoop(x, y, z + side * offset, 0.437, 0.035, 0x12161a)
  part.disk(x, y, z, 0.306, 0.255, trim, undefined, 'z', 40)
  const face = z + side * 0.133
  part.hoop(x, y, face, 0.278, 0.018, steel)
  part.disk(x, y, face, 0.228, 0.027, steel, undefined, 'z', 28)
  part.disk(x, y, face + side * 0.013, 0.136, 0.045, trim)
  part.disk(x, y, face + side * 0.035, 0.099, 0.022, 0x334355)
  part.disk(x, y, face + side * 0.047, 0.074, 0.006, steel)
  for (let i = 0; i < 8; i++) {
    const a = (i * pi) / 4
    part.disk(
      x + 0.186 * Math.cos(a),
      y + 0.186 * Math.sin(a),
      face + side * 0.016,
      0.037,
      0.009,
      onyx,
      undefined,
      'z',
      12,
    )
    part.disk(
      x + 0.113 * Math.cos(a),
      y + 0.113 * Math.sin(a),
      face + side * 0.036,
      0.013,
      0.012,
      navy,
      undefined,
      'z',
      6,
    )
  }
}

function passengerBay(
  part: Part,
  k: Workshop,
  glass: MeshBasicMaterial,
  x: number,
  w: number,
  side: number,
) {
  const z = side * cabinSide
  const bottom = 1.267,
    top = 2.57
  for (const x1 of [x - w / 2 + 0.033, x + w / 2 - 0.033]) {
    part.box(x1, 1.92, z, 0.066, 1.34, 0.067, seal)
    part.box(x1, 1.92, z + side * 0.036, 0.021, 1.311, 0.008, 0x26374a)
  }
  // Smoked glazing, transom and the narrow reflected shop lights.
  part.box(x, top - 0.037, z, w, 0.074, 0.066, seal)
  part.box(x, bottom + 0.042, z, w, 0.085, 0.066, seal)
  part.pane(x, 1.923, z, w - 0.117, 1.165, [0x0d1523, 0x344961], glass)
  part.box(x, 2.214, z, w - 0.1, 0.037, 0.043, seal)
  part.box(x, 2.207, z + side * 0.023, w - 0.14, 0.008, 0.004, 0x728090)
  part.box(x, 1.318, z + side * 0.027, w - 0.132, 0.015, 0.006, steel)
  part.box(x - 0.08 * w, 2.419, z + side * 0.012, w * 0.7, 0.012, 0.008, 0x445667)
  part.box(x + w * 0.29, 2.249, z + side * 0.019, 0.117, 0.039, 0.018, 0x53616b)
  // Warm interior edge, kept behind the smoked pane.
  part.box(x, 2.467, z - side * 0.098, w - 0.142, 0.033, 0.036, 0xffdda1, 0, k.lit)
}

type DoorAction = (open: number) => void
function door(
  part: Part,
  k: Workshop,
  glass: MeshBasicMaterial,
  x: number,
  w: number,
  leaves: DoorAction[],
) {
  const z = cabinSide
  part.box(x, 0.344, z - 0.048, w, 0.111, 0.156, seal)
  part.box(x, 0.388, z + 0.026, w, 0.032, 0.011, 0xe7b545)
  for (const s of sides) {
    const jamb = x + s * w * 0.5
    const hinge = group(part.node, 'Door hinge', jamb, 0, z)
    const leaf = k.part(s === 1 ? 'Forward door leaf' : 'Aft door leaf', hinge, -jamb, 0, -z)
    leaves.push((open) => {
      hinge.rotation.set(0, -s * open * 0.5 * pi, 0)
    })
    const u = x + s * w * 0.25
    const v = w * 0.5
    for (const off of [-v / 2 + 0.026, v / 2 - 0.026])
      leaf.box(u + off, 1.49, z, 0.052, 2.207, 0.075, seal)
    leaf.box(u, 0.492, z, v, 0.187, 0.079, 0x172334)
    leaf.box(u, 0.562, z + 0.047, v - 0.028, 0.02, 0.012, trim)
    leaf.pane(u, 1.526, z, v - 0.092, 1.908, [0x121f32, 0x203047], glass)
    leaf.box(u, 2.517, z, v, 0.111, 0.073, seal)
    leaf.box(u, 1.323, z, v, 0.072, 0.077, seal)
    leaf.box(u, 1.324, z + 0.044, v - 0.061, 0.036, 0.009, 0xe7b545)
    leaf.box(u, 1.551, z + 0.02, 0.145, 0.096, 0.018, cream)
    leaf.box(u, 1.551, z + 0.032, 0.125, 0.027, 0.009, signal)
    leaf.stroke(
      [
        [u + 0.096 * s, 1.55, z - 0.019],
        [u + 0.096 * s, 1.188, z - 0.136],
        [u + 0.096 * s, 0.707, z - 0.13],
      ],
      0.018,
      0xffb335,
      k.lit,
    )
  }
}

function skirt(part: Part, x0: number, x1: number, side: number, axle?: number) {
  const z = side * cabinSide,
    w = x1 - x0,
    mid = (x0 + x1) / 2
  if (axle === undefined) part.box(mid, 0.811, z, w, 0.955, 0.064, cream)
  else {
    const sweep = new Shape()
    sweep.moveTo(x0, 0.34)
    sweep.lineTo(axle - 0.566, 0.34)
    sweep.lineTo(axle - 0.566, wheelHeight)
    sweep.absarc(axle, wheelHeight, 0.566, pi, 0, true)
    sweep.lineTo(axle + 0.566, 0.34)
    sweep.lineTo(x1, 0.34)
    sweep.lineTo(x1, 1.29)
    sweep.lineTo(x0, 1.29)
    sweep.closePath()
    part.add(
      new ExtrudeGeometry(sweep, { depth: 0.052, bevelEnabled: false, curveSegments: 18 }),
      0,
      0,
      z - 0.026,
      cream,
    )
    part.hoop(axle, wheelHeight, z + side * 0.022, 0.563, 0.036, seal, undefined, undefined, pi)
    for (const s of sides) part.box(axle + s * 0.563, 0.409, z + side * 0.025, 0.06, 0.148, 0.053, seal)
  }
  part.box(mid, 1.163, z + side * 0.036, w, 0.188, 0.012, navy)
  part.box(mid, 1.048, z + side * 0.035, w, 0.029, 0.012, blue)
  for (const x of [x0 + 0.006, x1 - 0.006])
    part.box(x, 0.803, z + side * 0.035, 0.009, 0.899, 0.012, steel)
  const strips =
    axle === undefined
      ? [[x0, w]]
      : [
          [x0, axle - 0.58 - x0],
          [axle + 0.58, x1 - (axle + 0.58)],
        ]
  for (const [x, width] of strips) {
    part.box(x + width / 2, 0.364, z + side * 0.035, width, 0.079, 0.014, navy)
    part.box(x + width / 2, 0.415, z + side * 0.037, width, 0.015, 0.015, steel)
    if (width > 0.44) {
      part.box(x + width * 0.5, 0.92, z + side * 0.038, 0.122, 0.039, 0.018, steel)
      part.box(x + width * 0.5, 0.917, z + side * 0.049, 0.09, 0.015, 0.008, seal)
    }
  }
}

function sidePanel(
  part: Part,
  k: Workshop,
  glass: MeshBasicMaterial,
  hazard: MeshBasicMaterial,
  front: boolean,
  side: number,
  leaves: DoorAction[],
) {
  const z = cabinSide * side
  const x0 = front ? 0.41 : -5.192,
    x1 = front ? 5.192 : 0.41
  const width = x1 - x0,
    mid = (x0 + x1) / 2
  part.box(mid, 2.697, z, width, 0.29, 0.068, cream)
  part.box(mid, 2.802, z + side * 0.031, width, 0.041, 0.018, navy)
  part.box(mid, 2.577, z + side * 0.037, width, 0.017, 0.013, trim)
  const strips = front ? [0.41, 1.746, 2.857, 3.94, 5.192] : [-5.192, -4.361, -3.02, -1.725, -0.54, 0.41]
  for (let i = 0; i < strips.length - 1; i++) {
    const a = strips[i],
      b = strips[i + 1]
    if (side === 1 && i === 3) door(part, k, glass, (a + b) * 0.5, b - a, leaves)
    else if (!front && !i) {
      part.box((a + b) * 0.5, 1.922, z, b - a, 1.313, 0.064, navy)
      for (let j = 0; j < 20; j++)
        part.box(
          (a + b) * 0.5,
          1.352 + j * 0.058,
          z + side * 0.036,
          b - a - 0.103,
          0.026,
          0.028,
          0x142230,
        )
    } else passengerBay(part, k, glass, (a + b) * 0.5, b - a, side)
  }
  if (front) {
    skirt(part, 0.41, 1.75, side)
    skirt(part, 1.75, 3.94, side, axles[1])
    if (side < 0) skirt(part, 3.94, 5.192, side)
    part.box(4.1, 2.69, z + side * 0.044, 1.646, 0.205, 0.034, onyx, 0.015)
    board(part, k, 'M6 • SPRING ST', 4.1, 2.69, z + side * 0.063, 1.48, side > 0 ? 0 : pi)
  } else {
    skirt(part, -5.192, -4.361, side)
    skirt(part, -4.361, -1.725, side, axles[0])
    if (side < 0) skirt(part, -1.725, -0.54, side)
    skirt(part, -0.54, 0.41, side)
    for (let j = 0; j < 7; j++)
      part.box(-4.768, 0.517 + j * 0.062, z + side * 0.04, 0.664, 0.033, 0.03, steel)
    part.disk(-0.066, 0.74, z + side * 0.041, 0.188, 0.016, blue)
    // Original transit badge, a pair of white service stripes on a blue coin.
    for (const d of [-1, 1])
      part.box(
        -0.066 + d * 0.052,
        0.74,
        z + side * 0.052,
        0.044,
        0.213,
        0.008,
        cream,
        0,
        k.lit,
        [0, 0, -0.55],
      )
  }
  const edge = front ? 3.77 : -5.01
  part.box(edge, 0.66, z + side * 0.043, 0.136, 0.066, 0.028, 0xffffff, 0.01, hazard)
  for (const x of [mid - 1.08, mid + 1.07])
    part.box(x, 2.802, z + side * 0.045, 0.096, 0.05, 0.024, 0xff8c32, 0.008, k.lit)
}

function endCap(part: Part, k: Workshop, hazard: MeshBasicMaterial, front: boolean, blade?: Part) {
  const s = front ? 1 : -1
  part.box(5.176 * s, 0.81, 0, 0.186, 0.948, 2.391, cream, 0.079)
  part.box(5.237 * s, 0.361, 0, 0.215, 0.19, 2.439, seal, 0.061)
  part.box(5.33 * s, 0.417, 0, 0.021, 0.029, 2.206, steel)
  part.box(5.278 * s, 1.167, 0, 0.027, 0.184, 2.377, navy, 0.013)
  part.box(5.28 * s, 0.984, 0, 0.043, 0.045, 2.306, blue)
  part.box(5.277 * s, 0.597, 0, 0.054, 0.184, 0.396, seal, 0.017)
  part.box(5.309 * s, 0.597, 0, 0.02, 0.134, 0.355, 0xffc766, 0.007, k.lit)
  for (const side of sides) {
    const z = 0.874 * side
    part.box(5.241 * s, 0.772, z, 0.129, 0.333, 0.529, seal, 0.047)
    part.box(5.309 * s, 0.818, z, 0.052, 0.161, 0.417, front ? 0xffedc4 : 0xee3124, 0.022, k.lit)
    part.box(5.311 * s, 0.676, z, 0.049, 0.079, 0.374, 0xffffff, 0.017, hazard)
  }
  if (front) {
    part.box(5.174, 1.906, 0, 0.098, 1.319, 2.393, seal, 0.041)
    for (const side of sides) {
      const z = 0.566 * side
      part.box(5.226, 1.897, z, 0.026, 1.197, 1.078, [0x101e2c, 0x40516a], 0.011, k.lit)
      part.box(5.246, 2.426, z, 0.014, 0.032, 0.891, 0x526576)
      const wiper = side > 0 && blade ? blade : part
      wiper.stroke(
        [
          [5.254, 1.307, z + 0.217],
          [5.265, 1.58, z - 0.135],
        ],
        0.016,
        seal,
      )
      wiper.stroke(
        [
          [5.273, 1.408, z - 0.427],
          [5.273, 1.75, z + 0.197],
        ],
        0.019,
        onyx,
      )
      part.stroke(
        [
          [5.077, 2.496, side * 1.187],
          [5.169, 2.465, side * 1.372],
          [5.181, 2.305, side * 1.394],
        ],
        0.024,
        seal,
      )
      part.box(5.17, 2.141, side * 1.394, 0.108, 0.392, 0.189, seal, 0.041)
      part.box(5.114, 2.154, side * 1.394, 0.019, 0.329, 0.152, steel, 0.008)
    }
    part.box(5.18, 2.699, 0, 0.113, 0.335, 2.388, seal, 0.047)
    board(part, k, 'M6 • SPRING ST', 5.242, 2.68, 0, 2.029, pi / 2)
  } else {
    part.box(-5.176, 2.05, 0, 0.161, 1.656, 2.402, cream, 0.061)
    part.box(-5.26, 2.119, 0, 0.04, 1.034, 2.116, seal, 0.017)
    part.box(-5.285, 2.122, 0, 0.032, 0.9, 1.955, [0x151f29, 0x374458], 0.016, k.lit)
    part.box(-5.309, 2.366, 0.645, 0.03, 0.309, 0.497, onyx)
    board(part, k, 'M6', -5.327, 2.366, 0.645, 0.355, -pi / 2)
    for (let i = 0; i < 4; i++) part.box(-5.27, 1.321 + i * 0.061, 0, 0.064, 0.029, 1.933, steel)
  }
  for (const i of [-2, -1, 0, 1, 2])
    part.box(s * 5.239, 2.844, i * 0.475, 0.062, 0.047, 0.107, front ? 0xff963a : signal, 0.018, k.lit)
}

function roof(part: Part, k: Workshop, front: boolean) {
  const x = front ? 2.609 : -2.609
  part.box(x, 2.881, 0, 5.224, 0.156, 2.413, cream, 0.069)
  for (const z of [-1.004, 1.004]) part.box(x, 2.953, z, 5.14, 0.043, 0.061, trim, 0.01)
  if (front) {
    for (const u of [1.672, 3.723]) {
      part.box(u, 2.99, 0, 1.213, 0.108, 1.45, trim, 0.053)
      part.box(u, 3.04, 0, 1.047, 0.063, 1.262, cream, 0.029)
    }
  } else {
    part.box(x, 3.01, 0, 4.049, 0.198, 1.773, trim, 0.072)
    part.box(-3.703, 3.104, 0, 1.334, 0.023, 1.451, seal)
    for (let i = 0; i < 21; i++) part.box(-4.322 + i * 0.062, 3.12, 0, 0.028, 0.028, 1.417, steel)
    for (const z of [-0.415, 0.415]) {
      part.disk(-1.697, 3.105, z, 0.356, 0.023, seal, undefined, 'y', 32)
      for (const r of [0.073, 0.185, 0.251, 0.326])
        part.hoop(-1.697, 3.133, z, r, 0.01, steel, undefined, [pi / 2, 0, 0])
      for (let i = 0; i < 5; i++)
        part.box(-1.697, 3.119, z, 0.684, 0.021, 0.02, steel, 0, undefined, [0, (i * pi) / 5, 0])
    }
  }
  for (const z of [-0.766, 0.766]) part.box(x, 2.79, z, 4.657, 0.062, 0.091, 0xffe6aa, 0.02, k.lit)
}

export type Bus = Omit<Miniature, 'pose'> & {
  /** travelZ returns the coach's displacement along Z from the start of the hit in metres. */
  pose: (seconds: number, amount?: number, doors?: number, travelZ?: (amount: number) => number) => void
}

/** The original inspection take separates the mouldings. The street take
 * keeps them attached to the yielding chassis. Accent opens both doors. */
export function makeBus(mode: 'inspection' | 'crush' = 'inspection'): Bus {
  const kit = new Workshop('M6 • Spring St')
  const hazards = kit.keep('hazards', new MeshBasicMaterial({ vertexColors: true, toneMapped: false }))
  const dark = new Color(0x9c4016),
    hot = new Color(0xffbf4b)
  const glass = kit.keep(
    'smoked windows',
    new MeshBasicMaterial({
      vertexColors: true,
      toneMapped: false,
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
      side: DoubleSide,
    }),
  )
  const leaves: DoorAction[] = []
  const floor = kit.part('Floor and wheel wells')
  const seats = kit.part(mode === 'crush' ? 'Seat frames' : 'Floating seats')
  floor.box(0, 0.411, 0, 10.36, 0.143, 2.19, seal, 0.043)
  floor.box(0, 0.495, 0, 10.26, 0.051, 2.168, steel)
  // Empty benches and aisle, visible both through tinted glass and after the
  // two wall sections have peeled away.
  for (const side of sides) {
    for (const x of [
      -4.753, -3.898, -3.06, -2.222, -1.39, -0.553, 0.302, 1.159, 2.025, 2.865, 3.719, 4.557,
    ]) {
      if (side > 0 && (x > 3.64 || (x > -1.73 && x < -0.53))) continue
      const z = 0.774 * side
      seats.box(x, 0.719, z, 0.091, 0.402, 0.083, steel)
      seats.box(x, 0.949, z, 0.526, 0.104, 0.529, navy, 0.05)
      seats.box(x - 0.218, 1.218, z, 0.113, 0.541, 0.515, blue, 0.055, undefined, [0, 0, 0.101])
      seats.box(x - 0.239, 1.431, z, 0.118, 0.049, 0.492, trim, 0.018)
    }
    for (const x of axles) floor.box(x, 0.718, side * 0.957, 1.188, 0.532, 0.357, seal, 0.144)
  }
  const parts: [Part, Landing][] = []
  for (const front of [true, false]) {
    const d = front ? 1 : -1
    const cap = kit.part(front ? 'Headboard' : 'Rear gate')
    endCap(cap, kit, hazards, front, front && mode === 'crush' ? kit.part('Stalled wiper') : undefined)
    parts.push([
      cap,
      {
        position: [d * 6.831, 0.019, d * 0.176],
        angles: [0, 0.12 * d, (d * pi) / 2],
        delay: 0.084,
        duration: 0.557,
        hop: 1.48,
      },
    ])
    const lid = kit.part(front ? 'Roof hatches' : 'Ventilator')
    roof(lid, kit, front)
    parts.push([
      lid,
      {
        position: [d * 2.72, 1.158, d * 0.202],
        angles: [0, 0.064 * d, 0.058 * d],
        delay: front ? 0.021 : 0,
        duration: 0.969,
        hop: 3.093,
      },
    ])
    for (const side of sides) {
      const panel = kit.part((side === 1 ? 'Curb' : 'Road') + (front ? ' front panel' : ' rear panel'))
      sidePanel(panel, kit, glass, hazards, front, side, leaves)
      parts.push([
        panel,
        {
          position: [d * 2.714 + 0.2, 0.014, side * 2.688],
          angles: [(-side * pi) / 2, -0.038 * d * side, 0],
          delay: 0.054 + 0.026 * side,
          duration: 0.502,
          hop: 1.1,
        },
      ])
      const tyre = kit.part((front ? 'Front' : 'Rear') + (side === 1 ? ' curb wheel' : ' road wheel'))
      const axle = axles[front ? 1 : 0]
      wheel(tyre, axle, side)
      parts.push([
        tyre,
        {
          position: [axle + d * 0.822, 0.005, side * (4.716 + 0.157 * d)],
          angles: [(-side * pi) / 2, 0.53 * d, 2 * pi * d],
          delay: 0.107 + 0.041 * side,
          duration: 0.812,
          hop: 3.611 + 0.32 * d,
          drift: 2.26 * d,
        },
      ])
    }
  }
  const blink = (seconds: number) => {
    hazards.color.lerpColors(dark, hot, ease(Math.sin(2 * pi * (seconds / 0.824 + 0.083)), -0.26, 0.15))
  }
  if (mode === 'crush') {
    wetEnamel(kit.enamel)
    const loose = makeFall(kit)
    const result = kit.finish((seconds, amount, doors = 0) => {
      blink(seconds)
      const open = doors * (1 - ease(amount, 0, 0.045))
      for (const move of leaves) move(open)
    })
    const own = result.body.children.slice()
    // Keep the large mesh bindings and the solver bake in a releasable
    // scope. A director may retain a reference to the disposed asset.
    let impact: ReturnType<typeof loose> | undefined
    {
      const panes = readPanes(result.body, glass)
      const shell = skinBus(result.body)
      const breakage = crackedGlass(result.body, glass, kit.lit, panes, shell.bake)
      const debris = loose(panes, shell.bake)
      impact = (amount, travelZ) => {
        shell.sample(amount)
        breakage(amount)
        debris(amount, travelZ)
      }
    }
    const bus: Bus = {
      body: result.body,
      pose(seconds, amount = 0, doors = 0, travelZ) {
        if (!impact) return
        result.pose(seconds, amount, doors)
        impact(clamp(amount), travelZ)
      },
      dispose() {
        if (!impact) return
        impact = undefined
        leaves.length = 0
        result.dispose()
        result.body.remove(...own)
        own.length = 0
      },
    }
    bus.pose(0)
    return bus
  }
  // Baking must precede measuring the panels for their independent pivots.
  let animation: ((t: number) => void)[] = []
  const result = kit.finish((seconds, amount, accent = 0) => {
    blink(seconds)
    floor.node.position.y = -0.321 * ease(amount, 0.29, 0.807)
    const cue = ease(amount, 0.225, 0.445) * (1 - ease(amount, 0.647, 0.87))
    seats.node.position.y = floor.node.position.y + 1.69 * cue
    const open = accent * (1 - ease(amount, 0.09, 0.38))
    for (const move of leaves) move(open)
    for (const move of animation) move(amount)
  })
  animation = parts.map(([part, landing]) => animatePanel(part, landing))
  result.pose(0)
  return result
}
