import { Color, Euler, Mesh, MeshBasicMaterial, PointLight, Vector3 } from 'three'
import { seededRandom } from '../diorama/construction.js'
import { proportions, tau } from '../battle/cast-motion'
import type { Performer } from '../battle/company'
import { tether } from '../silk/span'
import { drawing, frameWith, gate } from './motion'
import { amber, cyan, ruby, frac, smooth, span, peak, type Stage, type Play } from './stage'
import { inkTrail } from './ink-trail'
import { crownWear } from './rival-ink'
import { meetCount } from './rival-air'
import { skyCity } from './sky-city'
import { behindFace, skyActor } from './sky-silk'
import { emberWake } from './sky-embers'
import { burstAt, catchAt, firstPulse, skyBeat, skyCamera, skyPose } from './sky-motion'
export { skyCamera, skyPose, skyPane, skyBeat } from './sky-motion'
const { cos, sin, PI } = Math

function transformation(d: Stage, hero: Performer) {
  const random = seededRandom(46)
  const { k } = d
  const windows = new Map<MeshBasicMaterial, Color>()
  d.m.stage.block.traverse((o) => {
    if (
      o instanceof Mesh &&
      o.material instanceof MeshBasicMaterial &&
      (o.name === 'Unbroken glazing' || o.name === 'Scalloped glazing · intact atlas')
    ) {
      windows.set(o.material, o.material.color.clone())
    }
  })
  const hot = new PointLight(0xffbf55, 0, 18, 1.77)
  d.temp.add(hot)
  d.ends(() => {
    hot.dispose()
    windows.forEach((base, m) => m.color.copy(base))
  })
  const core = new Vector3()
  const pulse = d.effect(0, 0, 0, amber)
  const flare = d.spark([0, 0, 0], 7.785, 0xffaf35, 59)
  // Three pairs of open curves peel away with the silk. Keeping a dark
  // sector between their ends lets the six fine ember trails stay visible.
  const arches = Array.from({ length: 6 }, (_, i) => {
    const wing = i % 3,
      side = i < 3 ? -1 : 1
    const radius = [4.162, 3.717, 5.267][wing]
    const bearing = [0.193, -0.516, 1.064][wing]
    const extent = [1.257, 1.781, 2.067][wing]
    const ring = d.orbit(
      0,
      0,
      0,
      radius,
      radius * 0.928,
      0.017 + 0.009 * wing,
      wing === 1 ? 0xffde9d : 0xffae32,
      0,
      -0.5 * extent,
      0.5 * extent,
    )
    return { ring, wing, side, angle: side === 1 ? bearing : PI - bearing }
  })
  const rays = Array.from({ length: 58 }, (_, i) => {
    const angle = (tau * (i + random())) / 58
    const ray = k.stroke(
      [
        [0.243, 0.008, 0],
        [0.785, 0.021, 0],
        [1.794, 0.127, 0],
        [2.78 + random() * 5.28, 0.03, 0],
      ],
      0.021 + random() * 0.091,
      i % 5 ? 0xffac20 : 0xffeba6,
      2.77,
    )
    ray.rotation.z = angle
    return { ray, angle, off: random() }
  })
  return (s: number) => {
    hero.sockets.core.getWorldPosition(core)
    const age = s - burstAt
    const expanding = smooth(age, -0.131, 0.631)
    const heat = gate(age, -0.123, 0.059, 0.163, 1.021)
    windows.forEach((base, m) => m.color.copy(base).multiplyScalar(1 + 6.242 * heat))
    hot.position.copy(core)
    hot.position.z -= 1.616
    hot.intensity = 149 * heat + 17 * gate(age, -0.549, -0.112, 1.422, 2.776)
    const shock = pulse(age, 0.94)
    shock.position.copy(core)
    shock.position.y -= 1.616
    shock.position.z -= 1.474
    const sun = flare(age, 0.693)
    sun.position.copy(core)
    sun.position.z -= 1.486
    for (const { ring, wing, side, angle } of arches) {
      const travel = smooth(age, -0.539 + 0.048 * wing, 0.143 + 0.086 * wing)
      const spread = span(age, 0.107 + 0.071 * wing, 1.681 + 0.198 * wing)
      const gone = smooth(spread, 0.289 + 0.075 * wing, 1)
      ring.visible = travel > 0.001 && gone < 1
      ring.position.copy(core)
      ring.position.z -= 1.97 + 0.113 * wing
      ring.scale.setScalar(travel * (0.341 + 0.685 * expanding + (0.703 + 0.078 * wing) * spread))
      ring.rotation.z = angle + side * (wing === 0 ? -1 : 1) * (0.481 * age + 0.869 * spread)
      const count = ring.geometry.index!.count
      const trimmed = 6 * Math.floor((count * gone) / 6)
      ring.geometry.setDrawRange(side < 0 ? trimmed : 0, count - trimmed)
    }
    // A hard, bright front, then different radial velocities. The rush of
    // spokes should clear the stage as the detached fragments start falling.
    for (const { ray, angle, off } of rays) {
      const f = span(age, off * 0.18, 1.413 + off * 0.726)
      const r = 1.391 + 3.09 * smooth(f, 0, 0.187) + (7.11 + 5.69 * off) * f
      const course = angle + (off - 0.5) * 0.167 * f * f
      ray.visible = f > 0 && f < 1
      ray.position.set(core.x + cos(course) * r, core.y + sin(course) * r, core.z - 1.45 - off * 0.831)
      ray.rotation.z = course
      const length = (0.647 + off * 0.619) * smooth(f, 0, 0.065) * (1 - 0.692 * smooth(f, 0.246, 0.811))
      ray.scale.set(length, 1.321 * (1 - f) ** 1.17, 1)
    }
  }
}

