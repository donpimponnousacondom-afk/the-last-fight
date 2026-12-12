import {
  DoubleSide,
  ExtrudeGeometry,
  MeshStandardMaterial,
  Shape,
  ShapeGeometry,
  SphereGeometry,
} from 'three'
import { Workshop, ease, group, pi, type Part, type V3 } from './miniature-kit'

export { makeBus } from './miniature-bus'
export type { Miniature } from './miniature-kit'

const paper = 0xfff9e9,
  ink = 0x080b12,
  vermilion = 0xe82435
const sides = [-1, 1]

function brickSurround(kit: Workshop) {
  const p = kit.part('Fourth floor · brick surround')
  const mason = kit.keep(
    'stone',
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.93, transparent: true }),
  )
  const bricks = [0x944f39, 0x6a392f, 0x803c2e, 0x75463b, 0x984f3a, 0x975139, 0x73352e, 0x865447]
  for (let j = 0; j < 24; j++) {
    const y = (j + 0.5) / 8
    const gap = j >= 3 && j < 21
    let left = -1.254
    for (let i = 0; left < 1.253; i++) {
      const right = Math.min(1.254, left + (j % 2 && i === 0 ? 0.178 : 0.358))
      const lo = gap && left > -0.836 ? Math.max(0.836, left) : left
      const hi = gap && right < 0.836 ? Math.min(-0.836, right) : right
      if (hi - lo > 0.019) {
        const shift = Math.sin(23 * j + 41 * i)
        const tint = bricks[(j * j * 173 + i * 3 + Math.floor((shift + 1) * 3)) % bricks.length]
        p.box(
          (lo + hi) / 2,
          y,
          -0.149 + shift * 0.006,
          hi - lo - 0.012,
          0.116,
          0.265,
          tint,
          0.009,
          mason,
        )
      }
      left = right
    }
  }
  for (const s of sides) {
    p.box(s * 1.042, 1.5, -0.177, 0.408, 3, 0.255, 0x947f69, 0, mason)
    p.box(s * 0.639, 0.265, 0.074, 0.138, 0.255, 0.255, 0x796457, 0.013, mason)
    p.box(s * 0.639, 0.298, 0.148, 0.158, 0.134, 0.184, 0xb29978, 0.014, mason)
    p.box(s * 0.877, 1.483, -0.019, 0.051, 2.24, 0.148, 0x50342b, 0.009, mason)
  }
  for (const y of [0.191, 2.791]) p.box(0, y, -0.178, 2.49, 0.359, 0.245, 0x8c7c6b, 0, mason)
  p.box(0, 0.333, 0.079, 1.987, 0.129, 0.333, 0xc0a482, 0.021, mason)
  p.box(0, 2.682, 0.023, 1.962, 0.18, 0.242, 0xb29679, 0.017, mason)
  p.box(0, 2.803, 0.027, 2.019, 0.071, 0.302, 0xdbc6a0, 0.011, mason)
  p.box(0, 2.697, 0.147, 0.207, 0.231, 0.059, 0xd4b590, 0.009, mason)
  return (t: number) => {
    const away = ease(t, 0.065, 0.69)
    p.node.position.z = -away * 0.86
    p.node.visible = away < 1
    mason.opacity = 1 - away
    mason.depthWrite = away < 0.001
  }
}

