import type { CastEdits } from '../studio/cast'
import { newActorTrack } from '../studio/tracks'

// Keep the full bumper-to-bumper silhouettes on the model during the orbit.
// Pairs are [route speed, arrival phase in seconds]. The cross street is red.
const lanes: Record<string, [number, number]> = {
  'car-01': [0.59, 0.38],
  'car-02': [0.565, 0.92],
  'car-03': [0.59, 1.23],
  'car-04': [0.55, 2.4],
  'car-05': [0.44, -2],
  'car-06': [0.44, 0],
  'car-07': [0.44, 0],
  'car-08': [0.42, -4],
  'car-09': [1, 0],
  'car-10': [1, 0],
  'car-11': [0.69, -2.8],
}

export function introTraffic(edits: CastEdits, seconds: number): CastEdits {
  // Coast to a stop as the camera dives below the road. Retiming each whole
  // track keeps the tyres and steering on the same clock as its body.
  const clock = seconds <= 3.6 ? seconds : 4.8 - Math.max(0, 6 - seconds) ** 2 / 4.8
  const take = { ...edits }
  for (const [id, [speed, phase]] of Object.entries(lanes)) {
    if (!edits[id]) take[id] = { ...newActorTrack(), speed: 0, phase: phase + speed * clock }
  }
  return take
}
