import { Vector3 } from 'three'
import { blocking, duration, frameRate, perform } from '../arrival/performance'
import { samplePose } from '../battle/cast-motion'
import type { Project } from '../studio/project'
import { smooth } from './stage'

// Match the 18 s train performance to the first 15 s of the long take.
// There are 1080 frames but only 1079 intervals. Ease that one frame out
// of the last stride so it doesn't turn into a held exposure at F900.
export const trainRate = 1.2
export const arrivalFrame = (p: Pick<Project, 'fps' | 'length'>, sec: number) => {
  const scale = p.fps * trainRate
  return sec * scale - (15 * scale - (p.length - 1)) * smooth(sec, 14.4, 15)
}
const finish = duration - 1 / frameRate
export const trainTime = (sec: number) => finish + (sec - 15) * trainRate
export const arrivalEnd = blocking(finish)

// Continue the live stride through the pivot instead of dissolving from
// a still. Even during double support the planted foot is a world mark.
export function continueWalk(sec: number, x: number, z: number, turn: number) {
  const from = blocking(trainTime(sec))
  const w = smooth(sec, 15, 15.38)
  return [from.x + (x - from.x) * w, from.z + (z - from.z) * w, from.yaw + (turn - from.yaw) * w]
}
const up = new Vector3(0, 1, 0)
export function arrivalDrawing(sec: number, x: number, z: number, turn: number) {
  const p = perform(trainTime(sec))
  const pose = samplePose('hero', 'idle', 0)
  const offset = new Vector3(p.origin.x - x, 0, p.origin.z - z)
  const local = (v: Vector3) => v.add(offset).applyAxisAngle(up, -turn)
  for (const name of ['hip', 'shoulder', 'head', 'neck', 'knot'] as const)
    pose[name].copy(local(p[name]))
  for (const i of [0, 1]) {
    for (const name of ['start', 'elbow', 'wrist'] as const)
      pose.arms[i][name].copy(local(p.arms[i][name]))
    for (const name of ['socket', 'knee', 'ankle', 'toe'] as const)
      pose.legs[i][name].copy(local(p.legs[i][name]))
  }
  return pose
}
