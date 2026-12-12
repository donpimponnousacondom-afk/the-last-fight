import { firstCab, implosion, ricochet, taxiX } from '../battle/motor'
import type { Performer } from '../battle/company'
import type { Project } from '../studio/project'
import type { Vec3 } from '../studio/tracks'
import { throwAt, returnAt, touchBus } from './bounds'
import { fallingLight, lockPoint } from './falling-light'
import { footfalls } from './footfalls'
import { hemWater } from './hem-water'
import { climbSilk, windowCape } from './window-silk'
import { mercury } from './rain'
import { carryIntoOrbit } from './train-silk'
import { encircle } from './encircle'
import { accent } from './impact'
import { streetInk } from './street-ink'
import {
  attend,
  clasp,
  clashTimes,
  curbGuard,
  highBlue,
  lastRunner,
  roofRunner,
  streetWing,
} from './intercepts'
import { frameWith, gate } from './motion'
import { orbitAt, turnStart } from './orbit'
import { extraction } from './rescue'
import { road, amber, home, smooth, peak, type Play, type Stage } from './stage'
import { curbDebris } from './curb-debris'
import { guardAngle } from './curb-duet'
import { relayGap, relaySpacing } from './avenue-duet'
import { windowAngles } from './window-duet'
import { streetCamera } from './street-camera'
import { carryAngle } from './pursuers'
import { stageLights } from './street-gear'
import { echoCounter, expressClash, roofClash, streetPosition } from './street-motion'

const { PI } = Math
function yellowCompany(d: Stage, hero: Performer) {
  const flank = [
    d.cast('yellow', { equips: ['rush-hour'] }),
    d.cast('yellow', { equips: ['daybreak'] }),
    d.cast('yellow', { equips: ['express'] }),
  ]
  const line = Array.from({ length: 8 }, (_, j) =>
    d.cast('yellow', {
      remote: j > 3,
      equips: j === 1 || j === 6 ? ['express'] : j === 3 ? ['daybreak'] : [],
    }),
  )
  const runners = Array.from({ length: 4 }, (_, j) =>
    d.cast('yellow', { remote: j >= 2, equips: j === 2 ? ['daybreak'] : [] }),
  )
  const blue = d.cast('blue', { equips: ['blue-hour', 'afterimage'] })
  const reach = d.tailor(blue, windowCape(d.m.iron), false, 4.5)
  const loose = curbDebris(d, hero, flank)
  const lights = stageLights(d, hero, line[0], runners[0])
  const rescue = [0, 2].map((j, i) =>
    extraction(
      d,
      {
        role: 'yellow',
        x: -2.441 - i * 3.418,
        floor: road,
        z: 13.067 + 0.091 * (j % 3),
        exit: -13.843 - i * 2.166,
        arrival: 42.251 + i * 0.221,
        lift: 42.984 + i * 0.173,
        move: 43.571 + i * 0.138,
        clear: 44.842 + i * 0.067,
        front: i ? 1 : -1,
      },
      line[j],
    ),
  )
  const sparks = clashTimes.map((_, i) =>
    d.spark([0, 0, 0], i === 3 ? 0.782 : 1.047, i % 3 === 0 ? 0xa2ffff : amber, 16),
  )
  const recoil = [0, 1, 2].map((i) =>
    d.spark([-1.261 - i * relaySpacing, 1.51, 13.166 + 0.071 * i], 0.576, 0xffd77e, 11),
  )
  const owners = [...flank, line[0], line[0], runners[0], blue, blue]
  return (sec: number, t: number) => {
    for (const [i, f] of flank.entries()) {
      attend(d, f, curbGuard(sec, i))
      f.present(i === 2 ? 'left' : 'right', guardAngle(t, i))
    }
    for (const [i, f] of line.entries()) {
      const at = implosion + i * 0.106
      const evacuated = i === 0 || i === 2
      if (t < at || !evacuated) {
        const a = t < at ? roofRunner(t, i, d.m.roof(4, t)) : streetWing(t, i)
        attend(d, f, a)
        if (i === 1 || i === 6 || i === 3) f.present(i === 3 ? 'right' : 'left', carryAngle(a.key, t, i))
      }
      if (evacuated) rescue[i / 2](t, at, -0.743 - i * 1.578)
    }
    for (const [i, f] of runners.entries()) {
      const a = lastRunner(t, i)
      attend(d, f, a)
      if (i === 2) f.present('right', carryAngle(a.key, t, 2, true))
    }
    for (const [i, fire] of recoil.entries()) fire(t - expressClash - relayGap * (i + 1), 0.126)
    const b = highBlue(t)
    if (t >= 50) {
      reach(t - 50, b.x, b.y, b.z, {
        turn: PI,
        roll: b.roll,
        wear: b.wear,
        flash: b.flash,
        visible: b.visible,
      })
      const [, front, back] = windowAngles(t)
      blue.present('right', front, 0.467, -0.119)
      blue.present('left', back, 0.583, 0.117)
    } else blue.body.visible = false
    for (const [i, when] of clashTimes.entries()) {
      const spark = sparks[i](sec - when, 0.181)
      if (Math.abs(t - when) > 0.235) continue
      const spot = clasp(hero, owners[i], i, t)
      spark.position.copy(spot)
    }
    lights(t)
    loose(t)
  }
}

