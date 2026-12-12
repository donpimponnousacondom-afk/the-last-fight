import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Mesh, PerspectiveCamera, Vector3, type Object3D } from 'three'
import { performer, type Performer } from '../src/battle/company'
import type { Role } from '../src/battle/cast-motion'
import type { Board } from '../src/battle/panel-renderer'
import { makeReel } from '../src/silk/reel'
import { blueExitAt, cuts } from '../src/silk/direction'
import { cameraTransform } from '../src/studio/rig'
import type { Vec3 } from '../src/studio/tracks'

// Drive the production actors, cloth solver, hand targets and camera with no
// browser or GPU. Only the unrelated set dressing and renderer are omitted.
function rehearsal(x?: number) {
  const actors: Performer[] = []
  const camera = new PerspectiveCamera()
  const start = () => {
    for (const f of actors) f.dispose()
    actors.length = 0
  }
  const reel = makeReel(
    {
      scene: new Group(),
      renderer: { domElement: {} },
      model: { coach() {}, cab() {} },
      marks: { shade: () => new Group() },
      start,
      render() {},
      aim(position: Vec3, target: Vec3, fov: number, roll: number) {
        cameraTransform(camera, { position, target, fov, roll }, 16 / 9)
        camera.updateMatrixWorld(true)
      },
      place(role: Role, x: number, y: number, z: number, opts: { face?: number }) {
        const f = performer(role)
        f.body.position.set(x, y, z)
        f.body.scale.x = opts.face ?? 1
        actors.push(f)
        return f
      },
    } as unknown as Board,
    x,
  )
  const world = (node: Object3D) => node.getWorldPosition(new Vector3())
  const project = (node: Object3D) => world(node).project(camera)
  function cape() {
    const mesh = actors[0].body.getObjectByName('blue great cape')
    assert.ok(mesh instanceof Mesh)
    mesh.updateWorldMatrix(true, false)
    const pos = mesh.geometry.getAttribute('position')
    const read = (index: number) =>
      new Vector3().fromBufferAttribute(pos, index).applyMatrix4(mesh.matrixWorld)
    return { mesh, pos, read }
  }
  return {
    actors,
    reel,
    project,
    world,
    cape,
    dispose() {
      reel.detach()
      start()
    },
  }
}

test('the live Blue rescue keeps the hero in view, joins both hands and lets the hem trail over the street', () => {
  const x = 9.76
  const { reel, actors, project, world, cape, dispose } = rehearsal(x)
  let last: Vector3 | undefined,
    catchHeight = 0
  const offset = cuts[2]
  for (let frame = 180; frame < 420; frame++) {
    reel.setup(offset + frame, 512)
    const [captain, hero, guard] = actors
    const head = project(hero.sockets.head)
    assert.ok(
      hero.body.visible && head.x > 0 && head.x < 0.837 && Math.abs(head.y) < 0.8,
      'hero at ' + frame,
    )
    const { dropped, grip } = blueExitAt(frame / 60)
    assert.ok(Math.abs(captain.body.position.x - x - dropped.x) < 1e-8)
    if (grip === 1) {
      assert.ok(world(guard.sockets.right).distanceTo(world(captain.sockets.left)) < 0.00001)
      const a = project(guard.sockets.head),
        b = project(captain.sockets.head)
      assert.ok(Math.hypot(((a.x - b.x) * 16) / 9, a.y - b.y) > 0.23, 'separate heads at ' + frame)
    }
    if (frame < 310) continue
    const { pos, read } = cape()
    const clasp = read(24),
      tip = read(pos.count - 25)
    const hem = Array.from({ length: 49 }, (_, i) => read(pos.count - 49 + i))
    const low = Math.min(...hem.map((p) => p.y)) - 0.032
    const high = Math.max(...hem.map((p) => p.y)) - 0.032
    assert.ok(low > 0.012 && high < 0.76, 'hem is grounded or in a low fold at ' + frame)
    if (last) assert.ok(last.distanceTo(tip) < 0.231, 'cloth snapped at ' + frame)
    last = tip
    if (frame === 340) assert.ok(tip.x < clasp.x - 2.31 && low < 0.06)
    if (frame === 400) assert.ok(tip.x > clasp.x + 2.42)
    catchHeight = Math.max(catchHeight, low)
  }
  assert.ok(catchHeight > 0.19)
  assert.ok(project(actors[0].sockets.head).x < -1.3)
  dispose()
})

test('the live retreat is reversible and never replaces the standalone cape study', () => {
  const { reel, actors, cape, dispose } = rehearsal()
  const frame = cuts[2] + 381
  reel.setup(frame, 512)
  const live = cape().pos.array.slice()
  reel.setup(cuts[2] + 223, 512)
  reel.setup(frame, 512)
  assert.deepEqual(cape().pos.array, live)
  reel.frame(frame, 512)
  assert.equal(actors[0].body.position.x, -2.89)
  assert.equal(Math.abs(actors[0].body.rotation.z), 0)
  assert.equal(actors[2].body.visible, false)
  const study = cape().pos.array.slice()
  assert.notDeepEqual(study, live)
  reel.setup(frame, 512)
  assert.deepEqual(cape().pos.array, live)
  reel.frame(frame, 512)
  assert.deepEqual(cape().pos.array, study)
  dispose()
})