// Four short exchanges over the falling street. Sample each emitter at
// release, rather than dragging it after the wrist on the return. The
// opposing contours meet at one point in world space as the bodies fold.
export function answerMark(i: number) {
  const approach = 0.161
  const at = firstPulse + (3 * i + meetCount) / 3.2
  function origin(role: 'hero' | 'red') {
    const p = skyPose(at - approach, role)
    const wrist = drawing(p.key, role).arms[1].wrist.clone()
    wrist.x *= p.face
    return wrist
      .multiplyScalar(p.scale * proportions[role].scale)
      .applyEuler(new Euler(0, p.turn, p.roll, 'YXZ'))
      .add(new Vector3(...p.position))
  }
  const a = origin('hero'),
    b = origin('red')
  const point = a.clone().lerp(b, [0.561, 0.473, 0.618, 0.528][i])
  point.y += [0.157, 0.491, -0.54, 0.129][i]
  return { a, b, point, at, approach }
}
function answer(d: Stage, i: number, color: number) {
  const { a, b, point, at, approach } = answerMark(i)
  const cut = d.spark(point.toArray(), 3.84, color, 31)
  const pass = (start: Vector3, tint: number, side: number) => {
    const paint = inkTrail(d, tint, 0.134)
    const sign = side * (i % 2 ? 1 : -1)
    return (age: number) =>
      paint(
        age + approach,
        approach,
        (u) => {
          const p = start.clone().lerp(point, u)
          p.y += 0.429 * sign * sin(PI * u)
          const width = 0.156 + 0.055 * sin(PI * u)
          return [p.clone().add(new Vector3(0, -width, 0)), p.add(new Vector3(0, width, 0))]
        },
        0.801,
      )
  }
  const first = pass(a, color, 1),
    second = pass(b, ruby, -1)
  return (s: number) => {
    first(s - at)
    second(s - at)
    cut(s - at, 0.235)
  }
}

// The orbit rises on the right so that the silhouettes clear the crown.
// Use this very same curve for their light trails, including in depth.
function chorusOffset(a: number, rx: number, open: number, lift = 0): [number, number, number] {
  const right = Math.max(0, cos(a))
  const bottom = Math.max(0, -sin(a))
  return [
    cos(a) * rx + open * right ** 3,
    sin(a) * 4.27 + right ** 2 * (1.872 + 1.4 * sin(a)) + lift * bottom ** 4,
    sin(a) * 1.739,
  ]
}

// Start the first echo inside the right edge. As the crane backs away
// the orbit opens around Red, then draws in before the camera banks left.
const echoCount = 36
export function skyChorus(s: number) {
  const { beat } = skyBeat(s)
  const t = s - firstPulse
  const spin = 1.721 * t
  const open = 0.289 + 2.448 * gate(beat, 0.832, 5.571, 8.589, 11.132)
  const lift = 0.822 * gate(beat, 0.12, 1, 3.825, 5.935)
  const rx = 7.975 + 0.231 * cos(beat)
  function runner(j: number) {
    const step = j / echoCount
    const a = tau * step - spin
    const scale =
      0.533 *
      gate(beat, 0.12 + 4.46 * step, 0.53 + 4.46 * step, 9.97 + 1.214 * step, 10.716 + 1.224 * step)
    const [x, y, z] = chorusOffset(a, rx, open, lift)
    return {
      x,
      y: 9.221 + y,
      z: 12.159 + z,
      roll: a - PI * 0.5,
      scale,
      phase: frac(0.076 * j + 1.61 * t),
    }
  }
  return { spin, open, lift, rx, runner, count: echoCount }
}

