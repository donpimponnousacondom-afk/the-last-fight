import type { Performer } from '../battle/company'
import type { Retreat } from '../battle/rescue'
import { railPass, railStrokes } from './rail-passes'
import { runPhase } from '../battle/cast-motion'
import { gate, lockHands, meet, motion, spline } from './motion'
import { accent } from './impact'
import { releaseDrawing, scout } from './rail-forms'
import { platformKick, stationBeat } from './ascent'
import { extraction } from './rescue'
import { platform as y, smooth, type Stage } from './stage'
import { pressureSpeed } from '../battle/pressure'
import { railRanks, stationWaveSpeed } from './rail-ranks'

// Each exchange has an approach, a contact shared by two actual rigs,
// a hold and a release. The remaining ranks are hit by the expanding ring
// only after it has crossed their floor positions.
const left = spline([
  [18.4, -12.1],
  [20.75, -7.713],
  [22.12, 0.02],
  [22.776, 2.111],
  [22.829, 2.111],
])
const right = spline([
  [18.7, 22.731],
  [19.773, 21.464],
  [20.51, 18.998],
  [20.708, 19.086],
  [21.11, 18.174],
  [22.321, 7.094],
  [22.997, 4.817],
  [23.787, 4.582],
  [23.948, 4.522],
  [platformKick, 4.516],
  [24.199, 5.092],
  [24.401, 5.602],
  [24.512, 5.53],
  [25.02, 4.547],
])
export function sentry(t: number, side: number) {
  const lead = side > 0
  const x = (lead ? right : left)(t)[0]
  // Match the fall's first drawing and move into the rescue lane during
  // the arc. Sliding the root back at contact puts the hand out of reach.
  const lane = lead ? 10.434 + 0.117 * smooth(t, 22.98, 24.031) : 10.443
  const at = lead ? 25.02 : 22.786
  const z = lane + ((lead ? 9.848 : 10.46) - lane) * smooth(t, at, at + 0.643)
  const cycle = runPhase((x - (lead ? 22.731 : -12.1)) * -side, 'white')
  const base = motion('run', cycle)
  const key = scout(Math.min(at, t), x, lane, side, base)
  return { x, z, key, face: -side }
}

export function stationContact(hero: Performer, west: Performer, east: Performer, t: number) {
  const weight = (at: number) => gate(t - at, -0.103, -0.002, 0.003, 0.114)
  const check = lockHands(hero, east, weight(20.51), 1, 0)
  const catchA = meet(hero, west, weight(22.786))
  const catchB = lockHands(hero, east, weight(23.787), 0, 1)
  const finish = meet(hero, east, weight(25.02))
  return { check, catchA, catchB, finish }
}

export function inspectors(d: Stage, hero: Performer) {
  const west = d.cast('white'),
    east = d.cast('white')
  const rows = railRanks(d)
  const first = railPass(d, hero, west, sentry, true)
  const second = railPass(d, hero, east, sentry, false)
  const westPath: Retreat = {
    role: 'white',
    x: 0.07,
    floor: y,
    z: 10.443,
    exit: -8.923,
    arrival: 23.092,
    lift: 24.057,
    move: 24.487,
    clear: 26.047,
  }
  const eastPath: Retreat = {
    role: 'white',
    x: 6.389,
    floor: y,
    z: 10.551,
    exit: 18.45,
    arrival: 25.051,
    lift: 25.907,
    move: 26.493,
    clear: 28.616,
  }
  function retreat(path: Retreat, actor: Performer, side: number) {
    const at = side < 0 ? 22.786 : 25.02
    const base = sentry(at, side)
    const fall: Stage = {
      ...d,
      act(f, x, h, z, action, phase, opt) {
        const drawing =
          f === actor ? releaseDrawing(at + 0.784 * phase, phase, base.x, base.z, side) : undefined
        d.act(f, x, h, z, action, phase, { ...opt, drawing })
      },
    }
    return extraction(fall, path, actor)
  }
  const takeLeft = retreat(westPath, west, -1)
  const takeRight = retreat(eastPath, east, 1)
  const guard = d.spark([18.239, y + 1.176, 10.529], 1.18, 0xedfaf3, 19)
  const kick = accent(d, [4.421, y + 0.994, 10.553], 0.744, 1, 0xc0fff0)
  const clash = d.spark([3.864, y + 1.111, 10.571], 1.37, 0x6dffe7, 22)
  // Keep the afterglow just behind the wrist at its held contact. It
  // stays in world space even as the arm recoils out of the flash.
  const flash = accent(d, [2.199, y + 0.981, 10.418], 1.243, -1, 0xffdb94)
  const finish = accent(d, [4.461, y + 0.981, 10.493], 1.687, 1, 0x88ffec)
  const push = d.effect(2.246, y, 10.397, 0xfed48a)
  const wave = d.effect(4.241, y, 10.474, 0x65ffe3)
  const strokes = railStrokes(d)
  return (sec: number) => {
    const t = stationBeat(sec)
    const a = sentry(t, -1),
      b = sentry(t, 1)
    if (t < 22.786)
      d.act(west, a.x, y, a.z, a.key.action, a.key.phase, {
        face: 1,
        floor: y,
        visible: t >= 19,
        blend: a.key.blend,
        drawing: a.key.drawing,
      })
    if (t < 25.02)
      d.act(east, b.x, y, b.z, b.key.action, b.key.phase, {
        face: -1,
        floor: y,
        visible: t >= 18.667,
        blend: b.key.blend,
        drawing: b.key.drawing,
      })
    westPath.z = a.z
    eastPath.z = b.z
    takeLeft(t, 22.786, a.x)
    takeRight(t, 25.02, b.x)
    rows(t)
    const points = stationContact(hero, west, east, t)
    first(t)
    second(t)
    kick(sec - platformKick, 0.49)
    guard(sec - 20.51, 0.247).position.copy(points.check)
    clash(sec - 23.787, 0.222).position.copy(points.catchB)
    flash(sec - 22.786, 0.846)
    finish(sec - 25.033, 0.941)
    push(sec - 22.829, 0.494)
    wave(((t - 25.02) * stationWaveSpeed) / pressureSpeed, 0.866)
    strokes(sec)
  }
}
