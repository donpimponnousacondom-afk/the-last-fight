import type { Key } from '../silk/patterns'
import { firstKick, ricochet } from '../battle/motor'
import { drawing, gate, joint } from './motion'
import { page, paintKey } from './linework'
import { roofPlace } from './bounds'
import { smooth } from './stage'

// Two people share each roof, arriving a fraction of a stride apart.
// The landing springs into a crouch. Only the nearest runner commits
// to the lunge. The rest get thrown as the row of cars tips underneath.
export function unseatRunner(i: number) {
  return i === 1 ? firstKick : ricochet(3 - roofPlace(i).pair) + (i % 2 ? -0.048 : 0.014)
}

// prettier-ignore
const leap = page('yellow',[
 [0,.013,.745,.48,.134,[-.382,.149,-.538],[.32],[-.423,-.295],[.487,-.064]],
 [.187,.088,.813,.621,.321,[-.333,.147,-.597],[.204,.371,-.619],[-.553,-.186],[.473,.151]],
 [.461,.03,.794,.423,.157,[-.55,.414,-1.02],[.417,.415,-.297],[-.574,-.061],[.572,.105]],
 [.736,.016,.735,.537,.109,[-.599,.522,-.95],[.443,.268,.268],[-.467,-.346],[.443,-.068]],
 [.88,-.003,.747,.643,.239,[-.452,.213,-.957],[.461,.097,.012],[-.384,-.381],[.441,-.201]],
 [1,.013,.745,.48,.134,[-.382,.149,-.538],[.32],[-.423,-.295],[.487,-.064]],
])
// prettier-ignore
const watch = page('yellow',[
 [-.18,.016,.735,.537,.109,[-.599,.522,-.95],[.443,.268,.268],[-.467,-.346],[.443,-.068]],
 [-.071,-.003,.747,.643,.239,[-.452,.213,-.957],[.421,.097,.012],[-.384,-.381],[.441,-.201]],
 [0,.056,.644,.759,.191,[-.381,.188,-.578],[.392],[-.461,-.192],[.52,-.217]],
 [.084,.102,.434,.982,.193,[-.391],[.392],[-.57,.026],[.477,-.262]],
 [.261,-.025,.69,.542,.134,[-.391],[.392],[-.409,-.337],[.49,.051]],
 [.477,-.09,.741,.316,.012,[-.391],[.392],[-.367,-.374],[.429,.019]],
 [.824,.081,.61,.653,.313,[-.391],[.392],[-.531,-.126],[.484,.117]],
 [1.052,-.007,.706,.418,.193,[-.391],[.392],[-.409,-.337],[.481,.041]],
])

export function queueKey(t: number, i: number, x: number, key: Key, phase: number, age: number) {
  const on = smooth(x, -18.48, -17.29) * (1 - smooth(age, 0.006, 0.097))
  if (on <= 0) return key
  const dt = t - roofPlace(i).finish
  const flying = leap(phase)
  const landing = smooth(dt, -0.174, -0.086)
  if (landing < 1) key = paintKey(key, 'yellow', flying, on)
  return paintKey(key, 'yellow', watch(dt), landing * on)
}

// Keep simple, clean shapes even in the back row. Socket pitch and
// shoulder follow the same continuous clock through the roll.
export function chaserKey(key: Key, t: number, i: number, late = false) {
  const left = !late && (i === 1 || i === 6)
  if (!left && i !== (late ? 2 : 3)) return key
  const p = drawing(key, 'yellow')
  const s = left ? -1 : 1,
    arm = p.arms[left ? 0 : 1]
  const wave = Math.sin((t - 0.085 * i) * 10.837)
  const w = late ? 1 : 1 - gate(t, 36.394, 36.654, unseatRunner(i), unseatRunner(i) + 0.109) * 0.281
  const delta = arm.wrist.clone().sub(arm.start)
  const prone = settleHand(p)
  const x = s * (0.513 + 0.049 * wave)
  const y = left ? -0.28 - 0.067 * wave : -0.166 + 0.126 * wave
  delta.set(x, y, s * 0.081).lerp(arm.wrist.clone().sub(arm.start), 1 - w)
  if (i === 3 && !late) {
    const duck = gate(t, 41.947, 42.117, 42.333, 42.5)
    delta.x -= 0.266 * duck
    delta.y -= 0.318 * duck
  }
  // Sweep the forearm round below the normal as the shoulder rolls,
  // avoiding the zero-length hinge a straight interpolation would hit.
  const a = Math.atan2(delta.y, delta.x)
  const angle = a + (0.351 - a) * prone
  const reach = delta.length() + (0.478 - delta.length()) * prone
  delta.set(reach * Math.cos(angle), reach * Math.sin(angle), s * 0.089)
  arm.wrist.copy(arm.start).add(delta)
  const pole = delta.clone().set(delta.y, -delta.x, s * 0.423)
  pole.y += 0.752 * prone
  arm.elbow = joint(arm.start, arm.wrist, pole.add(arm.start), 0.331)
  return { ...key, drawing: p }
}
function settleHand(p: ReturnType<typeof drawing>) {
  return smooth(p.shoulder.y - p.hip.y, 0.397, 0.036)
}
export function carryAngle(key: Key, t: number, i: number, late = false) {
  const wave = Math.sin((t - 0.085 * i) * 10.837 - 0.66)
  const a = late || i === 3 ? 0.409 + 0.165 * wave : -2.47 + 0.147 * wave
  const shoulder = late ? gate(t, 46.653, 46.774, 46.843, 47.059) : 0
  const tuck =
    !late && i === 1
      ? 0.696 * gate(t, 33.981, 34.166, 34.266, 34.533) - 0.976 * gate(t, 37.195, 37.312, 37.447, 37.601)
      : i === 3 && !late
        ? -1.144 * gate(t, 41.914, 42.065, 42.393, 42.553) -
          0.781 * gate(t, 42.236, 42.34, 42.417, 42.55) -
          1.075 * gate(t, 42.511, 42.62, 42.686, 42.813)
        : 0
  return a + (0.065 - a) * settleHand(drawing(key, 'yellow')) - 0.73 * shoulder + tuck
}