function rushEffects(d: Stage) {
  const wet = footfalls(d)
  const hot = fallingLight(d)
  const flares = Array.from({ length: 5 }, (_, j) => d.spark([taxiX(j), 0.862, 12.78], 2, amber, 24))
  const layers: [number, Vec3, number, number, number][] = [
    [31.972, [4.684, 0.985, 13.17], 0.746, -1, 0x86ffff],
    [32.39, [-0.278, 1.25, 13.298], 0.765, -1, amber],
    [throwAt, [-7.52, 1.046, 13.219], 1.198, -1, 0x70e8fd],
    [roofClash, [5.261, d.m.roof(4, roofClash) + 1.222, 12.4], 0.819, -1, amber],
    [implosion, [-0.63, 1.064, 13.114], 1.213, -1, amber],
    [expressClash, [0.074, 1.067, 13.145], 1.391, -1, amber],
    [52.283, [...lockPoint], 0.627, 1, 0x61cbff],
    [echoCounter, [-5.835, 10.717, 4.994], 0.899, 1, 0x91e4ff],
  ]
  const echoes = layers.map(([at, point, size, dir, tint], i) => {
    const flick = accent(d, point, size, dir, tint)
    const brush = streetInk(d, i, tint)
    return (s: number) => {
      flick(s - at, at >= 52 ? 0.413 : at === implosion ? 0.482 : 0.667)
      brush(s)
    }
  })
  const rings = [0, 1, 2].map((j) =>
    d.orbit(
      -0.487,
      1.882,
      10.392,
      6.34 + j * 0.201,
      3.812 + 0.222 * j,
      0.059 - j * 0.012,
      amber,
      0.014,
      2.17 * j,
      2.187 * j + 3.987,
    ),
  )
  return (s: number) => {
    for (const e of echoes) e(s)
    wet(s)
    hot(s)
    for (let i = 0; i < 5; i++) flares[i](s - ricochet(i), 0.459)
    rings.forEach((v, j) => {
      const show = gate(s, 40.252, 40.914, 41.916, 42.422)
      v.visible = show > 0.001
      v.rotation.z = (-1) ** j * (s - 40) * 2.185 + 0.834 * j
      v.scale.setScalar(
        Math.max(
          0.001,
          show *
            (0.922 - 0.812 * smooth(s, 40.576, implosion) + 1.858 * smooth(s - implosion, 0, 0.581)),
        ),
      )
    })
  }
}

// One cast, one lens and one continuous clock from the corner by the stair
// rail to the first frame of the suspended orbit. The board numbers below
// are bookmarks, never a reason to clear the stage.
export function rushShots(d: Stage, p: Project): Play {
  const { m } = d
  const hero = d.cast('hero')
  let wake: ((sec: number) => void) | undefined
  const pose = d.tailor(hero, climbSilk(d.m.iron), false, turnStart - 15, (source) => {
    const take = carryIntoOrbit(source)
    wake = hemWater(d, take)
    return take
  })
  const company = yellowCompany(d, hero)
  const effects = rushEffects(d)
  const camera = streetCamera(p)
  const next = encircle(d)
  const rain = mercury(d)
  const orbit = orbitAt(0)
  return (_s, _u, sec) => {
    const { x, y, z, turn, roll, t } = streetPosition(sec, m.roof)
    const floor =
      t < throwAt + 0.084 || (t > returnAt - 0.124 && t < 46.952)
        ? road
        : t >= firstCab - 0.07 && t < firstCab + 0.231
          ? road
          : t >= touchBus - 0.2 && t <= touchBus + 0.22
            ? 3.162
            : undefined
    const wall = smooth(t, 52.987, turnStart)
    m.evacuate(27.5)
    m.windowAt(sec, 0.207 * wall, [home[0] - 1.6 * wall, home[1] + 0.37 * wall, home[2] + 0.95 * wall])
    m.pane.pose(sec, 0.207 * wall, peak(t, 50.741, 0.267))
    m.buildings.pose(0.101 * wall, 0.283 * wall)
    m.fleet()
    if (sec < firstCab) m.coach(sec, 0, [-4.5, 0.035, 8.43], 0, smooth(sec, 30, 30.679))
    m.mailbox(sec, 0, [-3, 0.16, 5.51])
    pose(sec - 15, x, y, z, { turn, roll, floor, wear: 0.071 + 0.019 * smooth(t, implosion, 42.546) })
    company(sec, t)
    effects(sec)
    wake?.(sec)
    next(sec - turnStart, orbit.angle, orbit.distance)
    rain(sec - turnStart)
    frameWith(d, camera(sec))
  }
}
