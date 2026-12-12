import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Euler, Object3D, PerspectiveCamera, Vector3 } from 'three'
import { touchBus } from '../src/action/bounds'
import { drawing } from '../src/action/motion'
import { streetCamera } from '../src/action/street-camera'
import { streetPosition } from '../src/action/street-motion'
import { orbitCamera, stopZ, turnStart } from '../src/action/orbit'
import { crossPose } from '../src/action/crossing'
import { heelReturnAt } from '../src/action/circle-motion'
import { road } from '../src/action/stage'
import { driveRate, implosion, loose, outward, readMotor } from '../src/battle/motor'
import { tireRadius } from '../src/diorama/paths.js'
import { readProject } from '../src/studio/project'
import { cameraTransform } from '../src/studio/rig'

function scene() {
  const project = readProject(
    JSON.parse(readFileSync(new URL('../public/shots/arrival.json', import.meta.url), 'utf8')),
  )
  const lens = streetCamera(project)
  const bytes = readFileSync(new URL('../public/shots/vehicles.bin', import.meta.url))
  const motor = readMotor(Uint8Array.from(bytes).buffer)
  const camera = new PerspectiveCamera()
  const id = 5 + loose.findIndex(({ cab }) => cab === 2)
  const hub = new Object3D()
  const px = (p: Vector3) =>
    p
      .clone()
      .project(camera)
      .multiply(new Vector3(960, 540, 0))
  const radius = (p: Vector3, r: number) =>
    (r * 540 * camera.projectionMatrix.elements[5]) /
    -p.clone().applyMatrix4(camera.matrixWorldInverse).z

  return { lens, motor, camera, id, hub, px, radius }
}

test('the loose wheel arcs past the M6 without reading as part of the hero’s silhouette', () => {
  const { lens, motor, camera, id, hub, px, radius } = scene()
  for (let k = 0; k <= 2 * driveRate; k++) {
    const t = 38 + k / driveRate
    const { x, y, z, turn, roll, key } = streetPosition(t)
    const p = drawing(key)
    const world = (v: Vector3) =>
      v
        .clone()
        .applyEuler(new Euler(0, turn, roll, 'YXZ'))
        .add(new Vector3(x, y, z))
    cameraTransform(camera, lens(t), 16 / 9)
    motor.place(id, t, hub)
    const centre = px(hub.position)
    const clearance = (v: Vector3, r: number) =>
      centre.distanceTo(px(v)) - radius(hub.position, tireRadius) - radius(v, r)
    assert.ok(clearance(world(p.head), 0.224) > 188, 'head at ' + t)
    for (const arm of p.arms) assert.ok(clearance(world(arm.wrist), 0.067) > 143, 'hand at ' + t)
    if (Math.abs(t - touchBus) < 0.12) {
      // Keep the tumbling wheel in the shot and moving across the landing.
      assert.ok(centre.x > 340 && centre.x < 790 && Math.abs(centre.y) < 370)
      assert.ok(hub.visible && hub.position.y > 3.65)
    }
  }
})

test('the M6 sends the rim past the landing lane and leaves the braced wrist in clear water', () => {
  const { motor, camera, id, hub, px, radius } = scene()
  const at = (s: number) => {
    motor.place(id, s, hub)
    return hub.position
  }
  assert.ok(at(implosion).x < 1 && at(implosion + 0.446).y > 0.7)
  const resting = at(47).clone()
  const spin = hub.quaternion.clone()
  assert.ok(resting.y < 0.16 && resting.x > 5 && resting.distanceTo(at(outward)) < 0.001)
  assert.ok(spin.angleTo(hub.quaternion) < 0.001)
  assert.ok(at(outward + 0.92).y > 1.3 && at(outward + 2.75).y < 0)

  const rim = tireRadius + 0.014
  for (let f = Math.ceil(implosion * 120); f <= 120 * (turnStart + heelReturnAt + 0.1); f++) {
    const t = f / 120
    const action = t < turnStart ? streetPosition(t) : undefined
    const key = action?.key ?? crossPose(t - turnStart)
    const p = drawing(key)
    const root = new Vector3()
    if (action) root.set(action.x, action.y, action.z)
    else {
      assert.ok(key.root)
      root.fromArray(key.root).add(new Vector3(0, road, stopZ))
    }
    const turn = new Euler(0, action?.turn ?? 0, action?.roll ?? 0, 'YXZ')
    const centre = at(t)
    // The camera crosses the meridian and looks back at the wet street.
    // Even when the wheel is behind the hero, keep its outline away from the ink.
    if (!action) cameraTransform(camera, orbitCamera(t - turnStart), 16 / 9)
    const inView = !action && -centre.clone().applyMatrix4(camera.matrixWorldInverse).z > camera.near
    const joints = [
      p.head,
      p.shoulder,
      p.hip,
      ...p.legs.flatMap((l) => [l.knee, l.toe, l.ankle]),
      ...p.arms.flatMap((a) => [a.wrist, a.elbow]),
    ]
    for (const v of joints) {
      const o = v.clone().applyEuler(turn).add(root)
      const r = v === p.head ? 0.23 : 0.074
      assert.ok(centre.distanceTo(o) > rim + r + 0.1, '3D clearance at ' + t)
      if (inView)
        assert.ok(
          px(centre).distanceTo(px(o)) - radius(centre, rim) - radius(o, r) > 32,
          'rim over pose at ' + t,
        )
    }
  }
})
