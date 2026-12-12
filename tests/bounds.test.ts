import test from 'node:test'
import assert from 'node:assert/strict'
import {
  curb,
  throwAt,
  cabStart,
  touchBus,
  toeOff,
  returnAt,
  yellowArc,
  reboundArc,
  runningStep,
  pursuit,
  roofRun,
} from '../src/action/bounds'
import { exitRoute, yellowContacts } from '../src/action/ascent'
import { firstCab, firstKick, footprint, taxiX, taxiZ } from '../src/battle/motor'

function near(v: number, w: number) {
  assert.ok(Math.abs(v - w) < 1e-8, v + ' differs from ' + w)
}
test('The yellow relay joins the platform exit to all five taxi roofs in street coordinates', () => {
  const exit = yellowArc(30)
  near(exit.x, exitRoute(30).x)
  near(exit.z, exitRoute(30).z)
  near(exit.turn, exitRoute(30).turn)
  for(const [index, time] of yellowContacts.entries()){
    const mark = yellowArc(time)
    near(mark.x,[5.797,.515,-6.412][index])
    near(mark.z,13.217)
    near(mark.turn,Math.PI)
    near(yellowArc(time+.045).x,mark.x)
  }
  near(exit.y, curb)
  near(yellowArc(throwAt).y, curb)
  near(yellowArc(throwAt).x,-6.412)
  near(yellowArc((throwAt + firstCab) / 2).y, curb + 2.607)
  near(yellowArc(firstCab).turn,2*Math.PI)
  const start = yellowArc(firstCab)
  near(start.x, cabStart)
  near(start.z, taxiZ + 0.43)
  near(start.y, curb)
  for (let i = 0; i < 5; i++) {
    near(runningStep(footprint(i)), i + 1)
    near(cabStart + 4.9 * runningStep(footprint(i)), taxiX(i))
  }
  near(runningStep(firstKick), 5)
})
test('The loaded fifth roof and bus vent share a continuous rebound across both camera marks', () => {
  const roof = 1.044
  for (const t of [2200 / 60, firstKick]) {
    const launch = reboundArc(t, roof)
    near(launch.x, taxiX(4))
    near(launch.z, taxiZ + 0.43)
    near(launch.y, roof + 0.019)
  }
  for (const t of [touchBus, toeOff]) {
    const vent = reboundArc(t, roof)
    near(vent.x, -4.22)
    near(vent.y, 3.176)
    near(vent.z, 9.446)
    near(vent.air, 0)
  }
  near(reboundArc((touchBus + toeOff) / 2, roof).y, 3.13)
  for (const t of [returnAt, 40]) {
    const mark = reboundArc(t, roof)
    near(mark.x, 5.83)
    near(mark.y, curb)
    near(mark.z, 13.191)
  }
  for (const t of [firstKick, firstKick + 0.052, touchBus, toeOff, returnAt]) {
    const l = reboundArc(t - 1e-8, roof),
      r = reboundArc(t + 1e-8, roof)
    assert.ok(Math.hypot(l.x - r.x, l.y - r.y, l.z - r.z) < 0.00001)
  }
  for (let i = 0; i < 800; i++) {
    const t = 2200 / 60 + i / 240
    const p = reboundArc(t, roof)
    assert.ok(p.y >= curb - 1e-8 && p.air >= 0 && p.air <= 1)
  }
})
test('The twelve pursuers keep their marks at the fifth roof and land on each cab', () => {
  for (let i = 0; i < 5; i++) {
    near(roofRun(taxiX(i)).y, curb + 1.491)
    near(roofRun(taxiX(i) + 2.45).y, curb + 1.491 + 0.627)
  }
  near(roofRun(cabStart).y, curb)
  for (let j = 0; j < 12; j++) {
    const a = pursuit(2200 / 60 - 1e-8, j),
      b = pursuit(2200 / 60 + 1e-8, j)
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-5)
    for (let k = 0; k < 260; k++) {
      const v = pursuit(firstCab + k / 60, j)
      if (v.x < cabStart) near(v.y, curb)
      assert.ok(v.y >= curb && v.phase >= 0 && v.phase <= 1)
    }
  }
})
