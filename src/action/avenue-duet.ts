import type { Key } from '../silk/patterns'
import { proportions } from '../battle/cast-motion'
import { implosion } from '../battle/motor'
import { page, paintKey } from './linework'
import { smooth, road } from './stage'
import { drawing, gate, spline } from './motion'

export const expressClash = 46.347

// Two different replies on the same patch of street. Both plates use
// absolute pavement marks measured leftwards from the contact. That keeps
// the weight on one shoe while the tracking root continues to move.
// prettier-ignore
const crush = page('hero',[
  [41.171,-1.873,.844,.355,.183,[-1.956,.536,-.416],[-1.672],[-.317,-.438],[.441,-.249]],
  [41.288,-1.321,.823,.392,.148,[-.931,.174,-.354],[-1.672,.132,-.46],[-.476,-.368],[.515,-.117]],
  [41.397,-.928,.683,.608,.077,[-.765],[-1.462,.328,-.917],[-.545,-.091],[.38,-.228]],
  [41.541,-.565,.646,.603,.084,[-.765],[-.255,.268,-.428],[-.465,.076],[.294,-.367]],
  [41.641,-.339,.638,.793,.186,[-.588,.13,-.324],[.096],[-.535,.122],[.131,-.333]],
  [41.712,-.171,.512,.993,.323,[.274,.257,-.187],[.096],[-.602,.119],[.051,-.32]],
  [41.769,-.002,.538,.897,.116,[.634],[-.26,.142,-.63],[-.609,.031],[.323,-.212,.049]],
  [implosion,.181,.69,.809,-.301,[.634],[-.377,.119,-.406],[-.532,-.051],[.552,.026,-.087]],
  [41.87,.246,.723,.821,-.257,[.634],[-.438,.177,-.566],[-.451,-.283],[.618,.121,-.102]],
  // The collision sends each side of the silhouette a different way.
  // Arms stay open until the baton meets the raised, trailing hand.
  [41.962,-.213,.717,.446,.113,[.408,.267,-.337],[-.666,.231,-.934],[-.482,-.243],[.588,.138]],
  [42.111,-1.102,.809,-.149,.257,[-.539,.574,-.551],[-1.54,.383,-.838],[-.542,.061],[.601,-.072]],
  [42.277,-2.131,.841,-.222,.202,[-1.682,.537,-.49],[-2.622,.333,-.892],[-.542,.275],[.541,-.293]],
  [42.392,-2.67,.816,-.168,.047,[-2.357,.418,-.303],[-3.223,.279,-.73],[-.489,.347],[.48,-.424]],
  [42.539,-3.316,.783,.115,-.047,[-2.933,.226,-.168],[-3.891,.203,-.438],[-.463,.086],[.573,-.272]],
  [42.674,-3.618,.786,.196,.091,[-3.273,.154,-.127],[-4.002,.112,-.241],[-.451,-.222],[.546,-.145]],
  [42.736,-3.774,.749,.294,.206,[-3.42],[-4.133],[-.395,-.395],[.372,-.374]],
  [42.894,-3.879,.481,.922,.362,[-3.42],[-4.133],[-.492,-.216],[.244,-.441]],
])

// Hold the deep compression, release the knee, let the cloth catch up,
// then plant on the *other* foot. The overhead catch sits in the clear
// between the first rising step and the long arc up to the awning.
// prettier-ignore
const wheel = page('hero',[
  [45.651,-2.261,.837,.315,.185,[-1.873,.223,-.183],[-2.683,.338,-.803],[-.478,-.339],[.443,-.202]],
  [45.819,-1.671,.754,.498,.142,[-1.361],[-2.103,.546,-.942],[-.481,-.31],[.558,-.137]],
  [45.962,-1.082,.785,.354,.085,[-1.361],[-.728,.372,-.227],[-.499,-.302],[.531,.069]],
  [46.066,-.685,.71,.24,.192,[-1.214,.239,-.593],[-.209],[-.524,-.281],[.498,.031]],
  [46.151,-.493,.592,.115,.294,[-.539,.508,-1.221],[-.209],[-.57,-.083],[.461,.084]],
  [46.238,-.224,.69,-.216,.164,[-.056,.582,-1.24],[-.209],[-.376,-.366],[.383,.057]],
  [46.294,-.068,.776,-.417,.012,[.273,.669,-.931],[-.209],[-.289,-.428],[.366,.197]],
  [46.326,.054,.8,-.522,-.053,[.659,.883,-.083,.014],[-.209],[-.354,-.397],[.388,.268]],
  [expressClash,.146,.79,-.59,-.04,[.968,.984,.51,-.059],[-.209],[-.425,-.359],[.415,.25]],
  [46.38,.201,.784,-.662,.017,[1.034,1.034,.747,-.079],[-.209],[-.513,-.277],[.469,.266]],
  [46.469,.143,.752,-.381,.024,[.641,.702,-.531],[-.209],[-.574,-.161],[.523,.115]],
  [46.572,.078,.658,.179,-.131,[.515,.292,-.668],[-.209],[-.55,-.037],[.528,-.125]],
  [46.674,.018,.526,.652,-.059,[.413],[-.209],[-.582,.054],[.348,-.329]],
  [46.748,-.014,.459,.706,-.275,[.413],[-.209],[-.597,.062],[.303,-.198]],
  [46.854,.131,.813,.317,-.228,[.413],[-.209,.151,-.581],[-.542,-.103],[.471,.266]],
  [46.94,.256,.862,.193,-.186,[.685,.459,-.282],[-.208,.213,-.716],[-.545,-.157],[.524,.347]],
  [47.079,.551,.834,.335,.04,[.923,.68,-.586],[.029,.333,-1.121],[-.474,-.317],[.519,.223]],
  [47.276,.996,.82,.502,.216,[1.33,.612,-.859],[.411,.466,-.82],[-.517,-.183],[.57,.156]],
])

