import { Vector3 } from 'three'
import { proportions } from '../battle/cast-motion'
import type { Performer } from '../battle/company'
import { blueArrival, echoCounter, echoParry, palmOnSteel } from '../battle/landings'
import type { Key } from '../silk/patterns'
import { aboveBoard, page, paintKey } from './linework'
import { drawing, gate, joint, spline } from './motion'

// The two bays of grating are keyed together up to the lift. The middle
// handoff and the return to the street still use the original world track.
// The two local origins are the leading marks on the steel, facing inwards.
const left = -7.247
const right = -5.653
// prettier-ignore
const box = page('hero', [
  // A glance to the window. The left foot opens as Blue touches down.
  [51.469,-.006,.824,.147,-.092,[.302],[-.317],[-.435,-.353],[.398,-.242]],
  [51.749,-.089,.747,.189,-.151,[.279],[-.364],[-.471,-.399],[.392,-.201]],
  [51.924,-.174,.658,.218,-.086,[.344,.192,-.33],[-.364],[-.473,-.409],[.408,.036]],
  [52.071,-.081,.609,.349,-.16,[.498],[-.364],[-.49,-.404],[.354,.104]],
  [52.184,.005,.668,.255,.026,[.498],[-.364],[-.488,-.416],[.237,-.143]],
  // The crossing lives between their faces. Hands remain separated.
  [echoParry,.061,.703,.267,.043,[.498],[-.364],[-.476,-.423],[.319,-.106,-.034]],
  [52.362,-.092,.599,.407,-.092,[.498],[-.364],[-.457,-.364],[.402,-.227,.061]],
  // The hand opens, then catches his weight below the returning silver.
  [52.461,-.237,.434,.894,.298,[.308,.159,-.24],[-.439],[-.553,-.102],[.351,-.516]],
  [52.535,-.267,.354,1.11,.385,[.154],[-.617,.13,-.394],[-.573,.04,-.177],[.402,-.474,.084]],
  [52.588,-.234,.32,1.175,.396,[.154],[-.778,.073,-.073],[-.585,.119,-.267],[.363,-.436,.115]],
  [52.674,-.166,.315,1.194,.127,[.154],[-.818,.08,-.106],[-.585,.164,-.266],[.291,-.426,.125]],
  [52.794,-.087,.368,1.083,-.167,[.154],[-.818,.08,-.106],[-.537,.231,-.224],[.231,-.52,.109]],
  // Drive from the trailing heel. The front foot comes down on the next
  // bay before the shoulder rises. The hand is still accelerating at zero.
  [52.906,.096,.431,.829,-.131,[.449,.228,-.28],[-.692,.137,-.582],[-.606,.151,-.061],[.157,-.357]],
  [53.003,.253,.509,.833,.146,[.739],[-.457,.114,-.412],[-.621,-.068,.081],[.135,-.265,.065]],
  [53.047,.333,.582,.899,.156,[.739],[-.397,.144,-.437],[-.617,-.122,.094],[.322,-.131,.046]],
  [53.112,.483,.715,.905,.129,[.739],[-.215,.361,-.865],[-.604,-.172,.113],[.617,.164,-.062]],
  [53.194,.582,.755,.586,-.171,[.739],[-.064,.419,-.93],[-.494,-.247],[.586,.204]],
  [53.289,.651,.68,.424,-.131,[.89,.16,-.291],[.122,.443,-.952],[-.537,-.303],[.438,.165]],
  [53.48,1.489,.762,.36,-.168,[1.78,.336,-.5],[1.067,.474,-1],[-.524,-.238],[.438,.18]],
])

// prettier-ignore
const answer = page('blue',[
  [51.383,-2.14,.783,.462,.218,[-1.789,.27,-.264],[-2.64,.418,-.94],[-.413,-.247],[.425,.19]],
  [51.594,-1.774,.806,.425,.447,[-1.343,.157,-.21],[-2.285,.214,-.539],[-.471,-.217],[.499,.178,.064]],
  // Keep the outside sole on the solid rim while the shoulder clears the return.
  [blueArrival,-1.463,.669,.581,.425,[-.904,.064,0,.073],[-1.456,.189,-.533],[-.476,-.155],[.501,.011,.012]],
  [51.78,-1.336,.45,.957,.181,[-.904,.064,0,.073],[-1.456],[-.526,.101],[.324,-.362,-.032]],
  [51.894,-1.187,.587,.544,.103,[-.904,.064,0,.073],[-1.511,.197,-.515],[-.568,.083],[.419,-.143,-.059]],
  [52.037,-.797,.719,.482,.207,[-.904,.064,0,.105],[-.3,.313,-.529],[-.568,-.029],[.492,.248,-.061]],
  [52.171,-.316,.744,.409,.245,[-.699,.315,-.935],[.208],[-.537,-.244,.236],[.478,.197,-.025]],
  [52.227,-.102,.679,.484,.092,[-.52,.149,-.446],[.294],[-.492,-.342,.278],[.427,.024,-.071]],
  [echoParry,.015,.72,.291,.077,[-.52],[.294],[-.486,-.345,.291],[.203,-.178,-.093]],
  [52.377,.003,.689,.402,.132,[-.52],[.294],[-.482,-.312,.289],[.313,-.125,.054]],
  // The hand follows through above the crouch. No one falls on this pass.
  [52.5,.049,.793,.378,.348,[-.392,.137,-.33],[.294],[-.495,-.239,.263],[.457,.114,.182]],
  [52.631,.114,.679,.569,.48,[-.362,.131,-.33],[.562,.171,-.286],[-.542,-.154],[.604,.207,.096]],
  [52.744,.139,.577,.577,.446,[-.362],[.61],[-.525,-.21],[.592,.226,.103]],
  [52.884,.116,.671,.115,.224,[-.362],[.61],[-.423,-.362],[.506,.213,.117]],
  [53.009,.122,.787,.023,.276,[-.362],[.61],[-.434,-.309],[.511,.197,.191]],
  [echoCounter,.123,.788,-.048,.239,[-.362],[.61],[-.397,-.29],[.478,.414,.09]],
  [53.155,-.061,.769,-.31,.281,[-.362],[.532,.136,-.519],[-.487,-.27],[.469,.401,.117]],
  [53.229,-.364,.764,-.41,.138,[-.684,.227,-.69],[.182,.272,-.48],[-.418,-.353],[.442,.151,.117]],
  [53.293,-.792,.858,-.377,-.037,[-1.045,.328,-.954],[-.324,.291,-.48],[-.418,-.353],[.392,-.151]],
  [53.55,-2.88,.742,.306,.077,[-3.211,.117,-.431],[-2.543],[-.314,-.473],[.508,-.266]],
])