function catAtWindow(kit: Workshop, frame: Part) {
  const base = group(frame.node, 'Pip · sticker cat', -0.074, 0.491, 0.193)
  // Look out of the lit pane towards the runner. The curve of the tail
  // stays on the lamp side for the entire take, clear of the landing.
  base.scale.x = -1
  const body = kit.part('Haunches', base)
  const head = kit.part('Ears', base, 0, 0.776, 0.042)
  const tail = kit.part('Question mark', base, 0.125, 0.095, -0.027)
  const paw = kit.part('Paw tap', base, -0.109, 0.427, 0.019)
  // Two offset contours keep a cream cut edge, even when backlit.
  function sticker(part: Part, path: Shape, cx: number, cy: number, sx: number, sy: number) {
    const outline = new ShapeGeometry(path, 24)
    outline.translate(-cx, -cy, 0).scale(sx, sy, 1).translate(cx, cy, 0)
    part.add(outline, 0, 0, part === paw ? -0.057 : -0.007, paper, kit.lit)
    part.shape(path, 0, 0, 0, ink, kit.lit)
  }
  const shape = new Shape()
  shape.moveTo(-0.185, 0)
  shape.bezierCurveTo(-0.361, 0.027, -0.326, 0.297, -0.192, 0.396)
  shape.quadraticCurveTo(-0.122, 0.511, -0.158, 0.694)
  shape.lineTo(0.126, 0.694)
  shape.quadraticCurveTo(0.232, 0.442, 0.168, 0.117)
  shape.bezierCurveTo(0.188, 0.088, 0.251, 0.085, 0.244, 0.034)
  shape.quadraticCurveTo(0.238, 0, 0.174, 0)
  shape.closePath()
  sticker(body, shape, -0.023, 0.315, 1.083, 1.064)
  const ears = new Shape()
  ears.moveTo(-0.269, 0.032)
  ears.lineTo(-0.267, 0.278)
  ears.quadraticCurveTo(-0.263, 0.328, -0.222, 0.305)
  ears.lineTo(-0.087, 0.195)
  ears.quadraticCurveTo(0.023, 0.213, 0.116, 0.18)
  ears.lineTo(0.247, 0.294)
  ears.quadraticCurveTo(0.277, 0.309, 0.276, 0.265)
  ears.lineTo(0.267, 0.043)
  ears.bezierCurveTo(0.351, -0.274, -0.343, -0.299, -0.269, 0.032)
  sticker(head, ears, 0.002, 0.025, 1.082, 1.087)
  // Bright felt and a brass tag, deliberately small beside the hero's scarf.
  const ribbon = new Shape()
  ribbon.moveTo(-0.169, 0.634)
  ribbon.quadraticCurveTo(0, 0.555, 0.178, 0.626)
  ribbon.lineTo(0.195, 0.558)
  ribbon.quadraticCurveTo(0, 0.489, -0.189, 0.561)
  ribbon.closePath()
  body.shape(ribbon, 0, 0, 0.065, vermilion, kit.lit)
  body.disk(0.081, 0.522, 0.075, 0.031, 0.009, 0xffd268, kit.lit)
  body.disk(0.081, 0.522, 0.081, 0.009, 0.006, 0xa54319, kit.lit)
  const curl: V3[] = [
    [0, 0, 0],
    [0.191, -0.029, 0],
    [0.351, 0.031, 0],
    [0.411, 0.181, 0],
    [0.383, 0.356, 0],
    [0.405, 0.538, 0],
    [0.501, 0.626, 0],
    [0.567, 0.588, 0],
  ]
  for (const rim of [true, false]) {
    const dz = rim ? -0.059 : 0.015
    const radius = rim ? 0.081 : 0.058
    const paint = rim ? paper : ink
    tail.stroke(
      curl.map(([x, y]) => [x, y, dz]),
      radius,
      paint,
      kit.lit,
    )
    const [x, y] = curl[curl.length - 1]
    tail.ball(x, y, dz, radius, radius, radius, paint, kit.lit)
  }
  // A single, softly bent arm is lifted twice. A director can override
  // the rhythm with the third argument for a close-up or a freeze frame.
  const foreleg = new Shape()
  foreleg.moveTo(0.051, -0.002)
  foreleg.lineTo(0.066, 0.153)
  foreleg.quadraticCurveTo(0.065, 0.204, 0.004, 0.293)
  foreleg.bezierCurveTo(0.019, 0.393, -0.139, 0.436, -0.139, 0.316)
  foreleg.quadraticCurveTo(-0.136, 0.281, -0.082, 0.182)
  foreleg.lineTo(-0.07, 0)
  foreleg.closePath()
  sticker(paw, foreleg, -0.038, 0.174, 1.237, 1.114)
  return (seconds: number, t: number, accent?: number) => {
    const stretch = ease(t, 0.3, 0.86)
    const beat = ((seconds % 4.5) + 4.5) % 4.5
    const first = ease(beat, 0.29, 0.88) * (1 - ease(beat, 0.94, 1.255))
    const second = ease(beat, 1.225, 1.509) * (1 - ease(beat, 1.586, 2.095))
    const tap = accent ?? (first + second) * (1 - stretch)
    base.position.x = -0.074 + 0.198 * stretch
    base.rotation.z = 0.061 * stretch + 0.043 * tap
    paw.node.rotation.z = 2.93 - 2.248 * tap
    paw.node.position.z = 0.016 + 0.019 * tap
    head.node.rotation.z = -0.048 + 0.073 * Math.sin(1.19 * seconds) + 0.124 * stretch + 0.123 * tap
    head.node.position.y = 0.776 + 0.012 * Math.sin(2.64 * seconds)
    tail.node.rotation.z = 0.112 + 0.097 * Math.sin(seconds * 2.444) + 0.059 * stretch
    tail.node.rotation.y = 0.041 * Math.sin(seconds * 1.88)
  }
}

