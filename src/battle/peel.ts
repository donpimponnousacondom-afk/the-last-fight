import {
  BoxGeometry,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Float32BufferAttribute,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Shape,
} from 'three'
import { clamp, ease, group, pi, Workshop } from './miniature-kit'
import { streetRoll } from './peel-street'

const plungeX = 1.5
const fore = 13.866
const height = 0.036
const sides = [-1, 1]
const lengths = [3.04, 3.23, 2.95, 2.86, 2.49, 1.64]
const paints = [0x3e4148, 0x353942, 0x393e47, 0x40434c]
const night = 0x080912,
  iron = 0x413b40

// Compressed perspective continues the tunnel down through the road. Each
// ring is a slightly smaller copy of the torn rim. The trusses get closer
// together towards a common vanishing point behind the front fascia.
function shaft(kit: Workshop, parent: Group) {
  const lining = kit.part('Station lining', parent, 0, height + 0.008, fore)
  const rim = [
    [3.035, 0],
    [3.046, 0.53],
    [3.22, 0.96],
    [3.18, 1.51],
    [2.943, 1.73],
    [2.905, 2.246],
    [2.768, 2.88],
    [2.55, 3.22],
    [2.36, 3.736],
    [1.68, 4.164],
    [1.526, 4.635],
    [0.426, 4.706],
    [0, 4.679],
  ]
  const stops = [
    1, 0.977, 0.951, 0.925, 0.863, 0.821, 0.809, 0.786, 0.712, 0.654, 0.614, 0.604, 0.573, 0.418, 0.391,
    0.369, 0.202, 0,
  ]
  const walls = [
    0x9a8b7b,
    0x645d5d,
    0x26222c,
    0x43414a,
    0x363342,
    0x7d695b,
    0x2a2330,
    0x242337,
    0x1e1e30,
    0x151524,
    0x312c3b,
    0x10111c,
    0x141423,
    0x100f1c,
    0x231e29,
    0x0d0e18,
    night,
  ]
  const points: number[] = [],
    colors: number[] = []
  const ink = new Color()
  for (const side of sides) {
    const vertex = (i: number, u: number) => {
      const [x, z] = rim[i]
      const h = side < 0 ? 0.93 : 1
      points.push(side * x * u, 0, -u * z)
      colors.push(ink.r * h, ink.g * h, ink.b * h)
    }
    for (let i = 0; i < rim.length - 1; i++) {
      for (let j = 0; j < walls.length; j++) {
        const a = stops[j],
          b = stops[j + 1]
        const fixture = [1, 4, 7, 10].includes(i) && (j === 1 || j === 5 || j === 10 || j === 14)
        ink.set(fixture ? 0xffbe64 : walls[j])
        if (fixture) ink.multiplyScalar(a ** 3)
        else ink.multiplyScalar(0.84 + 0.16 * Math.sin(i * 4.23))
        const outer = side > 0 ? i : i + 1,
          inner = side > 0 ? i + 1 : i
        vertex(outer, a)
        vertex(inner, a)
        vertex(outer, b)
        vertex(inner, a)
        vertex(inner, b)
        vertex(outer, b)
      }
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(points, 3))
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  const mesh = new Mesh(geo, kit.lit)
  mesh.name = 'Tunnel ribs'
  lining.node.add(mesh)
  return (amount: number, sweep: number) => {
    const recede = 1 - ease(sweep, 0.481, 0.597)
    lining.node.scale.set(ease(amount, 0, 0.24) * recede, 1, ease(amount, 0, 0.61) * recede)
    lining.node.visible = recede > 0
  }
}

// Two irregular leaves per road stripe, each turning around its outer tip.
// A dark interior beyond the last layer of the existing cutaway lets the
// director move the camera from the road to the platform without a mesh cut.
function crosswalk(kit: Workshop, parent: Group) {
  const opening = group(parent, 'The split', plungeX, 0, 0)
  const lining = shaft(kit, opening)
  const shutters: ((time: number, amount: number, sweep: number) => void)[] = []
  for (let row = 0; row < lengths.length; row++)
    for (const side of sides) {
      const z = 13.1225 - row * 0.72
      const length = lengths[row] + side * Math.sin(row * 1.98) * 0.147
      const local = group(
        opening,
        'Half stripe ' + (row + 1) + (side < 0 ? ' L' : ' R'),
        side * length,
        height + 0.011,
        z,
      )
      const panel = kit.part('Road surface', local)
      const lane = kit.part('Zebra paint', local)
      // The top hinge runs along z. Local x is mirrored on the right half.
      local.scale.x = -side
      const width = 0.353
      const polygon = new Shape()
      polygon.moveTo(0, width)
      polygon.lineTo(length * 0.63, width)
      polygon.lineTo(length + 0.066, width * 0.96)
      polygon.lineTo(length - 0.086, 0.14)
      polygon.lineTo(length + 0.051, 0.024)
      polygon.lineTo(length - 0.105, -0.145)
      polygon.lineTo(length + 0.013, -width)
      polygon.lineTo(length * 0.44, -width)
      polygon.lineTo(-0.145, -width * 0.88)
      polygon.lineTo(0.064, -0.074)
      polygon.closePath()
      const road = new ExtrudeGeometry(polygon, {
        depth: 0.127,
        bevelSegments: 1,
        bevelSize: 0.012,
        bevelThickness: 0.012,
      })
      panel.add(road, 0, -0.139, 0, paints[(row + (side > 0 ? 1 : 0)) % paints.length], kit.enamel, [
        -pi / 2,
        0,
        0,
      ])
      panel.box(length * 0.48, -0.173, 0, length * 0.94, 0.072, 0.624, 0x8e7c68)
      panel.box(length * 0.45, -0.232, 0.008, length * 0.87, 0.049, 0.529, 0x39303a)
      // Little brackets in the underside of each slab.
      for (const offset of [0.25, 0.72]) {
        panel.box(length * offset, -0.261, 0, 0.066, 0.059, 0.608, 0x9e8d75)
        for (const sign of sides)
          panel.disk(length * offset, -0.296, sign * 0.227, 0.025, 0.02, 0xcabda3, kit.enamel, 'y', 6)
      }
      const tape = Math.min(1.235, length - 0.127)
      lane.box(length - 0.093 - tape / 2, 0.016, 0, tape, 0.027, 0.346, 0xe6dcc8, 0.009)
      // The edge of the white line catches the light as if the paint itself is
      // a piece of folded tape. It curls away a beat before the asphalt.
      lane.box(length - 0.116, 0.028, 0, 0.05, 0.019, 0.324, 0xffefd0, 0.005)
      for (const line of [10.2825, 10.4425])
        if (Math.abs(line - z) < 0.34)
          panel.box((length - 1.255) * 0.5, 0.008, line - z, length - 1.255, 0.017, 0.074, 0xd7a040)
      const delay = row * 0.067 + (side === 1 ? 0.037 : 0)
      shutters.push((seconds: number, amount: number, sweep: number) => {
        const u = ease(amount, delay, delay + 0.383)
        const bounce = ease(amount, delay + 0.29, delay + 0.559)
        const lift = ease(
          sweep,
          0.396 + row * 0.012 + (side + 1) * 0.039,
          0.596 + row * 0.012 + (side + 1) * 0.039,
        )
        const r = pi * (0.766 + 0.099 * Math.sin(row * 4.6 + side))
        const hinge = u * (r + 0.32) - 0.32 * bounce
        local.rotation.set(
          side * (0.075 * Math.sin(row * 3.1) + 0.09) * u + lift * (3.52 + row * 0.33),
          side * (0.04 + row * 0.04) * u + lift * row * 0.88,
          -side * (hinge + lift * 4.82),
        )
        local.position.set(
          side * (length + 0.17 * Math.sin(pi * u) + lift * (1.72 + row * 1.36)),
          height + 0.011 + Math.sin(pi * u) * 0.67 + lift * (7.67 + 1.94 * row),
          z + (row === 0 ? 0.146 : 0) * u + lift * 1.76 * Math.sin(row * 1.81),
        )
        local.visible = u > 0 && lift < 1
        local.scale.set(-side * (1 - ease(lift, 0.71, 1)), 1, 1)
        lane.node.position.y =
          Math.sin(pi * u) * (0.186 + 0.13 * Math.cos(row * 0.9)) +
          0.016 * Math.sin(pi * lift + seconds * 3) * lift
        lane.node.rotation.z = Math.sin(pi * u) * 0.147
      })
    }
  return (time: number, amount: number, sweep: number) => {
    opening.visible = amount > 0 && sweep < 0.74
    lining(amount, sweep)
    for (const sample of shutters) sample(time, amount, sweep)
  }
}

function cutaway(kit: Workshop, parent: Group) {
  const cut = group(parent, 'Open cutaway', plungeX, 0, fore)
  const throat = kit.part('Tunnel', cut)
  const half = lengths[0]
  throat.box(0, -0.584, -0.019, 2 * half, 1.249, 0.038, [0x101222, night], 0, kit.lit)
  throat.box(0, height - 0.024, -0.158, 2 * half, 0.027, 0.369, night, 0, kit.lit)
  // Receding jambs and guide lights frame negative space for the fall.
  for (const side of sides) {
    // Reflected copper highlights demarcate the side walls of the opening.
    // The innermost 2.8 metres stay empty for the silhouette.
    for (const [x, w, shade] of [
      [2.28, 0.151, 0x2d2936],
      [2.12, 0.176, 0x211f2a],
      [1.87, 0.287, 0x171824],
      [1.53, 0.357, 0x131321],
    ]) {
      throat.box(side * x, -0.584, 0.007, w, 1.244, 0.011, [night, shade], 0, kit.lit)
      throat.box(
        side * (x + w * 0.49),
        -0.542,
        0.017,
        0.024,
        1.164,
        0.012,
        [night, 0x463643],
        0,
        kit.lit,
      )
    }
    for (let k = 0; k < 4; k++) {
      const x = side * (half - 0.688 - k * 0.127)
      const h = 0.14 + 0.102 * k
      throat.box(x, -1.207 + h * 0.5, 0.014, 0.128, h, 0.028, [0x292831, 0x1c1c26], 0, kit.lit)
      throat.box(x, -1.217 + h, 0.034, 0.138, 0.016, 0.026, 0x6a5246, 0, kit.lit)
    }
    throat.box(side * 2.408, -0.565, 0.014, 0.036, 1.128, 0.027, 0x4a3b3c, 0, kit.lit)
    for (let k = 0; k < 6; k++) {
      const x = side * 2.541,
        y = -0.084 - k * 0.187
      throat.box(x, y, 0.031, 0.256, 0.025, 0.022, 0x524344, 0, kit.lit)
      throat.box(
        x,
        y + 0.017,
        0.035,
        0.194,
        0.013,
        0.028,
        k === 1 || k === 4 ? 0xf9a94f : 0x9d7552,
        0,
        kit.lit,
      )
    }
    for (let i = 0; i < 5; i++) {
      const x = side * (half - 0.084 - i * 0.087)
      const h = 1.237 - i * 0.072
      throat.box(
        x,
        height - 0.498 * h,
        0.011,
        0.106,
        h,
        0.031,
        [0x5d5862, 0x423e48, 0x292c3c, 0x212232, 0x1a1b29][i],
        0,
        kit.lit,
      )
      throat.box(
        x,
        height - 0.039 * h,
        0.033,
        0.052,
        0.026,
        0.032,
        [0xffc971, 0xda8b48, 0x965138, 0x623230, 0x3b2425][i],
        0,
        kit.lit,
      )
    }
  }
  const ends: ((amount: number, sweep: number, u: number) => void)[] = []
  const pipes = [
    [0.48, 0.095, 0xb36a37],
    [0.765, 0.072, 0x688887],
    [0.93, 0.044, 0x645669],
  ]
  for (const side of sides)
    for (const [i, [depth, radius, color]] of pipes.entries()) {
      const tube = kit.part('Service pipe ' + (i + 1), cut, side * half, -depth, -0.179)
      const length = [1.11, 1.42, 0.84][i]
      const dy = (i === 1 ? -0.264 : 0.128) * (side === 1 ? 1.52 : 1)
      // Slightly curved copper and steel conduits with elbow joints and an
      // open mouth. Only the end swings free; the wall connection is fixed.
      tube.stroke(
        [
          [0.12, 0, 0],
          [-0.27, 0, 0.102],
          [-0.48, 0, 0.277],
          [-length * 0.65, dy, 0.336],
          [-length, dy, 0.336],
        ],
        radius,
        color,
      )
      for (const x of [-0.09, -length + 0.083]) {
        const head = x < -0.35
        tube.disk(x, head ? dy : 0, head ? 0.336 : 0.052, radius * 1.29, 0.095, iron, undefined, 'x')
        tube.disk(
          x + 0.031,
          head ? dy : 0,
          head ? 0.336 : 0.052,
          radius * 1.31,
          0.019,
          0xcfac80,
          undefined,
          'x',
        )
      }
      tube.disk(-length, dy, 0.336, radius * 1.11, 0.064, color, undefined, 'x')
      tube.disk(-length - 0.034, dy, 0.336, radius * 0.73, 0.008, night, kit.lit, 'x')
      ends.push((t: number, sweep: number, u: number) => {
        const open = ease(t, 0.014 + i * 0.043, 0.431 + i * 0.057)
        const snap = Math.sin(open * pi)
        tube.node.rotation.set(
          (i + 0.81) * snap * (side * 0.57),
          side * (0.35 + snap * 0.183),
          (i % 2 ? 0.28 : -0.24) * open - snap * 0.435 * side,
        )
        tube.node.scale.set(side * (0.76 + snap * 0.59) * ease(u, 0.47, 0.86), 1, 1)
        tube.node.visible = u > 0.47
        tube.node.rotation.y += side * 0.196 * ease(sweep, 0.44, 0.67)
      })
    }
  return (amount: number, sweep: number) => {
    const u = ease(amount, 0, 0.219)
    cut.visible = u > 0
    throat.node.scale.set(u, 1, 1)
    for (const animate of ends) animate(amount, sweep, u)
  }
}

// Chips use absolute-time flight arcs, with one shared mesh and no simulation
// history. Each rests off the central path once the opening is clear.
function looseAggregate(kit: Workshop, parent: Group) {
  const n = 86
  const paint = kit.keep('Road chips', new MeshStandardMaterial({ roughness: 0.805 }))
  const chips = new InstancedMesh(new BoxGeometry(), paint, n)
  chips.instanceMatrix.setUsage(DynamicDrawUsage)
  chips.frustumCulled = false
  chips.name = 'Road chips'
  const instance = new Object3D(),
    color = new Color()
  parent.add(chips)
  const palette = [0x3e4350, 0x676875, 0xc5ac88, 0xe7dacc, 0x454451, 0x79716d]
  const pieces = Array.from({ length: n }, (_, i) => {
    const a = pi * (i * 0.763932)
    const side = i % 2 ? 1 : -1
    const size = 0.037 + 0.067 * (1 + Math.cos(i * 13.527))
    chips.setColorAt(i, color.set(palette[i % palette.length]))
    return {
      side,
      size,
      fall: 0.41 + 0.24 * Math.cos(i * 0.576) ** 2,
      delay: ((i * 17) % 37) * 0.009,
      dx: Math.sin(a),
      dz: Math.cos(a),
    }
  })
  return {
    pose(amount: number, sweep: number) {
      const vanish = ease(sweep, 0.4, 0.7)
      chips.visible = amount > 0 && vanish < 1
      if (!chips.visible) return
      pieces.forEach(({ side, size, delay, fall, dx, dz }, i) => {
        const u = clamp((amount - delay) / fall)
        const air = 4 * u * (1 - u)
        const x = plungeX + side * (0.625 + (3.91 + dx) * u)
        const z = 12.02 + dz * (0.863 + 1.28 * u)
        const y = 0.04 + size * 0.225 + (1.25 + size * 10.4) * air + vanish * (4.15 + 1.96 * dz)
        instance.position.set(x, y, z)
        instance.rotation.set(air * (5 + dx), dx * 3.78, air * 9.41, 'YXZ')
        const s = size * ease(u, 0, 0.095) * (1 - vanish)
        instance.scale.set(s * 1.36, s * 0.44, s * 0.83)
        instance.updateMatrix()
        chips.setMatrixAt(i, instance.matrix)
      })
      chips.instanceMatrix.needsUpdate = true
      chips.boundingBox = null
      chips.boundingSphere = null
    },
    dispose: () => chips.dispose(),
  }
}

/**
 * Add body at world origin without applying a second street offset.
 * amount opens the six-metre crossing at (1.5, 0.036, 13). For a pass
 * in front of the fascia, the silhouette crosses y=0 just beyond z=13.9.
 * sweep peels the original 36 m street from x=-18 to +18 and releases it.
 */
export function makePeel() {
  const kit = new Workshop('Spring Street · peel')
  const plunge = group(kit.body, 'Crosswalk cascade')
  const shutters = crosswalk(kit, plunge)
  const pipes = cutaway(kit, plunge)
  const chips = looseAggregate(kit, plunge)
  const road = streetRoll(kit)
  const result = kit.finish((seconds, amount, sweep = 0) => {
    plunge.visible = amount > 0
    shutters(seconds, amount, sweep)
    pipes(amount, sweep)
    chips.pose(amount, sweep)
    road.pose(seconds, sweep)
  })
  let disposed = false
  return {
    body: result.body,
    pose: result.pose,
    dispose() {
      if (disposed) return
      disposed = true
      road.dispose()
      chips.dispose()
      result.dispose()
    },
  }
}
