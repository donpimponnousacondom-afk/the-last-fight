import { cameraAt } from '../studio/tracks'
import type { Project } from '../studio/project'
import { ease } from '../battle/cast-motion'
import { home, peak, smooth, type Play, type Stage } from './stage'
import { exitRoute, firstStep, lastStep } from './ascent'
import { arrivalFrame } from './arrival-walk'
import { introTraffic } from './intro-traffic'
import { railCamera, stationFrame } from './rail-camera'
import { inspectors } from './inspectors'
import { streetFabric } from './street-motion'
import { turnStart } from './orbit'
import { continueTrainSilk } from './train-silk'

// The train's live rig and the opening study use the same camera track.
// The next track begins at that exact frame, inside the cutaway.
export function platformShots(d: Stage, p: Project): Play {
  const { b, n, m, cast, tailor } = d
  if (n <= 5)
    return (_t, _u, sec) => {
      const f = arrivalFrame(p, sec)
      const view = cameraAt(p.keys, f) ?? p.camera
      m.stage.tick(f, p.fps, introTraffic(p.edits, f / p.fps))
      m.stage.character.matchSwatches(smooth(sec, 14.457, 14.983))
      m.stage.reverseAngle(ease(-0.4, -2.14, view.position[1]) * ease(18.9, 14.4, view.position[2]))
      b.aim(view.position, view.target, view.fov, view.roll, p.blur)
    }
  const hero = cast('hero')
  const rail = railCamera(p)
  const pose = tailor(hero, streetFabric, false, turnStart - 15, continueTrainSilk)
  const white = inspectors(d, hero)
  return (_s, _u, sec) => {
    const route = exitRoute(sec)
    const stair = sec >= firstStep && sec < lastStep
    const floor = stair ? -0.0325 - (39 - 4 * Math.floor(route.step)) * 0.1725 : route.y
    pose(sec - 15, route.x, route.y, route.z, {
      turn: route.turn,
      floor,
      wear: 0.071 * smooth(sec, 20.51, 20.692),
    })
    m.stage.reverseAngle(1 - smooth(sec, 16.186, 16.743))
    m.evacuate(Math.min(27.5, sec))
    m.windowAt(sec, 0, home)
    m.pane.pose(sec, 0, peak(sec, 15.58, 0.113) + peak(sec, 15.965, 0.13))
    m.coach(sec, 0, [-4.5, 0.035, 8.43], 0, 1 - smooth(sec, 16.91, 18.897))
    m.fleet()
    m.mailbox(sec, 0, [-3, 0.16, 5.51])
    white(sec)
    stationFrame(d, rail, sec)
  }
}
