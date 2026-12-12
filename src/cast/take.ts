import { cycle, profiles, type RelicId } from '../battle/company'
import { clamp, ease, type Role, type Action } from '../battle/cast-motion'
import type { Key, Track } from '../silk/patterns'
import { crossPose } from '../action/crossing'
import { rivalTrack } from '../action/home'
import { carryOut } from '../silk/direction'
export type Signature = 'cross' | 'rescue' | 'launch'
export const special: Record<Role, Signature> = {
  hero: 'cross',
  white: 'rescue',
  yellow: 'rescue',
  blue: 'rescue',
  red: 'launch',
}
export const inBattle: Record<Role, number> = {
  hero: 3888,
  white: 1428,
  yellow: 1944,
  blue: 4319,
  red: 6935,
}
export type Cue = Signature | 'cycle' | 'wave' | 'fall' | 'ascend' | 'pass'
export type Wardrobe = {
  role: Role
  action: Action
  mode: Cue
  items: RelicId[]
  energy: number
  wind: number
  focus: RelicId
}
export const signature: Record<Role, RelicId[]> = {
  hero: [],
  white: ['double-take', 'third-rail'],
  yellow: ['rush-hour'],
  blue: ['blue-hour'],
  red: ['black-crown'],
}
export const defaultFocus: Record<Role, RelicId> = {
  hero: 'double-take',
  white: 'double-take',
  yellow: 'rush-hour',
  blue: 'blue-hour',
  red: 'black-crown',
}
export const contact = 0.52
export const captions: Record<Cue, string> = {
  cycle: 'Movement',
  wave: 'Shockwave',
  fall: 'Fall',
  ascend: 'Overdrive',
  pass: 'Handoff',
  cross: 'Crossing',
  rescue: 'Rescue',
  launch: 'Ring out',
}
export function direct(state: Wardrobe) {
  const { mode, wind, energy, action, role } = state
  const boost = energy / 100,
    air = wind / 100
  const pace = profiles[role].tempo
  // Play the original animation with its pre-roll. A study opened at the
  // contact frame retains the exact fabric history of the stage performance.
  if (mode === special[role]) {
    const cross = mode === 'cross',
      rescued = mode === 'rescue'
    const start = cross ? 6.75 : rescued ? 2.45 : 5.5
    const frames = cross ? 402 : rescued ? 273 : 234
    const at: Track = (t) => {
      const key: Key = cross
        ? crossPose(t)
        : role === 'red'
          ? rivalTrack(t)
          : carryOut(t, role === 'hero' ? 'blue' : role)
      return { ...key, wind: (key.wind ?? 1) * air, power: boost + (1 - boost) * (key.power ?? 0) }
    }
    return { start, at, frames, duration: frames / 60, repeat: false }
  }
  const repeat = mode === 'cycle' && action !== 'rise' && action !== 'fall'
  const beats = repeat ? Math.ceil((2.94 * pace) / cycle[action]) : 1
  const duration =
    mode === 'pass'
      ? 3.061
      : mode === 'wave'
        ? 3.398
        : mode === 'fall'
          ? 4.291
          : mode === 'ascend'
            ? 4.219
            : action === 'rise'
              ? 2.678
              : action === 'fall'
                ? 3.975
                : (beats * cycle[action]) / pace
  const frames = Math.round(60 * duration)
  const loop = frames / 60
  const at: Track = (t: number): Key => {
    const live = Math.max(t, 0)
    const common = { wind: air, power: boost, seed: 0.821 }
    if (mode === 'pass')
      return {
        ...common,
        action: 'brace',
        phase: 0.421 * ease(0, 0.739, t) + 0.532 * ease(1.9, 3.019, t),
        lift: 0.57 * Math.sin(Math.PI * ease(0.673, 1.81, t)),
      }
    if (mode === 'wave' || mode === 'fall') {
      const fall = mode === 'fall'
      const q = clamp((t - 0.725) / 1.871)
      return {
        ...common,
        action: fall ? 'fall' : 'brace',
        phase: fall ? q : ease(0.491, 2.77, t),
        gusts: [{ centre: [1.614, 0.04, 0], start: contact, strength: 0.642 + boost * 0.627 }],
        lift: 0.131 * Math.sin(t * 2.381),
        power: boost * (1 - 0.941 * ease(0.681, 2.14, t)),
      }
    }
    if (mode === 'ascend')
      return {
        ...common,
        action: 'ascend',
        phase: 0.643 * ease(0.023, 1.881, live) + 0.357 * ease(3.017, 4.212, live),
        power: ease(0.287, 1.606, t) * (1 - ease(3.041, 4.136, t)),
        gusts: [{ centre: [0.032, 0.064, 0], start: 0.774, strength: 0.532 }],
      }
    if (!repeat) return { ...common, action, phase: clamp((t - 0.186) / 1.89) }
    const phase = (beats * t) / loop
    return {
      ...common,
      action,
      phase,
      power:
        action === 'ascend'
          ? Math.max(
              boost,
              ease(0.067, 0.37, phase - Math.floor(phase)) *
                (1 - ease(0.71, 1, phase - Math.floor(phase))),
            )
          : boost,
    }
  }
  return { at, frames, duration: loop, repeat, start: 0 }
}