export function avenueLead(t: number, x: number, key: Key) {
  const first = gate(t, 41.149, 41.423, 42.736, 42.976)
  if (first > 0) return paintKey(key, 'hero', crush(t, 0.465 - x), first)
  const second = gate(t, 45.644, 45.939, 47.02, 47.301)
  return second > 0 ? paintKey(key, 'hero', wheel(t, 1.151 - x), second) : key
}

// The apparent angle is authored independently of the cyclic running
// pose during these short accents. One direction through each arc.
// prettier-ignore
const lift = spline([
  [40.86,.42,-3.368],
  [41.341,.224,-3.254],
  [41.57,-.315,-3.276],
  [41.708,-.433,-3.232],
  [41.767,-.594,-3.331],
  [implosion,-1.361,-3.41],
  [42.031,-1.862,-3.482],
  [42.392,-1.638,-3.439],
  [42.61,-1.61,-3.023],
  [42.824,-1.61,-3.186],
  [43.264,-1.61,-3.517],
  [45.858,.278,-3.147],
  [46.131,.252,-3.006],
  [46.328,.334,-2.978],
  [46.502,.076,-3.245],
  [46.774,.642,-3.508],
  [46.94,1.048,-3.276],
  [47.186,.675,-3.182],
  [47.48,.46,-3.151],
])
export function avenueAngle(t: number, right: boolean, base: number) {
  const w = gate(t, 40.86, 41.319, 42.796, 43.211) + gate(t, 45.484, 45.967, 47.051, 47.439)
  return w > 0 ? base + (lift(t)[right ? 0 : 1] - base) * w : base
}

// A domino in three short contacts, each separated by just over six
// frames on the recovered clock. The leading hip meets the following
// silhouette before they separate vertically and tip into their rolls.
export const relayGap = 0.104
export const relaySpacing = 1.643
// prettier-ignore
const buck = page('yellow',[
  [0,-.031,.797,.378,.199,[.36],[-.36],[-.53,-.326],[.435,-.119]],
  [.034,-.087,.678,.743,.17,[.467,.153,-.267],[-.292,.11,-.369],[-.522,-.254],[.53,-.154]],
  [.071,-.042,.668,.416,.288,[.513,.372,-.421],[-.207,.167,-.783],[-.317,-.097,-.135],[.605,-.016]],
  [relayGap,0,.723,.224,.239,[.647,.443,-.579],[.095,.203,-.797],[-.149,.068,-.398],[.571,.199]],
  [.168,.097,.685,-.279,-.044,[.727,.619,.099],[.387,.209,-.774],[-.402,.251,-.247],[.471,.277]],
  [.274,.015,.715,-.391,.158,[.674,.283,.332],[.371,.221,-.553],[-.453,.248],[.478,.31]],
])

export function handBack(
  age: number,
  from: number,
  z: number,
  fall: { x: number; y: number; z: number; roll: number; key: Key },
  i: number,
) {
  if (age >= 1.095) return fall
  const path = age / relayGap
  const first = Math.min(1, path)
  const flight = Math.max(0, age - relayGap)
  const use = 1 - smooth(flight, 0.052, 0.379)
  const strength = gate(age, 0, 0.049, 0.169, 0.324)
  fall.key = paintKey(fall.key, 'yellow', buck(age), strength)
  const hip = drawing(fall.key, 'yellow').hip
  // The collision transfers most of the horizontal velocity on. The
  // incoming body, now lighter on its feet, continues upward and banks
  // away in depth. Rotate about the pelvis, rather than a planted foot.
  const dx = 1.114 * first + flight * (3.417 + 0.371 * i)
  const lift = 0.933 * first - 0.24 * first * first + flight * (5.641 + 0.318 * i - 10.43 * flight)
  const twist = flight * flight * (i % 2 ? 7.636 : -8.241)
  const c = Math.cos(twist),
    s = Math.sin(twist)
  // By the time the fourth figure takes off the first pair are
  // turning above the line of cars. Do not fold the four bodies back
  // through one another as their different angular speeds accumulate.
  const lane = -(2.467 - 0.762 * i) * gate(flight, 0, 0.256, 0.611, 0.99)
  const high = gate(flight, 0, 0.221, 0.365, 0.775) * [0.184, 1.955, 0.067, 0.312][i]
  const drift = [0.113, -1.056, 0.059, -0.23][i] * gate(flight, 0, 0.298, 0.61, 0.931)
  const scale = proportions.yellow.scale
  fall.x += (from - dx + scale * ((1 - c) * hip.x + s * hip.y) - fall.x) * use + drift
  fall.y += (road + lift + scale * ((1 - c) * hip.y - s * hip.x) - fall.y) * use + high
  fall.z += (z - fall.z) * use + lane
  fall.roll += (twist - fall.roll) * use
  return fall
}
