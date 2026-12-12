import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Matrix4, Vector3, type InstancedMesh } from 'three'
import { landingHulls } from './landing-hulls'
import { makeLandings, echoCounter } from '../src/battle/landings'
import { outward } from '../src/battle/motor'
import { echoLead } from '../src/action/last-echo'
import { crossPose } from '../src/action/crossing'
import { drawing } from '../src/action/motion'
import { turnStart, turnEnd, stopZ } from '../src/action/orbit'
import { road } from '../src/action/stage'

function leadingFigure(t: number) {
  const crossing = t < turnEnd
  const echo = echoLead(t - turnEnd)
  const key = crossing ? crossPose(t - turnStart) : echo.key
  const [x, y, z] = crossing ? [key.root![0], key.root![1], stopZ] : [echo.x, echo.step, echo.z]
  const origin = new Vector3(x, road + y, z)
  const turn = new Matrix4().makeRotationY(echo.turn).setPosition(origin)
  const p = drawing(key)
  // Pad both the drawn strokes and the full round head, including the
  // off-axis step as the hero turns away from the ruined fire escape.
  const body = new Box3()
    .setFromPoints([
      p.hip,
      p.shoulder,
      ...p.arms.flatMap((a) => [a.start, a.elbow, a.wrist]),
      ...p.legs.flatMap((l) => [l.socket, l.knee, l.ankle, l.toe]),
    ])
    .expandByScalar(0.105)
  return body
    .union(new Box3().setFromCenterAndSize(p.head, new Vector3(0.51, 0.51, 0.51)))
    .applyMatrix4(turn)
}

test('no fallen rail crosses the landing, pivot or Blue exchange at 120 Hz', () => {
  const set = makeLandings()
  const leaves = set.root.children as InstancedMesh[]
  for (const mesh of leaves) mesh.computeBoundingBox()
  for (let frame = outward * 120; frame <= 73 * 120; frame++) {
    const t = frame / 120
    set.pose(t)
    set.root.updateMatrixWorld(true)
    const hero = leadingFigure(t)
    for (const mesh of leaves) {
      const rail = mesh.boundingBox!.clone().applyMatrix4(mesh.matrixWorld)
      assert.ok(!hero.intersectsBox(rail), 'ironwork in hero lane at frame ' + frame / 2)
    }
  }
  set.dispose()
})

test('the detached bays, stair and awning clear one another even while tumbling', () => {
  const set = landingHulls()
  // The upper pair share a welded splice up to its release. Once they
  // part, test the actual rotated brackets and grating, with 1 cm padding.
  for (const [a, b] of [
    [echoCounter + 0.35, echoCounter + 2.35],
    [outward, outward + 2.8],
  ]) {
    for (let frame = Math.ceil(a * 60); frame <= b * 60; frame++) {
      const leaves = set.pose(frame / 60)
      for (const [i, left] of leaves.entries()) {
        for (const right of leaves.slice(0, i)) {
          if (!left.bounds.intersectsBox(right.bounds)) continue
          const overlap = left.beams.some((a) => right.beams.some((b) => a.world.intersectsOBB(b.world)))
          assert.ok(!overlap, 'platforms interpenetrate at frame ' + frame)
        }
      }
    }
  }
  set.dispose()
})
