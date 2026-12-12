import { PointLight, Vector3 } from 'three'
import { rivalLead } from './rival-motion'
import { echoLead, lastEcho } from './last-echo'
import { silverWake } from './silver'
import { mercury } from './rain'
import { crossing, crossPose } from './crossing'
import { frameWith } from './motion'
import { release, orbitAt, orbitCamera, stopZ, turnEnd, turnStart } from './orbit'
import { firmament } from './firmament'
import { rupture } from './rupture'
import { encircle } from './encircle'
import { road, peak, smooth, type Stage, type Play } from './stage'

export function wreck(d: Stage) {
  const { m } = d
  // The shared vehicle simulation continues across this orbit, the
  // blue rescue and Red's entrance without re-spawning the fleet.
  return (t: number) => {
    const age = t - release
    const stretch = 0.045 * smooth(t, 7.818, 10.782)
    const blast = smooth(age, 0.447, 1.933)
    const rest = smooth(age, 2.391, 4.717)
    // The masonry breaks first. Let the foundations rebound into their
    // sockets before the street opens. The full lift belongs to the crown.
    m.buildings.pose((0.101 + stretch + 0.127 * blast) * (1 - rest), 0.283 + 0.389 * blast + 0.32 * rest)
  }
}
export function domain(d: Stage): Play {
  const hero = d.cast('hero')
  const exit = turnEnd - turnStart
  const pose = d.tailor(hero, rivalLead, false, 88 - turnStart)
  const sign = crossing(d, hero)
  const rain = mercury(d)
  const silver = silverWake(d)
  const cast = encircle(d)
  const after = lastEcho(d, hero)
  const open = rupture(d)
  const seal = firmament(d)
  const set = wreck(d)
  const light = new PointLight(0xb7ecff, 0, 21, 2)
  const ray = new Vector3(0, 1.736, stopZ)
  d.temp.add(light)
  return (_s, _u, sec) => {
    const t = sec - turnStart
    const age = t - release
    const storm = smooth(t, 2.41, 9.358) - smooth(age, 0.713, 3.682)
    const { angle, distance } = orbitAt(t)
    d.b.finish.storm = 0.986 * storm
    d.b.finish.crowd = 0.352 * (smooth(t, 0.84, 2.125) - smooth(age, 0.568, 2.144)) + 0.648 * storm
    d.b.finish.imprint = age
    d.b.finish.edge = 1 + 0.372 * peak(t, 9.909, 0.192) + 1.137 * peak(age, 0, 0.165)
    set(t)
    cast(t, angle, distance)
    const [x, y] = crossPose(t).root!
    const echo = echoLead(t - exit)
    pose(t, t <= exit ? x : echo.x, road + y + echo.step, t <= exit ? stopZ : echo.z, {
      turn: echo.turn,
      floor: road,
      wear: 0.09,
    })
    const knot = sign(t)
    light.position.lerpVectors(knot, ray, smooth(age, 0, 0.547))
    light.intensity =
      2.86 * peak(t, 9.903, 0.084) +
      0.531 * storm +
      147 * peak(age, 0.182, 0.323) +
      59 * peak(age, 1.159, 0.712)
    rain(t)
    silver(t)
    open(t)
    seal(t)
    frameWith(d, orbitCamera(t))
    after(t - exit)
  }
}