function chorus(d: Stage, hero: Performer) {
  const colors = [0xf1fffb, amber, cyan, ruby]
  const ghosts = Array.from({ length: echoCount }, () => d.cast('hero', { front: false }))
  const replies = colors.map((color, i) => answer(d, i, color))
  const tracks = colors.map((color, j) => {
    const path = Array.from({ length: 53 }, (_, i) =>
      chorusOffset(j * 1.57 + (i * 1.91) / 52, 7.955 + j * 0.147, 3.126),
    )
    const line = d.k.stroke(path, 0.038, color, 2.4)
    line.position.set(0, 9.221, 12.159)
    return line
  })
  const stars = colors.map((c) => d.spark([0, 0, 0], 2.373, c, 21))
  const bearing = new Vector3()
  return (s: number) => {
    const { beat, i, q, item, amount, angle, bend, follow } = skyBeat(s)
    replies.forEach((f) => f(s))
    const socket = item.socket
    const on = amount > 0.0001
    hero.wardrobe(on ? [item.id] : [])
    if (on) {
      if (socket === 'head') {
        const crown = hero.held.get('head')!
        crown.body.scale.setScalar(amount)
        crown.animate(s - firstPulse, amount)
      } else hero.present(socket, angle, bend, follow, amount)
    }
    hero.sockets[socket].getWorldPosition(bearing)
    const { spin, open, lift, rx, runner } = skyChorus(s)
    for (const [j, mark] of stars.entries()) {
      const v = mark(j === Math.floor(i / 3) ? (q - 0.137) / 3.2 : -1, 0.184)
      v.position.copy(bearing)
      v.position.z -= 0.94
    }
    const appear = gate(beat, 0, 2.074, 10.447, 12)
    tracks.forEach((line, j) => {
      line.visible = appear > 0.001
      line.rotation.z = 0.049 * sin(spin + j)
      line.scale.setScalar(0.985 + 0.021 * cos(3.41 * spin + j))
      if (j === 0 || j === 3) line.scale.x *= (rx + open) / (7.955 + j * 0.147 + 3.126)
      if (j >= 2) line.scale.y *= 1 - lift / 4.27
      // Travel along the ellipse without turning its long axis into the
      // foreground or letting the bright edge cross either face.
      const geo = line.geometry
      const count = geo.index!.count / 6
      const r = frac(spin / tau + 0.269 * j)
      const first = Math.floor(count * Math.max(0, 1.67 * r - 0.67))
      const last = Math.ceil(first + appear * (count * Math.min(1, 1.67 * r) - first))
      geo.setDrawRange(first * 6, Math.max(0, last - first) * 6)
    })
    for (const [j, g] of ghosts.entries()) {
      const { x, y, z, roll, scale, phase } = runner(j)
      d.act(g, x, y, z, 'run', phase, { roll, scale })
    }
  }
}

