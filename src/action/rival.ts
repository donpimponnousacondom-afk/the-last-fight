import { Object3D, PointLight, Quaternion, Vector3 } from 'three'
import { makePeel } from '../battle/peel'
import { busAt, skidZ, type Motor } from '../battle/motor'
import { proportions } from '../battle/cast-motion'
import { turnStart } from './orbit'
import { accent } from './impact'
import { crownRise, crownWear } from './rival-ink'
import { windTrace } from './rival-cel'
import { frameWith, type Lens } from './motion'
import { holdWreckage } from './scatter'
import { rupture } from './rupture'
import { apertureAt } from './frame'
import { contacts, crossingHit, horizon, release, touchdown } from './rival-duel'
import { crownAt, crownHit, crownLift, descent, rivalCamera, rivalLead, rivalPose } from './rival-motion'
import {
  arc,
  cyan,
  home,
  peak,
  platform,
  road,
  ruby,
  smooth,
  span,
  tween,
  type Stage,
  type Play,
} from './stage'
export { duelHits, beatTime } from './rival-duel'
const { cos, sin, PI } = Math

function tear(d: Stage) {
  const street = makePeel()
  d.temp.add(street.body)
  d.ends(street.dispose)
  return street.pose
}
export function flyingCars(d: Stage, height: number, orbit: number) {
  for (let j = 0; j < 5; j++) {
    const a = (j / 5) * 2 * PI + 0.58 + orbit
    d.m.cab(j, 12 * cos(a) - 1, height + 5 * sin(a), 6 + 4 * sin(a * 2), a + 0.35, 0.2 - a * 0.84)
  }
}
export function units(d: Stage, amount: number, t: number, offset: number, lift = amount) {
  const m = d.m
  m.buildings.pose(lift, 0.45 + 0.37 * offset)
  m.coach(t, Math.min(0.99, amount + 0.28), [-6.34, 0.11, 8.068])
  m.debris.group.position.set(-1.75, 7.36, 8.48)
  m.debris.group.rotation.z = 0.29
  m.debris.pose(0.52, 22, 'ring', 0.3 + offset)
  flyingCars(d, 7.84, offset)
}