/** Amount frees the pane. Accent manually raises the paw over the auto double tap. */
export function makeWindowCat() {
  const kit = new Workshop('The last light · 4F')
  const detach = brickSurround(kit)
  const sash = kit.part('Floating window')
  const wood = 0x6d3e2d,
    honey = 0xc37d40,
    walnut = 0x3a2a27
  sash.box(0, 1.5, -0.019, 1.683, 2.236, 0.118, walnut, 0.022)
  // The interior and the folds are part of the window. They follow it when
  // the surround recedes, so the amber rectangle stays readable in silhouette.
  sash.pane(0, 1.112, 0.045, 1.527, 1.317, [0xffd885, 0xffae51], kit.lit)
  sash.pane(0, 2.135, 0.045, 1.527, 0.733, [0xffae51, 0x914021], kit.lit)
  for (const s of sides) {
    for (let j = 0; j < 4; j++) {
      const x = (0.581 + 0.049 * j) * s
      const h = 1.928 - 0.116 * (3 - j)
      sash.box(
        x,
        2.496 - h / 2,
        0.055,
        0.061,
        h,
        0.025,
        j % 2 ? [0xb35424, 0x632419] : [0xe78b39, 0x9b4726],
        0.01,
        kit.lit,
        [0, 0, -s * 0.042],
      )
    }
    sash.box(s * 0.788, 1.511, 0.075, 0.098, 2.244, 0.139, wood, 0.016)
    sash.box(s * 0.732, 1.511, 0.117, 0.023, 2.088, 0.042, honey, 0.006)
    sash.box(s * 0.821, 1.511, 0.139, 0.014, 2.232, 0.026, walnut)
  }
  for (const y of [0.452, 1.733, 2.555]) {
    sash.box(0, y, 0.098, 1.549, 0.082, 0.092, wood, 0.011)
    sash.box(0, y - 0.024, 0.146, 1.511, 0.017, 0.007, honey)
  }
  sash.box(0, 2.144, 0.11, 0.056, 0.721, 0.064, wood, 0.007)
  sash.box(0, 0.41, 0.138, 1.792, 0.117, 0.512, wood, 0.028)
  sash.box(0, 0.465, 0.156, 1.815, 0.051, 0.533, [0x9b5832, 0xdfa759], 0.015)
  sash.box(0, 0.447, 0.42, 1.748, 0.009, 0.008, honey)
  // A single, modest pendant lamp above one pane.
  sash.box(-0.311, 2.392, 0.071, 0.012, 0.272, 0.009, 0x744222, 0, kit.lit)
  sash.ball(-0.311, 2.127, 0.074, 0.116, 0.132, 0.029, 0xffe6a3, kit.lit)
  sash.ball(-0.311, 2.144, 0.113, 0.065, 0.085, 0.016, 0xffffd6, kit.lit)
  const shade = new Shape()
  shade.moveTo(-0.08, 0.06)
  shade.lineTo(0.08, 0.06)
  shade.lineTo(0.188, -0.081)
  shade.lineTo(-0.188, -0.081)
  shade.closePath()
  sash.shape(shade, -0.311, 2.258, 0.132, [0xcd7b31, 0x914819], kit.lit)
  const stir = catAtWindow(kit, sash)
  return kit.finish((seconds, t, accent) => {
    const lift = ease(t, 0.12, 0.934)
    detach(t)
    sash.node.position.set(0, lift * (-0.204 + 0.038 * Math.cos(2.267 * seconds)), lift * 0.198)
    sash.node.rotation.set(
      0,
      lift * 0.066 * Math.sin(seconds * 1.772),
      lift * 0.027 * Math.cos(seconds * 2.25),
    )
    stir(seconds, t, accent)
  })
}

