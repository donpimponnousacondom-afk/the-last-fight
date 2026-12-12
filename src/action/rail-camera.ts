import { trainRate } from './arrival-walk'
import { cameraAt } from '../studio/tracks'
import type { Project } from '../studio/project'
import { frameWith, lens, recoil, type LensKey } from './motion'
import { firstStep, lastStep, footZ, platformContacts, platformKick, stairX, stepTime } from './ascent'
import type { Stage } from './stage'

const beats = [
  ...platformContacts,
  platformKick,
  ...Array.from({ length: 11 }, (_, i) => stepTime(i)),
].map(
  (t, i) =>
    [t, t >= firstStep ? 0.108 : t === platformContacts[3] ? 0.915 : 0.563, i % 2 ? -1 : 1] as const,
)

// Keep the inspector and the projected silhouette checks on the identical
// shaken camera, including the small footfall impulses up the staircase.
export function stationFrame(d: Pick<Stage, 'dolly'>, rail: ReturnType<typeof railCamera>, sec: number) {
  frameWith(d, rail(sec))
}

// The origin of the platform tracking shot is the last sample of the
// arrival. From there the lens travels around the pillar, through the open
// side of the model, past the girder and up beside the actual stairwell.
export function railCamera(p: Project) {
  const first = cameraAt(p.keys, p.length - 1) ?? p.camera
  const stairs: LensKey[] = [
    [firstStep, 27.749, -3.527, 15.011, stairX, -5.656, footZ, 34.424, 1.14, 36],
    [stepTime(1), 28.239, -1.753, 11.284, 22.841, -4.984, 8.697, 35.891, 2.63, 31],
    [stepTime(2.5), 27.674, 0.06, 7.421, 22.841, -3.935, 7.119, 33.628, 3.713, 37],
    [stepTime(4.5), 26.931, 1.432, 5.616, 22.811, -2.665, 5.26, 32.629, 3.337, 39],
    [stepTime(5.55), 25.311, 2.852, 5.691, 22.811, -1.89, 4.36, 32.632, 2.623, 37],
    [stepTime(6.89), 24.099, 3.582, 5.134, 22.831, -0.923, 2.943, 34.871, 1.913, 35],
    [stepTime(8.43), 24.245, 4.622, 3.975, 22.815, 0.114, 1.384, 35.187, 0.245, 36],
    // Crest above both globe lights. Keep the lamp on the near parapet
    // under his feet when the running line crosses the corner.
    [lastStep, 24.35, 6.238, 2.843, 22.717, 1.09, -0.166, 32.714, -2.613, 33],
  ]
  const follow = lens([
    [15, ...first.position, ...first.target, first.fov, first.roll, p.blur],
    [15.393, 12.832, -5.561, 6.543, 16.843, -5.54, 8.652, 39.161, 0.716, 41],
    [15.975, 12.84, -5.823, 10.43, 17.093, -5.529, 8.96, 34.472, 2.494, 44],
    [16.609, 14.463, -5.593, 17.773, 17.319, -5.518, 10.186, 29.38, 1.859, 39],
    [17.355, 20.69, -0.343, 37.57, 13.583, -3.075, 9.599, 33.218, -0.84, 28],
    [17.992, 23.41, 6.141, 48.83, 8.987, -0.042, 8.85, 36.73, -1.379, 22],
    [18.472, 23.728, 6.515, 47.51, 8.714, 0.127, 8.3, 36.548, -1.579, 23],
    [19.053, 20.372, -1.199, 32.083, 15.429, -3.053, 9.461, 34.221, 1.193, 32],
    [19.733, 17.049, -5.423, 21.816, 18.417, -5.364, 10.371, 30.575, 1.668, 37],
    // Give the hanging Lafayette St sign space above the first contact.
    [20.482, 17.138, -5.759, 16.819, 18.133, -5.444, 10.38, 32.87, -1.421, 41],
    [20.82, 16.11, -5.667, 18.42, 16.724, -5.487, 10.4, 31.694, -2.498, 39],
    [21.276, 12.694, -5.926, 21.836, 13.409, -5.519, 10.37, 30.16, -0.776, 38],
    [21.923, 7.43, -5.942, 22.452, 7.72, -5.628, 10.48, 30.73, 0.242, 33],
    [22.482, 4.197, -5.632, 19.806, 3.821, -5.666, 10.502, 30.477, 1.472, 40],
    [22.792, 2.764, -5.951, 17.428, 2.964, -5.726, 10.433, 31.248, 1.109, 45],
    [23.008, 2.086, -5.682, 18.828, 3.065, -5.349, 10.307, 32.986, -1.239, 39],
    [23.243, 1.981, -5.676, 18.967, 3.217, -5.502, 10.317, 32.47, -2.638, 38],
    [23.798, 3.952, -5.788, 17.104, 3.636, -5.693, 10.47, 30.764, -1.827, 42],
    [24.193, 5.238, -5.727, 18.984, 3.623, -5.357, 10.43, 32.707, 1.8, 41],
    [24.42, 5.449, -5.615, 18.763, 3.238, -5.553, 10.43, 31.73, 2.183, 41],
    [24.98, 3.613, -5.989, 16.616, 3.812, -5.664, 10.513, 32.58, 0.837, 45],
    [25.507, 3.888, -5.626, 22.982, 3.559, -5.382, 10.332, 33.398, -1.945, 37],
    [25.841, 5.664, -5.773, 23.814, 6.071, -5.292, 10.449, 32.74, -2.493, 31],
    [26.177, 10.223, -5.976, 20.178, 11.612, -5.692, 10.478, 31.147, -0.73, 35],
    [26.716, 18.45, -5.591, 19.34, 18.756, -5.627, 10.431, 31.212, 1.672, 37],
    [27.093, 24.212, -5.032, 18.164, 21.915, -5.642, 10.352, 32.913, 1.923, 36],
    ...stairs,
    [29.704, 21.165, 8.659, 3.243, 21.462, 1.166, -0.765, 30.918, -2.037, 36],
    [30, 25.494, 6.237, 8.552, 19.947, 1.257, 1.043, 31.172, -3.236, 32],
    [30.391, 25.186, 4.118, 14.861, 18.312, 1.171, 5.864, 31.647, -4.799, 33],
    [30.778, 22.821, 2.243, 20.537, 16.831, 1.241, 10.696, 33.467, -3.649, 32],
    [31.149, 14.533, 2.183, 23.61, 12.977, 1.359, 13.075, 31.627, -1.06, 36],
    [31.614, 8.815, 1.421, 22.673, 8.444, 1.201, 13.019, 31.457, 1.971, 33],
    [31.965, 5.227, 1.345, 20.716, 5.173, 1.056, 13.178, 32.148, 1.211, 42],
    // Open above the shoulder. The first two figures clear the hero on
    // separate arcs, still turning in the air as the next one arrives.
    [32.182, 3.927, 1.472, 23.617, 3.116, 1.458, 13.237, 34.948, -1.647, 34],
    [32.404, 0.351, 1.342, 22.856, 0.098, 1.575, 13.122, 34.686, -1.133, 41],
    [32.635, -3.062, 1.463, 23.773, -3.666, 1.539, 12.97, 33.912, 1.912, 34],
    [32.842, -7.047, 1.366, 22.894, -6.711, 1.349, 13.021, 34.598, 2.727, 33],
    [33.09, -12.56, 4.768, 27.618, -12.62, 3.762, 12.332, 35.72, -3.113, 31],
    [100 / 3, -16.463, 2.512, 25.123, -17.502, 2.061, 11.89, 27.191, -0.542, 29],
  ])
  // Continue the train lens at its incoming velocity. This Hermite
  // tangent falls away at the next authored mark without moving it.
  const epsilon = 0.001
  const previous = cameraAt(p.keys, p.length - 1 - epsilon) ?? first
  return (sec: number) => {
    const view = follow(sec)
    if (sec > 15 && sec < 15.393) {
      const dt = sec - 15
      const w = (dt * (1 - dt / 0.393) ** 2 * p.fps * trainRate) / epsilon
      for (const key of ['position', 'target'] as const)
        for (let i = 0; i < 3; i++) view[key][i] += (first[key][i] - previous[key][i]) * w
      view.fov += (first.fov - previous.fov) * w
      view.roll += (first.roll - previous.roll) * w
    }
    if (sec > 15.31 && sec < 16.61) {
      // Travel between the moving commuter and the green column. The
      // pillar passes once across the scarf. Compensate the shorter eye
      // distance so this doesn't punch in on the following shoe plant.
      const distance = () =>
        Math.hypot(
          view.position[0] - view.target[0],
          view.position[1] - view.target[1],
          view.position[2] - view.target[2],
        )
      const before = distance()
      const around = Math.sin((Math.PI * (sec - 15.31)) / 1.3) ** 2
      view.position[0] += 1.722 * around
      view.target[1] -= 0.073 * around
      // As the trailing fold swings out towards the lens, allow it
      // some negative space on the left of the moving silhouette.
      const lead = 0.427 * Math.sin((Math.PI * (sec - 15.31)) / 0.873) ** 2
      if (sec < 16.183) {
        const dx = view.target[0] - view.position[0]
        const dz = view.target[2] - view.position[2]
        const shift = lead / Math.hypot(dx, dz)
        view.target[0] += shift * dz
        view.target[2] -= shift * dx
      }
      const rad = Math.PI / 360
      view.fov = Math.atan((Math.tan(view.fov * rad) * before) / distance()) / rad
    }
    return recoil(view, sec, beats)
  }
}