// The borrowed ends come from the far side of the collar. Curve the
// cloth away from the raised hand before letting it rise to the sash.
// Both pins stay in world space, including during the overhead exchange.
function tuck(item: ReturnType<typeof tether>, amount: number, clear?: ReturnType<typeof behindFace>) {
  if (!item.mesh.visible) return
  const g = item.mesh.geometry
  const p = g.getAttribute('position'),
    uv = g.getAttribute('uv')
  const point = new Vector3()
  const free = smooth(amount, 0.001, 0.024)
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i)
    const release = gate(u, 0, 0.137, 0.248, 0.91) * amount
    point.fromBufferAttribute(p, i)
    point.y -= 0.312 * release
    point.z -= 0.979 * release
    // Let the free tip sweep behind the face on the way out. Both ends
    // remain pinned exactly when the ribbons take the weight of the sash.
    if (clear)
      clear(point, free * smooth(u, 0, 0.029) * (1 - smooth(amount, 0.61, 0.9) * smooth(u, 0.83, 1)))
    p.setXYZ(i, point.x, point.y, point.z)
  }
  g.computeVertexNormals()
}
function threads(d: Stage, hero: Performer) {
  const hook = tether(hero, 0.722)
  const lhs = tether(hero, 0.407, 'chord'),
    rhs = tether(hero, 0.311, 'chord')
  for (const item of [hook, lhs, rhs]) {
    d.b.leads.add(item.mesh)
    d.ends(item.dispose)
  }
  hook.mesh.name = 'Street · leading corner'
  lhs.mesh.name = 'Pip · left corner'
  rhs.mesh.name = 'Pip · right corner'
  const sweep = d.spark([0, 0, 0], 7.563, 0xff993a, 47)
  const glint = d.spark([0, 0, 0], 5.92, amber, 48)
  const rings = Array.from({ length: 3 }, (_, j) =>
    d.orbit(0, 9.21, -0.5, 29.4 + 0.88 * j, 9 + j * 0.63, 0.034, 0xffb33b, 0.16, 0.41 * j, 5.12 + j),
  )
  return (s: number, points: ReturnType<ReturnType<typeof skyCity>>) => {
    const { corner, left, right } = points
    const pull = gate(s, 99.386, 99.997, 102.761, 103.556)
    const taut = gate(s, 100.044, 100.947, 101.785, 102.897)
    hook.pose(s - 99.5, corner, -2.14 + 1.717 * taut, 0.861 - 0.586 * taut, pull, 1.095)
    tuck(hook, pull)
    const flare = sweep(s - 100.839, 0.912)
    flare.position.copy(corner)
    flare.position.z -= 1.32
    const held = gate(s, 103.726, catchAt, 106.239, 106.832)
    const bounce = sin(PI * smooth(s, catchAt, 104.985))
    const slack = 0.729 * (1 - gate(s, 104.08, catchAt, 105.693, 106.473))
    lhs.pose(s - 103.2, left, -0.117 - slack - 0.391 * bounce, 0.178 + slack * 0.41, held)
    rhs.pose(s - 102.69, right, 0.184 + 0.731 * slack + 0.511 * bounce, 0.203 + 0.357 * slack, held)
    if (held > 0.001) {
      const clear = behindFace(s, hero.sockets.head.getWorldPosition(new Vector3()), hero.body.scale.y)
      tuck(lhs, held * 0.938, clear)
      tuck(rhs, held, clear)
    }
    const at = glint(s - catchAt, 0.682)
    at.position.lerpVectors(left, right, 0.5)
    at.position.z -= 0.893
    for (const [j, c] of rings.entries()) {
      const rise = gate(s, 102.531 + 0.081 * j, 103.437 + 0.051 * j, 104.747, 105.571 + 0.16 * j)
      c.visible = rise > 0.001
      c.rotation.z = 0.191 + span(s, 102.4, 105.8) * 0.247 * (j + 1)
      c.scale.setScalar(rise)
      c.position.y = 9.21 - 8.911 * smooth(s, 104.78, 105.93) ** 2
    }
  }
}

export function skyShots(d: Stage): Play {
  const hero = d.cast('hero'),
    red = d.cast('red')
  const lead = skyActor(d, hero, 'hero')
  const rival = skyActor(d, red, 'red')
  const crown = red.equip('black-crown')
  const city = skyCity(d)
  const burst = transformation(d, hero)
  const ghosts = chorus(d, hero)
  const silk = threads(d, hero)
  const embers = emberWake(d, lead.cloth, hero)
  // The dust at the foot of the landing belongs to both sides of 107 s.
  const dust = Array.from({ length: 83 }, (_, j) =>
    d.k.bead(0, 0, 0, 0.006 + 0.011 * (j % 3) * 0.517, 0xffaa44, 2.1),
  )
  return (_local, _fraction, s) => {
    const pins = city(s)
    lead(s)
    const redPose = rival(s)
    const charge = redPose.key.power ?? 0
    // Hold the crown through the orbit. A soft restart lets it complete
    // six further cycles and meet the opening pose of the next passage.
    const delta = Math.max(0, s - 92)
    const advance = delta < 1.2 ? (delta * delta) / 2.4 : delta - 0.6
    crown.animate(12 + advance, charge + (0.279 - charge) * smooth(s, 105.759, 107), crownWear(s))
    burst(s)
    embers(s)
    ghosts(s)
    silk(s, pins)
    const v = s - 107
    const show = smooth(s, 105.72, 106.68)
    dust.forEach((g, j) => {
      g.visible = show > 0.001
      g.scale.setScalar(show * (0.006 + 0.011 * (j % 3) * 0.517))
      g.position.set(
        12 + 6.719 * cos(j * 2.399) + 0.273 * sin(1.412 * v + j),
        0.024 + frac((j * 0.317 + v * (0.113 + 0.014 * (j % 11))) / 3.789) * 3.789,
        -0.322 - 1.719 * sin(j * 0.594),
      )
    })
    frameWith(d, skyCamera(s))
  }
}