function lastScout(kit: Workshop, stand: Part) {
  // A tiny folded-paper scout peeks over the lid as the box stops rocking.
  const scout = kit.part('One more wave', stand.node, -0.307, 0.935, 0.032)
  const knot = kit.part('Scout ties', scout.node, 0.084, 0.037, 0)
  scout.ball(0, 0, -0.018, 0.117, 0.117, 0.055, ink, kit.lit)
  scout.ball(0, 0, 0.011, 0.108, 0.107, 0.107, paper, kit.lit)
  scout.add(
    new SphereGeometry(0.112, 30, 7, 0, 2 * pi, 1.016, 0.512),
    0,
    0,
    0.011,
    ink,
    kit.lit,
    [0, 0, -0.076],
  )
  for (const d of sides)
    scout.box(d * 0.013, 0.033, 0.123, 0.012, 0.029, 0.005, paper, 0, kit.lit, [0, 0, -0.39])
  for (const s of sides) {
    const path = new Shape()
    path.moveTo(0, 0)
    path.quadraticCurveTo(0.088, 0.064 * s, 0.191, 0.062 + s * 0.059)
    path.lineTo(0.208, 0.091 + s * 0.059)
    path.quadraticCurveTo(0.088, 0.064 * s + 0.037, 0, 0.032)
    path.closePath()
    knot.shape(path, 0, 0, 0, paper, kit.lit)
  }
  return (seconds: number, bounce: number) => {
    const pop = bounce + 0.184 * Math.sin(pi * bounce)
    scout.node.visible = pop > 0.0001
    scout.node.rotation.z = 0.5 * pi - 0.136 * Math.sin(2.93 * seconds)
    scout.node.position.x = -0.18 - 0.189 * pop
    scout.node.scale.setScalar(0.32 + 0.68 * pop)
    knot.node.rotation.z = 0.245 * Math.sin(5.266 * seconds)
  }
}