export function windowLead(t: number, x: number, z: number, key: Key) {
  const w = gate(t, 51.356, 51.746, 53.221, 53.497)
  if (!w) return key
  const pose = box(t, x - left)
  // The palm carries part of the weight as the other leg skims back.
  // Choose one bolt in the bending bay and keep the palm on it until
  // the heel takes over. The root is already riding the deck spring.
  const brace = gate(t, 52.498, palmOnSteel, 52.781, 52.858)
  if (brace > 0) {
    const arm = pose.arms[1]
    arm.wrist
      .lerp(new Vector3(left + 0.554 - x, 0.063, 5.092 - z), brace)
      .sub(arm.start)
      .clampLength(0, 0.66)
      .add(arm.start)
    // The elbow opens towards the lens under load, then folds past
    // the knee as the palm releases. Both bones keep their rest length.
    const pole = arm.start
      .clone()
      .lerp(arm.wrist, 0.5)
      .add(new Vector3(0.111, 0.032, 0.361))
    arm.elbow = joint(arm.start, arm.wrist, arm.elbow.lerp(pole, brace), 0.331)
    aboveBoard(arm.start, arm.wrist, arm.elbow, 1, 0.075)
  }
  return paintKey(key, 'hero', pose, w)
}

export function windowBlue(t: number, x: number, key: Key) {
  const w = gate(t, 51.297, 51.671, 53.177, 53.475)
  const clear = gate(t, 53.617, 53.86, 54.071, 54.32)
  if (clear > 0) {
    const pose = drawing(key, 'blue')
    const arm = pose.arms[0]
    arm.wrist.sub(arm.start)
    arm.wrist.x -= 0.257 * clear
    arm.wrist.y -= 0.162 * clear
    arm.wrist.clampLength(0, 0.655).add(arm.start)
    arm.elbow = joint(arm.start, arm.wrist, arm.elbow, 0.331)
    return { ...key, drawing: pose }
  }
  return w > 0 ? paintKey(key, 'blue', answer(t, (right - x) / proportions.blue.scale), w) : key
}

// The ink on both hands has a separate sweep and settle. At contact the
// long strokes cross in the central negative space, well above the wrists.
// prettier-ignore
const angles=spline([
  //             lead   front   trailing
  [51.392,-.188,.79,-3.69],
  [51.731,.641,1.202,-3.37],
  [51.841,.452,.295,-3.221],
  [51.944,.955,.861,-2.831],
  [52.024,1.194,1.018,-2.596],
  [52.137,1.337,1.341,-2.453],
  [52.22, 1.172,1.245,-2.334],
  [echoParry,.908,.904,-2.242],
  [52.394,.944,.783,-2.175],
  [52.483,.849,.377,-2.237],
  [52.58,.515,.473,-2.196],
  [52.65,.418,.353,-2.213],
  [52.767,.419,.308,-2.063],
  [52.919,.476,.743,-2.46],
  [echoCounter,.432,1.233,-2.262],
  [53.172,.38,1.313,-2.052],
  [53.374,.381,1.437,-2.277],
  [53.847,.38,.753,-3.622],
  [54.18,.38,.775,-3.422],
])
export const windowAngles = (t: number) => angles(t)

// Compute the intersection from the live sockets. The blades do not have
// to move the two hands to a single impossible world-space position.
export function crossingPoint(lead: Performer, blue: Performer, t: number) {
  const a = lead.sockets.right.getWorldPosition(new Vector3())
  const b = blue.sockets.right.getWorldPosition(new Vector3())
  const [u, v] = angles(t)
  const x = ((b.x - a.x) * Math.sin(v) + (b.y - a.y) * Math.cos(v)) / Math.max(0.1, Math.sin(u + v))
  const d = Math.min(0.906, Math.max(0, x))
  return a.add(new Vector3(d * Math.cos(u), d * Math.sin(u), 0.5 * (b.z - a.z)))
}
