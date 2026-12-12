import { firstKick, implosion } from '../battle/motor'
import { throwAt } from './bounds'
import { fracture, splitSurface, splitHeight } from './impact'
import { echoContact } from './last-echo'
import { release, stopZ, turnEnd, turnStart } from './orbit'
import { crossingHit, release as lift } from './rival-duel'
import { amber, home, road, smooth, type Stage } from './stage'
import { echoCounter, expressClash } from './street-motion'

// A cast change must never rebuild the road as it was before the fight.
// Each distinct event has a stable seed independent of the current actors,
// and is evaluated on the same global clock in every pool that sees it.
export const pavingHeight = road + splitHeight + 0.005
export function aftermath(d: Stage) {
  const shock = [
    d.effect(-7.614, 0.11, 13.232, 0x61d9ff, 498),
    d.effect(5.43, road, 12.681, amber, 499),
    d.effect(-0.49, 0.08, 12.625, amber, 500),
    // Keep the undersides of loose pavers above the street fissure. The
    // reflector looks at them from below and sees both rain-film layers.
    d.effect(0.102, pavingHeight, 13.1, amber, 501),
    d.effect(-5.914, 9.816, 5.053, 0x8bddff, 502),
    d.effect(0, road + 0.042, stopZ, 0xb6efff, 581),
    d.effect(-2.532, road, 13.119 - 0.179, 0xffcb66, 612),
  ]
  const times = [
    throwAt,
    firstKick,
    implosion,
    expressClash,
    echoCounter,
    turnStart + release,
    turnEnd + echoContact + 0.059,
  ]
  const gain = [0.577, 0.918, 0.638, 0.699, 0.253, 0.995, 0.69]
  const chips = fracture(d, -0.287, 0.186, 12.17, 437, -1)
  const cracks = splitSurface(d, -0.287, road, 12.29, 3.717)
  return (s: number) => {
    const submerge = smooth(s, crossingHit - 0.071, crossingHit + 0.728)
    for (const [i, at] of times.entries()) {
      const layer = shock[i](s - at, gain[i])
      const y = [0.11, road, 0.08, pavingHeight, 9.816, road + 0.042, road][i]
      layer.position.y = y - (i === 4 ? 0 : 0.49 * submerge)
      if (i === 4) layer.scale.setScalar(0.627)
      if (s >= lift) layer.visible = false
    }
    const age = s - implosion
    chips(s >= lift ? -1 : age)
    cracks(s >= lift ? -1 : age, submerge)
    if (s >= turnStart && s < lift) {
      const shift = 1 - smooth(s, turnStart + release, turnEnd)
      d.m.windowAt(s, 0.207 * shift, [
        home[0] - 1.6 * shift,
        home[1] + 0.37 * shift,
        home[2] + 0.95 * shift,
      ])
      d.m.mailbox(s, 0, [-3, 0.16, 5.51])
    } else if (s >= lift) d.m.box.body.visible = false
  }
}