/** Amount tips the box over. Accent controls the surprise on its lid. */
export function makeMailbox() {
  const kit = new Workshop('Canal blue · collection box')
  const stand = kit.part('Post box')
  const sky = 0x3371ae,
    enamel = 0x1e5191,
    edge = 0x103359,
    dark = 0x0b2548,
    metal = 0x8f9da8
  const coat = kit.keep(
    'cobalt paint',
    new MeshStandardMaterial({ vertexColors: true, metalness: 0.27, roughness: 0.37, side: DoubleSide }),
  )
  const arch = new Shape()
  arch.moveTo(-0.266, 0.278)
  arch.lineTo(0.266, 0.278)
  arch.lineTo(0.266, 0.887)
  arch.absarc(0, 0.887, 0.266, 0, pi, false)
  arch.closePath()
  const shell = new ExtrudeGeometry(arch, {
    depth: 0.606,
    bevelSegments: 2,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    curveSegments: 26,
  })
  shell.translate(0, 0, -0.303)
  stand.add(shell, 0, 0, 0, [edge, sky], coat, [0, -pi / 2, 0])
  for (const s of sides) {
    // Raised rim and side seams follow the curved roof.
    stand.hoop(s * 0.301, 0.887, 0, 0.272, 0.012, enamel, coat, [0, -pi / 2, 0], pi)
    for (const z of [-0.261, 0.261])
      stand.box(s * 0.302, 0.581, z, 0.025, 0.621, 0.024, enamel, 0.006, coat)
    stand.box(s * 0.31, 0.287, 0, 0.023, 0.047, 0.546, edge, 0.008, coat)
    for (const z of [-0.209, 0.209]) {
      stand.box(s * 0.254, 0.174, z, 0.067, 0.343, 0.066, enamel, 0.013, coat)
      stand.box(s * 0.254, 0.015, z, 0.108, 0.03, 0.096, dark, 0.009)
      stand.disk(s * 0.291, 0.193, z, 0.014, 0.006, metal, undefined, 'x', 9)
    }
    for (const y of [0.438, 0.683, 0.876])
      stand.disk(s * 0.316, y, -0.202, 0.012, 0.016, metal, undefined, 'x', 8)
    for (const x of [-0.233, 0.233])
      stand.disk(x, 0.333, s * 0.281, 0.011, 0.014, metal, undefined, 'z', 9)
  }
  stand.box(0, 0.278, 0, 0.61, 0.039, 0.558, edge, 0.012)
  stand.box(0, 0.798, 0.279, 0.557, 0.026, 0.026, edge, 0.01)
  stand.box(0, 0.882, 0.289, 0.565, 0.159, 0.058, edge, 0.016)
  stand.box(0, 0.86, 0.319, 0.499, 0.076, 0.01, ink, 0.004)
  stand.box(0, 0.971, 0.29, 0.581, 0.031, 0.123, sky, 0.014, coat, [0.316, 0, 0])
  stand.box(0, 0.971, 0.351, 0.538, 0.018, 0.018, 0x6d9fc6, 0.007)
  // A projecting pull, bright trim, red service mark and inset pickup slip.
  stand.stroke(
    [
      [-0.125, 0.817, 0.323],
      [-0.121, 0.803, 0.389],
      [0, 0.801, 0.402],
      [0.121, 0.803, 0.389],
      [0.125, 0.817, 0.323],
    ],
    0.015,
    metal,
  )
  stand.box(0, 0.764, 0.283, 0.518, 0.019, 0.019, 0xf5ebca)
  stand.box(0, 0.738, 0.283, 0.518, 0.013, 0.019, 0xeb3531)
  stand.box(-0.141, 0.522, 0.286, 0.19, 0.273, 0.023, edge, 0.007)
  stand.box(-0.141, 0.522, 0.302, 0.163, 0.244, 0.011, paper, 0.003, kit.lit)
  for (let i = 0; i < 7; i++)
    stand.pane(
      -0.145,
      0.616 - i * 0.027,
      0.309,
      i % 2 ? 0.133 : 0.113,
      i === 0 ? 0.019 : 0.009,
      i === 0 ? enamel : metal,
      kit.lit,
    )
  stand.pane(-0.139, 0.429, 0.31, 0.104, 0.017, vermilion, kit.lit)
  // The graphic is a plain envelope, with a matching mark on the back.
  for (const s of sides) {
    const x = s > 0 ? 0.113 : 0
    stand.box(x, 0.562, s * 0.278, 0.208, 0.137, 0.018, paper, 0.006, kit.lit)
    for (const sign of sides) {
      stand.box(x + sign * 0.048, 0.583, s * 0.291, 0.127, 0.013, 0.008, enamel, 0, kit.lit, [
        0,
        0,
        sign * 0.59,
      ])
      stand.box(x + sign * 0.073, 0.527, s * 0.29, 0.069, 0.009, 0.009, enamel, 0, kit.lit, [
        0,
        0,
        -sign * 0.69,
      ])
    }
  }
  // The reply peeks out just as the box lands.
  const reply = kit.part('Uncollected letter', stand.node, 0, 0.853, 0.301)
  reply.box(0, 0, 0, 0.292, 0.143, 0.006, paper, 0.003, kit.lit)
  reply.box(0.105, 0.039, 0.005, 0.051, 0.051, 0.003, vermilion, 0, kit.lit)
  reply.box(-0.046, 0.028, 0.005, 0.124, 0.007, 0.003, edge, 0, kit.lit)
  const scout = lastScout(kit, stand)
  return kit.finish((seconds, t, accent) => {
    const hit = ease(t, 0.345, 0.748)
    const recoil =
      Math.sin(pi * ease(t, 0.738, 0.919)) * 0.177 + Math.sin(pi * ease(t, 0.919, 0.998)) * 0.042
    const rock =
      0.13 * Math.sin(pi * ease(t, 0, 0.332)) +
      0.037 * Math.sin(11 * seconds) * Math.sin(pi * ease(t, 0, 0.354))
    const angle = rock - pi * 0.5 * hit + recoil
    // Keep the outside foot planted until the side of the moulding lands.
    const pivot = angle > 0 ? -0.308 : 0.308
    const bob = 0.025 * Math.sin(pi * ease(t, 0.748, 0.919))
    stand.node.rotation.z = angle
    const slope = Math.abs(Math.sin(angle)),
      lift = Math.cos(angle)
    const support = Math.max(0.308 * slope, 0.322 * slope - 0.264 * lift, 0.324 * slope - 0.426 * lift)
    stand.node.position.set(pivot * (1 - lift) + 0.085 * hit, support + bob, 0)
    scout(seconds, accent ?? ease(t, 0.875, 0.986))
    const bounce = ease(t, 0.7, 0.82)
    reply.node.visible = bounce > 0
    reply.node.rotation.set(0.98 - 0.55 * bounce, 0.083, 0.09 + 0.052 * recoil)
    reply.node.position.set(0.079, 0.852 + 0.048 * bounce, 0.24 + 0.158 * bounce)
  })
}
