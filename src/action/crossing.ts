import { makeSign } from '../battle/hand'
import type { Performer } from '../battle/company'
import { road, smooth, peak, span, arc, type Stage } from './stage'
import { crossingEndClock, release, stopZ, turnEnd, turnStart } from './orbit'
import { braceAt, drawCircle, palmOnRoad } from './circle-motion'
import type { Track } from '../silk/patterns'

// Slow the body almost to a stop. The scarf still breathes, and the eye
// can move freely between figures without advancing their local clocks.
export const crossPose: Track = (t) => {
  const arch =
    0.411 * smooth(t, 0.654, 2.573) + 0.185 * smooth(t, 2.391, 5.668) + 0.404 * smooth(t, 5.618, 8.059)
  const hop = span(t, release + 0.093, release + 2.457)
  const flight = 0.443 * arc(hop)
  const land = t > release + 2.457
  const descent = 1 - smooth(t, -0.173, 0.413)
  const touch = t < 0.97
  const action = touch || land ? 'land' : 'sway'
  const phase = touch ? span(t, 0.327, 0.97) : land ? smooth(t, release + 2.457, release + 3.777) : arch
  const gust = peak(t, release + 0.124, 0.432),
    slow = smooth(t, 1.58, 2.947) - smooth(t, 10.538, 11.459)
  const lostTime = 1.081 * (turnEnd - turnStart) - crossingEndClock
  const clock = 1.081 * t - Math.min(0.87 * Math.max(0, t - 2.382), lostTime)
  return {
    action,
    phase,
    drawing: drawCircle(t, action, phase),
    clock,
    seed: 1.074,
    root: [
      -1.534 * (1 - smooth(t, -0.312, 0.568)) * (1 - smooth(t, 0.129, 0.413)),
      flight + descent * 2.35,
      0,
    ],
    lift:
      0.39 * peak(t, 1.542, 0.516) +
      0.346 * slow -
      0.371 * peak(t, 7.064, 0.739) +
      0.26 * peak(t, 9.626, 0.672) +
      0.857 * gust -
      0.329 * peak(t, 13.43, 0.34),
    wind: 1.17 - 0.403 * slow + 0.744 * gust + 0.33 * peak(t, 12.567, 0.916),
    gusts: [
      { centre: [0.12, 0.018, 0.128], start: 0.394, strength: 0.496 },
      { centre: [0.836, 1.394, 0], start: 1.867, strength: 0.401 },
      { centre: [0.395, 1.486, 0.321], start: release, strength: 1.426 },
      { centre: [0.18, 0.219, 0], start: 13.193, strength: 0.65 },
    ],
  }
}

export function crossing(d: Stage, hero: Performer) {
  const sign = makeSign(hero, release)
  const flare = d.spark([0, 0, 0], 0.273, 0xb6ffff, 18)
  const touch = d.spark([0.397, road + 0.046, stopZ - 0.157], 0.501, 0xace2f7, 12)
  const rings = [0, 1].map((j) => {
    const rim = d.orbit(
      palmOnRoad.x,
      road + 0.017 + j * 0.004,
      stopZ + palmOnRoad.z,
      0.427,
      0.42,
      0.009 + j * 0.002,
      0x5ca7bf,
      0,
      1.27 * j,
      (1.67 + j * 0.082) * Math.PI,
    )
    rim.rotateX(-Math.PI / 2)
    return rim
  })
  d.ends(sign.dispose)
  return (t: number) => {
    touch(t - 0.413, 0.221)
    for (const [j, rim] of rings.entries()) {
      const elapsed = span(t, braceAt + j * 0.237, 4.733 + j * 0.273)
      rim.visible = elapsed > 0 && elapsed < 1
      rim.scale.setScalar(0.143 + 0.862 * elapsed)
      rim.position.y = road + 0.036 - 0.043 * elapsed * elapsed
    }
    const knot = sign.sample(t, d.b.gesture.angle)
    flare(t - 9.886, 0.419).position.copy(knot)
    return knot
  }
}