// Capture the end transforms from the orbit itself. This includes the
// borrowed cab, the loose hubs and the trim at the back of the camera path.
export function frozenBlock(d: Stage) {
  units(d, 0.615, 119, 0.165)
  holdWreckage(d)
  d.m.debris.group.position.z = 1.5
}
function bridgeBlock(d: Stage, motor: Motor) {
  const { m, temp } = d
  const head = temp.children.length
  frozenBlock(d)
  const extras = temp.children.slice(head)
  const trim = extras.find((o) => o.name === 'Stillness · suspended trim')!
  const wheels = m.traffic.free.map((v) => extras.find((o) => o.name === v.name)!)
  const paths = [...m.traffic.cabs.map((v) => v.cab), ...wheels].map((node, i) => {
    const from = new Object3D()
    motor.place(i, release, from)
    const end = node.position.clone(),
      q = node.quaternion.clone()
    const hub = i >= 5
    // A hub which went over the edge returns from below the model,
    // emerging on the far side of the projected street.
    const rescue = from.position.y < -10 ? new Vector3(-19.1, -9.6, 14.58) : undefined
    const axis = new Vector3(i % 2 ? 0.207 : -0.127, 0.191, 1).normalize()
    const spin = new Quaternion()
    return (s: number) => {
      const u = smooth(s, release + 0.093 * (i % 3), 87.988 - 0.066 * (i % 2))
      const lift = sin(PI * u)
      node.visible = !hub || s >= release
      if (s < release) return
      node.position.copy(from.position)
      if (rescue) node.position.lerp(rescue, smooth(s, release, 86.189))
      node.position.lerp(end, u)
      node.position.y += lift * (hub ? 6.512 : 2.08 + i * 0.446)
      node.position.z += lift * (hub ? 3.11 : 1.877)
      node.quaternion.slerpQuaternions(from.quaternion, q, u)
      node.quaternion.premultiply(
        spin.setFromAxisAngle(axis, hub ? 4 * PI * u : lift * (i % 2 ? -1.39 : 1.24)),
      )
    }
  })
  const bus = busAt(release)
  const glass = m.bus.body.children.filter((o) => o.userData.loose)
  const parked = new Vector3(...busAt(44.5).position)
  const upright = new Quaternion()
  return (s: number) => {
    for (const move of paths) move(s)
    const amount = smooth(s, release, 88)
    const q = smooth(s, 85.532, 87.979)
    trim.visible = q > 0.001
    trim.position.y = -23 * (1 - q)
    const open = smooth(s, 85.39, 87.9)
    const settle = 1 - smooth(s, 76, 79.14)
    m.buildings.pose(0.101 * settle + 0.615 * amount, 0.45 + 0.542 * settle + 0.37 * 0.165 * amount)
    m.pane.body.visible = s >= release
    m.pane.body.scale.setScalar(1 + 0.48 * open)
    if (s < release) return
    const rise = sin(PI * q)
    const [x, y, z] = bus.position
    m.coach(
      tween(s, 119, q),
      1 - 0.105 * q,
      [tween(x, -6.34, q), tween(y, 0.11, q) + 2.148 * rise, tween(z, 8.068, q) + 1.677 * rise],
      bus.turn * (1 - q),
      0,
      (v) => skidZ(v) * (1 - q),
    )
    const shell = m.bus.body
    shell.rotation.set(bus.pitch * (1 - q), shell.rotation.y, -0.35 * rise, 'YXZ')
    for (const chip of glass) {
      chip.quaternion.copy(shell.quaternion).invert()
      chip.position
        .copy(parked)
        .sub(shell.position)
        .applyQuaternion(chip.quaternion)
        .multiplyScalar(1 - q)
      chip.quaternion.slerp(upright, q)
    }
    m.windowAt(s - 88, 0.819 * open, [
      tween(home[0], 0, open),
      tween(home[1], 8.022, open) + 1.137 * rise,
      tween(home[2], 11.971, open),
    ])
    m.debris.group.position.set(-1.75, 7.36 * q, 1.5)
    m.debris.group.rotation.z = 0.29 * q
    m.debris.pose(0.52 * q, 22, 'ring', 0.3 + 0.165 * q)
  }
}

// Draw only the portion of the ribbon already travelled by the active
// limb, then erase the tail. It is sampled from the same articulated path
// as both figures and sits just behind the white die-cut outlines.
function exchanges(d: Stage) {
  const beats = contacts.map((c, index) => {
    const tint = c.left ? cyan : ruby
    const hit = accent(
      d,
      c.point,
      index === 0 ? 1.18 : index === 6 ? 0.988 : 0.677,
      c.left ? 1 : -1,
      tint,
    )
    const role = c.left ? 'hero' : 'red'
    const silk = windTrace(
      d,
      (before) => {
        const p = rivalPose(c.at - before, role)
        const w = c.foot === role ? p.key.drawing!.legs[0].toe : p.key.drawing!.arms[c.hand].wrist
        const scale = proportions[role].scale
        return new Vector3(
          p.position[0] + p.face * scale * w.x,
          p.position[1] + scale * w.y,
          p.position[2] + scale * w.z,
        )
      },
      tint,
      c.foot ? 0.124 : 0.089,
    )
    return (s: number) => {
      const age = s - c.at
      hit(age, index === 0 ? 0.621 : 0.342 + 0.033 * index)
      silk(age)
    }
  })
  const flank = [-1, 1].flatMap((sign) =>
    Array.from({ length: 3 }, (_, j) => {
      const ribbon = d.k.stroke(
        [
          [-5.21, sign * 0.166, 0],
          [-2.472, -0.037 * sign, 0],
          [0.312, sign * 0.052, 0],
          [2.143, -0.059 * sign, 0],
          [4.99, 0.174 * sign, 0],
        ],
        0.139,
        0x0b0712,
        -1,
      )
      return (s: number, c: Lens) => {
        ribbon.visible = s > 82 && s < 85.536
        if (!ribbon.visible) return
        const close = smooth(s, 82.036, 85.08) * (1 - smooth(s, 85.136, 85.531))
        const z = 11.031 + j * 0.053
        const half = (c.position[2] - z) * Math.tan((c.fov * PI) / 360) * (1 - 2 * apertureAt(s * 60))
        ribbon.rotation.z = (c.roll * PI) / 180
        ribbon.position.set(
          c.target[0] + 0.415 * sin(s * 4.2 + j),
          c.target[1] + sign * (half + 0.512 * (1 - close) + 0.055 * j + 0.026 * cos(s * 5.41 + j)),
          z,
        )
      }
    }),
  )
  return (s: number, cam: Lens) => {
    for (const sample of beats) sample(s)
    for (const stroke of flank) stroke(s, cam)
  }
}

