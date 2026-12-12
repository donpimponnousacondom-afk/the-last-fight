import { page, paintKey } from './linework'
import { arc, road, smooth, span } from './stage'
import type { Key } from '../silk/patterns'

// The first three Yellows have a real ledge to push off. The leader
// crosses the curb, the other two leave opposite ends of the awning.
// Supports match Coffee's 3.48 m facade and the sloped green canvas.
export const coffeeEntry = [
  {
    start: 32.938,
    land: 33.404,
    join: 33.562,
    x: -22.37,
    y: 0.163,
    z: 6.893,
    end: -21.439,
    lift: 1.291,
  },
  {
    start: 33.151,
    land: 33.737,
    join: 33.881,
    x: -22.046,
    y: 3.021,
    z: 4.091,
    end: -21.641,
    lift: 1.392,
  },
  {
    start: 33.404,
    land: 33.866,
    join: 34.005,
    x: -20.034,
    y: 3.022,
    z: 4.091,
    end: -21.684,
    lift: 1.052,
  },
] as const

// Hold both soles for the push, close the knees on the way down,
// then load the street foot before blending into the chasing stride.
// prettier-ignore
const descend = page('yellow',[
 [-.43,-.033,.668,.436,.272,[-.371],[.358],[-.436,-.254],[.399,-.15]],
 [-.187,.036,.43,1.076,.224,[-.371],[.358],[-.532,.058],[.417,-.321]],
 [0,.068,.646,.719,.206,[-.328,.17,-.74],[.358],[-.574,.139],[.493,-.111]],
 [.168,.042,.849,.377,.062,[-.521,.32,-1.099],[.376,.299,-.257],[-.539,-.044],[.513,.139]],
 [.467,.028,.833,.314,.161,[-.378,.481,-1.267],[.477,.368,-.28],[-.533,-.251],[.593,.177]],
 [.745,.025,.826,.535,.389,[-.562,.32,-.957],[.409,.158,.09],[-.486,-.25],[.563,-.016]],
 [1,.067,.694,.776,.3,[-.496,.158,-.437],[.391],[-.548,-.114],[.467,-.119]],
 [1.106,.102,.434,1.095,.523,[-.464],[.391],[-.561,.122],[.502,-.181]],
 [1.262,.147,.647,.628,.256,[-.344,.068,-.018],[.391],[-.473,-.213],[.52,-.088]],
])

export function coffeeDrop(i: number, t: number, laneX: number, laneZ: number, key: Key) {
  const mark = coffeeEntry[i]
  const u = span(t, mark.start, mark.land)
  const time = (t - mark.start) / (mark.land - mark.start)
  const join = smooth(t, mark.land, mark.join)
  const z = mark.z + (laneZ - mark.z) * u
  const x = mark.x + (mark.end - mark.x) * u
  const pose = descend(time)
  return {
    x: x + (laneX - x) * join,
    y: mark.y + (road - mark.y) * u + mark.lift * arc(u),
    z,
    turn: (i === 0 ? -0.126 : i === 1 ? 0.144 : -0.092) * (1 - join),
    key: paintKey(key, 'yellow', pose, 1 - smooth(t, mark.land + 0.036, mark.join)),
    floor: u === 0 ? mark.y : i === 0 || u > 0.48 ? road : undefined,
  }
}
