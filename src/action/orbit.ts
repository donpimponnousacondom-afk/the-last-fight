import { recoil } from './motion'
import { ease } from '../battle/cast-motion'

// Polar coordinates stay continuous across the reverse side of the block.
// A monotone Hermite curve lets the trolley pass through marks at speed
// but never overrun a mark on the hand insert or the overhead reversal.
export const stopZ = 10.12
export const release = 10.75
export const turnStart = 54.5
export const turnEnd = 70
// Scarf simulation time at the end of the orbit, six seconds before Red.
export const crossingEndClock = 9.552
// second, orbit rad, radius, elevation m, aim y, FOV, roll, aim x
const keys = [
  [0, 0.38, 10.22, 3.8, 1.35, 37, -3.18, -1.23],
  // Hold a readable profile as the three cold streaks arrive. The camera
  // passes the shoulder only after the wrist has taken the weight.
  [1.32, 0.061, 8.35, 1.337, 1.145, 35.6, 1.83, -0.141],
  [2.4, -0.212, 6.814, 0.506, 0.898, 36.64, 4.52, -0.088],
  [3.305, -0.151, 6.017, 0.429, 0.891, 36.981, 1.235, -0.091],
  [4.52, 1.214, 4.835, 1.58, 0.961, 42.45, -8.21, 0],
  [5.93, 3.11, 4.34, 3.82, 1.136, 43.32, -14.13, 0],
  // Look down the trailing cloth on the reverse side. Let the head
  // break the horizon before the trolley drops to hand height.
  [7.03, 4.698, 3.443, 2.452, 1.218, 43.71, -4.57, 0],
  [8.14, 5.931, 2.633, 0.877, 1.306, 39.16, 3.31, 0.037],
  // Carry past the original axis so a dark gap in the airborne rank
  // frames the two fingertips all the way through the hand sign.
  [9.42, 6.432, 1.88, 1.32, 1.444, 35.36, 0.357, 0.118],
  [10.26, 6.468, 1.747, 1.402, 1.476, 33.88, 0, 0.136],
  [10.734, 6.479, 1.677, 1.435, 1.475, 33.76, 0, 0.136],
  [10.91, 6.497, 3.76, 1.209, 1.21, 41.43, -1.37, 0.108],
  [11.458, 6.551, 9.73, 2.051, 1.047, 51.58, -7.583, 0.057],
  [12.034, 6.631, 16.33, 9.517, 1.276, 54.64, -11.811, 0],
  [12.975, 6.816, 7.63, 24.036, 1.239, 53.79, 4.48, 0],
  [13.436, 6.746, 8.54, 24.26, 1.154, 52.92, 12.765, 0],
  [14.55, 6.376, 14.064, 8.919, 0.969, 43.204, 1.8, 0],
  [15.5, 6.094, 7.236, 1.893, 0.924, 32.584, -1.45, -0.58],
]
export function orbitAt(t: number) {
  const i = Math.max(
    0,
    Math.min(
      keys.length - 2,
      keys.findLastIndex((r) => r[0] <= t),
    ),
  )
  const a = keys[i],
    b = keys[i + 1],
    h = b[0] - a[0]
  const w = Math.min(1, Math.max(0, (t - a[0]) / h)),
    q = 1 - w
  const slope = (j: number, k: number) => (keys[j + 1][k] - keys[j][k]) / (keys[j + 1][0] - keys[j][0])
  function tangent(j: number, k: number) {
    // Match the resting tangents of the incoming crane and the next run.
    if (j === 0 || j === keys.length - 1) return 0
    const l = slope(j - 1, k),
      r = slope(j, k)
    return l * r > 0 ? (2 * l * r) / (l + r) : 0
  }
  const value = (k: number) =>
    a[k] * q * q * (1 + 2 * w) +
    b[k] * w * w * (1 + 2 * q) +
    h * (tangent(i, k) * w * q * q - tangent(i + 1, k) * w * w * q)
  return {
    angle: value(1),
    distance: value(2),
    height: value(3),
    aimY: value(4),
    fov: value(5),
    roll: value(6),
    aimX: value(7),
  }
}

// The heel lands before the knee folds. Leave the lens completely
// quiet for the suspended streaks and for the hand close-up.
export function orbitCamera(t: number) {
  const { angle, distance, height, aimX, aimY, roll, fov } = orbitAt(t)
  return recoil(
    {
      position: [Math.sin(angle) * distance, height, stopZ + Math.cos(angle) * distance],
      target: [aimX, aimY, stopZ],
      fov,
      roll,
      blur:
        28 +
        42 * (ease(1.026, 3.211, t) - ease(6.478, 8.319, t)) +
        10 * (ease(2.41, 9.358, t) - ease(0.713, 3.682, t - release)),
    },
    t,
    [
      [0.413, 0.366],
      [release, 1.613],
      [release + 2.506, 0.619, -1],
    ],
  )
}