// The crack lights up at the hero's back foot, a few frames before he
// pivots. A fading reflection races back to the place Red will emerge.
function warning(d: Stage) {
  const spark = d.k.bead(0, 0, 0, 0.03, 0xffd69a, 3.8)
  spark.name = 'Red · warning'
  const tails = [
    [-0.03, 0.026],
    [0.036, 0.013],
    [0.003, 0.009],
  ].map(([dy, width], i) =>
    d.k.stroke(
      [
        [0, 0, 0],
        [0.368, 0.014 + dy, -0.062],
        [0.808, dy * 0.6, 0.024],
        [1.458, dy * 1.72, -0.013],
        [2.25, dy * 2, -0.134],
      ],
      width,
      i === 2 ? 0xff9673 : 0xff0021,
      i === 2 ? 3.29 : 2.683,
      [0.7, 0.012],
    ),
  )
  const glint = [0, 0.978, -1.207].map((r, i) => {
    const tip = i ? 0.115 : 0.367
    const m = d.k.stroke(
      [
        [-tip, 0, 0],
        [0, 0, 0],
        [tip, 0, 0],
      ],
      i ? 0.011 : 0.023,
      i ? 0xff4332 : 0xffc580,
      3.3,
    )
    m.rotation.z = r
    return m
  })
  const rim = d.orbit(-1.063, 0.118, 13.283, 0.593, 0.077, 0.016, ruby)
  return (t: number, light: PointLight) => {
    const arrive = smooth(t, 0.008, 0.192),
      leave = smooth(t, 0.326, 0.812)
    const x = tween(2.493, -1.063, arrive) + 3.944 * leave
    const q = smooth(t, 0.015, 0.089) * (1 - smooth(t, 0.438, 0.798))
    const heat = peak(t, 0.223, 0.066)
    const z = 13.283 + 0.087 * sin(t * 24) * (1 - arrive)
    spark.position.set(x, 0.141, z)
    spark.scale.setScalar(0.032 * q + 0.027 * heat)
    rim.scale.setScalar(
      (0.692 + 0.515 * smooth(t, 0.198, 0.458)) *
        smooth(t, 0.097, 0.194) *
        (1 - smooth(t, 0.223, 0.513)),
    )
    rim.visible = t > 0.097 && t < 0.513
    for (const node of [...tails, ...glint, spark]) {
      node.visible = q > 0.001
      node.position.copy(spark.position)
    }
    tails.forEach((v, j) =>
      v.scale.set(
        (0.63 + (1 - arrive) * 0.51 - j * 0.111 - 1.08 * leave) * q,
        q * (0.86 + 0.415 * heat),
        1,
      ),
    )
    for (const node of glint) node.scale.setScalar(0.51 * q + 0.857 * heat)
    if (t < 0.812) {
      light.position.set(x, 0.331, 13.339)
      light.intensity += q * (17.18 + 11.15 * heat)
    }
  }
}

