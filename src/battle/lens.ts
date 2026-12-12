import type { PerspectiveCamera, Vector3 } from 'three'
import { ease } from './cast-motion'
import type { Iris } from '../arrival/cutline'

// Focus is measured along the camera axis. The lens travels in reciprocal
// metres so that the amount of defocus changes smoothly from plane to plane.
export function focusTravel(a: number, b: number, q: number) {
  return 1 / ((1 - q) / a + q / b)
}

const pulse = (s: number, a: number, b: number, c: number, d: number) =>
  ease(a, b, s) * (1 - ease(c, d, s))
export function lensWeights(s: number) {
  const roofs = pulse(s, 32.801, 33.755, 39.407, 40.252)
  const avenue = pulse(s, 40.518, 41.232, 42.23, 43.074)
  const window = pulse(s, 48.975, 50.361, 53.102, 53.582)
  const cat = pulse(s, 50.383, 50.815, 51.118, 51.548)
  const orbit = pulse(s, 57.089, 58.512, 64.928, 65.402)
  const hand = pulse(s, 61.582, 63.853, 65.191, 65.305)
  const crown = pulse(s, 92.621, 93.402, 95.281, 96.242)
  const last = ease(115.714, 116.384, s)
  return { roofs, avenue, window, cat, orbit, hand, crown, last }
}

export function optics(
  s: number,
  camera: PerspectiveCamera,
  base: number,
  hero: Vector3,
  wrist: Vector3,
  cat: Vector3,
) {
  const w = lensWeights(s)
  const amount = Math.max(w.roofs, w.avenue, w.window, w.orbit, w.crown, w.last)
  if (amount < 0.0001) return
  const height = (v: Vector3) => Math.max(0.35, -v.clone().applyMatrix4(camera.matrixWorldInverse).z)
  let focus = focusTravel(base, height(hero), amount)
  const pip = Math.max(w.cat, w.last)
  if (pip > 0) focus = focusTravel(focus, height(cat), pip)
  if (w.hand > 0) focus = focusTravel(focus, Math.max(0.35, height(wrist) - 0.013), w.hand)
  // Project the practical lamp's pool into the lens, so a change of
  // yaw moves the pool with the window instead of painting a screen vignette.
  const hot = cat.clone().project(camera)
  const paneHeight = (0.5 * camera.projectionMatrix.elements[5]) / height(cat)
  const scenery =
    17 * w.roofs + 12 * w.avenue + 32 * w.window + 8 * w.orbit + 12 * w.hand + 14 * w.crown + 39 * w.last
  const crowd = 7.6 * w.orbit + 15 * w.hand
  // Preserve the line of action while the focus settles on the wrist.
  const primary: Iris = { focus, aperture: 21 * pip + 10 * w.hand, limit: 5.7 * pip + 1.65 * w.hand }
  const company: Iris = { focus, aperture: crowd, limit: 13.6 }
  return {
    focus,
    primary,
    company,
    glass: {
      aperture: scenery,
      weight: amount,
      exposure: 0.31 * w.roofs + 0.17 * w.avenue + 0.14 * w.window + 1.092 * w.last,
      shoulder: 0.27 * w.roofs + 0.54 * w.avenue + 0.22 * w.window + 0.14 * w.crown + 0.42 * w.last,
      lamp: [0.5 + 0.5 * hot.x, 0.5 + 0.5 * hot.y + paneHeight * 0.17, paneHeight, w.last],
    },
  }
}