export function rivalShots(d: Stage, motor: Motor): Play {
  const { m } = d
  const hero = d.cast('hero'),
    red = d.cast('red')
  const lead = d.tailor(hero, rivalLead, false, 88 - turnStart)
  const rival = d.tailor(red, (t) => rivalPose(76 + t, 'red').key, false, 12)
  const crown = red.equip('black-crown')
  const cracks = rupture(d)
  const street = d.temp.getObjectByName('Spring Street · fault')!
  const peel = tear(d)
  const city = bridgeBlock(d, motor)
  const exchange = exchanges(d)
  const warn = warning(d)
  const light = new PointLight(0xff1837, 0, 4.52, 1.71)
  d.temp.add(light)
  d.ends(() => light.dispose())
  const ripples = Array.from({ length: 3 }, (_, j) =>
    d.orbit(2.881, 0.122 + 0.009 * j, 13.119, 1, 0.321, 0.035 - j * 0.006, j === 1 ? 0xff7685 : ruby),
  )
  for (const ring of ripples) ring.rotation.x = -PI * 0.5 + 0.086
  const flash = d.effect(1.267, 0.067, 13.175, ruby)
  const crash = d.effect(-0.496, platform + 0.026, horizon, cyan)
  const land = d.spark([2.112, platform + 0.077, horizon], 1.28, ruby, 24)
  const beat = d.effect(-0.107, platform + 0.013, horizon, ruby)
  const after = d.spark([0, 0, 0], 4.251, ruby, 53)
  const circle = Array.from({ length: 3 }, (_, j) =>
    d.orbit(
      0,
      0,
      0,
      1.117 + 0.241 * j,
      1.482 + 0.227 * j,
      0.031 - j * 0.007,
      ruby,
      0,
      1.56 * j,
      1.56 * j + 3.377,
    ),
  )
  const crownPoint = new Vector3()
  return (_t, _u, s) => {
    const lens = rivalCamera(s)
    const a = rivalPose(s, 'hero'),
      b = rivalPose(s, 'red')
    const t = s - 76
    const floor = s < 79.563 ? road : s > 81.053 && s < 85.538 ? platform : undefined
    lead(s - turnStart, ...a.position, { ...a, floor })
    rival(t, ...b.position, { ...b, floor, visible: s > 76.373 })
    const grow = crownAt(s)
    crown.body.visible = grow > 0.0001
    crown.body.position.y = crownLift(s)
    crown.body.scale.setScalar(grow)
    if (grow > 0) crown.animate(t, b.key.power, crownWear(s))
    red.sockets.head.getWorldPosition(crownPoint)
    const shock = s - crownHit
    const ring = crownRise(s) * (1 - smooth(shock, 0.423, 1.311))
    circle.forEach((v, j) => {
      v.visible = ring > 0.0001
      v.position.copy(crownPoint)
      v.position.z -= 0.243 + 0.103 * j
      v.scale.setScalar(ring * (0.783 + 0.424 * grow + 1.164 * peak(shock, 0.201, 0.282)))
      v.rotation.z = (s - release) * (j === 1 ? 2.48 : -2.049) + j * 2.311
    })
    after(shock, 0.644).position.copy(crownPoint)
    light.position.set(2.881, 0.517, 13.009)
    light.intensity = 8.613 * peak(t, 0.89, 0.438) * smooth(t, 0, 0.14)
    warn(t, light)
    if (s > 85) {
      light.position.copy(crownPoint)
      light.position.z += 0.77
      light.intensity = 51 * ring + 167 * peak(shock, 0.034, 0.163)
    }
    ripples.forEach((r, j) => {
      const u = span(t, 0.184 + j * 0.156, 1.722 + j * 0.212)
      r.visible = u > 0 && u < 1
      r.scale.set(1.357 * sin(PI * u), 0.76 * sin(PI * u), 1)
    })
    const hole = smooth(s, crossingHit - 0.071, crossingHit + 0.728)
    if (hole < 1) cracks(s - turnStart)
    street.position.y = road - 0.49 * hole
    street.visible = hole < 1
    peel(s - (76 + 8 / 3), hole, 0)
    city(s)
    if (s < release) {
      const q = descent(s)
      m.debris.group.position.set(0.995, -2.14 * q, 10.376 - 4.081 * smooth(s, 80.701, touchdown))
      m.debris.group.rotation.z = 0
      m.debris.pose(0.078 * arc(q), 9.83, 'fall')
    }
    flash(s - crossingHit, 0.684)
    crash(s - touchdown, 0.394)
    land(s - touchdown, 0.178)
    beat(s - contacts[6].at, 0.523)
    exchange(s, lens)
    frameWith(d, lens)
  }
}
