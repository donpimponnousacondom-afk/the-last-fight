import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { Box3, Group, InstancedMesh, Line3, Matrix4, Mesh, Object3D, Vector3 } from 'three'
import { makeFighter, type Action, type Role, type Fighter } from '../src/battle/cast'
import { attachment } from '../src/battle/cast-costume'
import { proportions, samplePose } from '../src/battle/cast-motion'

const roles: Role[] = ['hero', 'white', 'yellow', 'blue', 'red']
const stunts = ['spin', 'snap', 'skid', 'rebound'] as const
const actions: Action[] = [
  ...stunts,
  'idle',
  'run',
  'leap',
  'dodge',
  'brace',
  'land',
  'surge',
  'ascend',
  'sway',
  'sit',
]
const near = (x: number, y: number) => assert.ok(Math.abs(x - y) < 1e-8, x + ' does not match ' + y)
const signature = (fighter: Fighter) => {
  const digest = createHash('sha256')
  fighter.body.traverseVisible((node) => {
    digest.update(JSON.stringify(node.matrixWorld.elements))
    if (node instanceof InstancedMesh) digest.update(node.instanceMatrix.array)
    if (node instanceof Mesh && node.name.includes('streamer'))
      digest.update(node.geometry.attributes.position.array)
  })
  return digest.digest('hex')
}

test('the shared rig preserves limb lengths, floor contacts and continuous cycle boundaries', () => {
  for (const name of roles)
    for (const action of actions) {
      const first = samplePose(name, action, 0)
      assert.deepEqual(samplePose(name, action, 1), first)
      const stationary = ['idle', 'brace', 'land', 'dodge', 'surge', 'sit'].includes(action)
      let previous = first
      for (let i = 1; i <= 180; i++) {
        const p = samplePose(name, action, i / 180)
        assert.ok(p.head.distanceTo(previous.head) < 0.1)
        for (const [index, { start, elbow, wrist }] of p.arms.entries()) {
          near(start.distanceTo(elbow), 0.331)
          near(wrist.distanceTo(elbow), 0.331)
          assert.ok(wrist.y >= 0.064 * proportions[name].girth - 1e-8)
          assert.ok(wrist.distanceTo(previous.arms[index].wrist) < 0.1)
        }
        for (const [index, { socket, knee, ankle, toe }] of p.legs.entries()) {
          near(socket.distanceTo(knee), 0.45)
          near(ankle.distanceTo(knee), 0.45)
          assert.ok(ankle.y >= 0.064 && toe.y >= 0.055)
          assert.ok(knee.y >= 0.067 * proportions[name].girth)
          if (stationary) assert.deepEqual(ankle, first.legs[index].ankle)
        }
        previous = p
      }
    }
})

test('the run cancels forward motion during stance and the leap clears the ground', () => {
  for (const name of roles) {
    const initial = samplePose(name, 'run', 0).legs[1].ankle
    for (let i = 0; i < 226; i++) {
      const phase = i / 1000
      const foot = samplePose(name, 'run', phase).legs[1].ankle
      near(initial.x, foot.x + phase * 3.2)
      near(foot.y, 0.064)
    }
    const apex = samplePose(name, 'leap', 0.49)
    assert.ok(apex.legs.every((l) => l.ankle.y > 1.0))
  }
})

test('scrubbing restores every visible joint and streamer without disturbing director transforms', () => {
  for (const name of roles) {
    const f = makeFighter(name)
    const root = new Group()
    root.add(f.body)
    f.body.position.set(1, -6.757, 10.5)
    f.body.scale.set(-1.1, 1.1, 1.1)
    f.body.rotation.y = 0.432
    f.body.updateMatrix()
    const before = f.body.matrix.clone()
    const attached = new Object3D()
    f.sockets.right.add(attached)
    f.pose(4.571, 'leap', 0.39, 1)
    const snap = signature(f)
    const expected = samplePose(name, 'leap', 0.39)
      .arms[1].wrist.clone()
      .multiplyScalar(proportions[name].scale)
      .applyMatrix4(before)
    assert.ok(attached.getWorldPosition(new Vector3()).distanceTo(expected) < 1e-8)
    f.pose(9.83, 'dodge', 0.6)
    assert.notEqual(snap, signature(f))
    f.pose(4.571, 'leap', 0.39, 1)
    assert.equal(snap, signature(f))
    assert.ok(f.body.matrix.equals(before))
    assert.throws(() => f.pose(Number.NaN, 'idle', 0))
    f.dispose()
    assert.equal(root.children.length, 0)
  }
})

test('a hero fans two tails into six without changing nearby actors or sharing dynamic state', () => {
  const a = makeFighter('hero'),
    b = makeFighter('hero')
  const count = (f: Fighter) => {
    let n = 0
    f.body.traverseVisible((node) => {
      if (node instanceof Mesh && node.name.includes('streamer')) {
        n++
        const pos = node.geometry.getAttribute('position')
        for (let i = 0; i < pos.count; i++) {
          assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getZ(i)))
          assert.ok(pos.getY(i) >= 0)
        }
      }
    })
    return n
  }
  assert.equal(count(a), 2)
  const idle = signature(b)
  a.pose(6.42, 'ascend', 0.5, 1)
  assert.equal(count(a), 6)
  assert.equal(count(b), 2)
  assert.equal(idle, signature(b))
  a.pose(6.42, 'idle', 0.5, 0)
  assert.equal(count(a), 2)
  const headA = a.body.getObjectByName('Head'),
    headB = b.body.getObjectByName('Head')
  assert.ok(headA instanceof Mesh && headB instanceof Mesh)
  assert.equal(headA.geometry, headB.geometry)
  let disposed = 0
  headA.geometry.addEventListener('dispose', () => disposed++)
  a.dispose()
  a.dispose()
  assert.equal(disposed, 0)
  b.dispose()
  assert.equal(disposed, 1)
})

test('instanced shins and soles clear the ground even in the low landing', () => {
  const vertex = new Vector3()
  const matrix = new Matrix4()
  for (const name of roles) {
    const f = makeFighter(name)
    const limbs = f.body.getObjectByName('Limbs')
    assert.ok(limbs instanceof InstancedMesh)
    const positions = limbs.geometry.getAttribute('position')
    for (const action of ['land', 'run', 'dodge', 'sway', 'sit', 'fall', 'rise', ...stunts] as const)
      for (let i = 0; i <= 24; i++) {
        f.pose(i / 24, action, i / 24)
        for (let j = 0; j < limbs.count; j++) {
          limbs.getMatrixAt(j, matrix)
          for (let k = 0; k < positions.count; k++) {
            vertex.fromBufferAttribute(positions, k).applyMatrix4(matrix)
            assert.ok(vertex.y >= 0)
          }
        }
      }
    f.dispose()
  }
})

test('the suspended bridge keeps a single planted foot and extends the other past it', () => {
  for (const name of roles) {
    const fixed = samplePose(name, 'sway', 0).legs[0].ankle
    for (let i = 0; i < 180; i++) {
      const p = samplePose(name, 'sway', i / 180)
      assert.deepEqual(p.legs[0].ankle, fixed)
      if (i >= 70 && i <= 116) {
        assert.ok(p.legs[1].ankle.y > 0.161)
        assert.ok(p.legs[1].ankle.x > fixed.x + 0.325)
        assert.ok(p.head.x < p.hip.x - 0.61)
        assert.ok(p.head.y < 1.01)
        assert.ok(p.arms.every((x) => x.wrist.y < p.hip.y))
      }
    }
  }
})

test('the seated rival rests on both palms and the hero’s two tails hang below the sill', () => {
  for (const name of ['hero', 'red'] as const) {
    const f = makeFighter(name)
    for (const phase of [0, 0.24, 0.591, 0.9]) {
      const p = samplePose(name, 'sit', phase)
      near(p.hip.y, 0.095 * proportions[name].girth)
      for (const leg of p.legs) {
        near(leg.ankle.y, 0.064)
        near(leg.toe.y, 0.055)
        assert.ok(leg.knee.y > 0.448)
      }
      if (name === 'red') for (const arm of p.arms) near(arm.wrist.y, 0.064 * proportions[name].girth)
      else near(p.arms[1].wrist.y, 0.484)
      f.pose(4.4 * phase, 'sit', phase)
      f.body.traverseVisible((node) => {
        if (!(node instanceof Mesh) || !node.name.includes('streamer')) return
        const positions = node.geometry.getAttribute('position')
        let min = Infinity
        for (let i = 0; i < positions.count; i++) min = Math.min(min, positions.getY(i))
        if (name === 'hero') assert.ok(min < -0.424 && min >= -0.561)
        else assert.ok(min >= 0 && min < 0.076)
      })
    }
    f.dispose()
  }
})

test('overdrive in ascent opens a symmetrical fan of three tails on either side of the hero', () => {
  const f = makeFighter('hero')
  for (const t of [0.44, 1.33, 2.77, 3.83, 6.51]) {
    f.pose(t, 'ascend', 0.5, 1)
    const p = samplePose('hero', 'ascend', 0.5, 1)
    near(p.head.x, 0)
    assert.ok(p.head.z > p.hip.z + 0.12)
    assert.ok(p.arms[0].wrist.x < -0.27 && p.arms[1].wrist.x > 0.27)
    assert.ok(p.legs.every((l) => l.toe.y > 0.316 && Math.abs(l.toe.x) < 0.072))
    let l = 0,
      r = 0
    f.body.traverseVisible((node) => {
      if (!(node instanceof Mesh) || !node.name.includes('streamer')) return
      const positions = node.geometry.getAttribute('position')
      const tip = positions.getX(positions.count - 1)
      if (tip < -0.59) l++
      if (tip > 0.59) r++
    })
    assert.deepEqual([l, r], [3, 3])
  }
  f.dispose()
})

test('the packed ribbon shader normals agree with the Three.js area-weighted result', () => {
  for (const name of roles) {
    const fighter = makeFighter(name)
    for (const action of ['sway', 'ascend', 'sit'] as const) {
      fighter.pose(4.327, action, 0.506, 1)
      fighter.body.traverseVisible((mesh) => {
        if (!(mesh instanceof Mesh) || !mesh.name.includes('streamer')) return
        const direct = mesh.geometry.getAttribute('normal').array
        const comparison = mesh.geometry.clone()
        comparison.computeVertexNormals()
        assert.deepEqual(direct, comparison.getAttribute('normal').array)
        comparison.dispose()
      })
    }
    fighter.dispose()
  }
})

test('fall and rise are clamped inverse one-shots with a quiet held end and staggered contacts', () => {
  for (const name of roles) {
    const pose = (t: number) => samplePose(name, 'fall', t)
    const g = proportions[name].girth
    const idle = samplePose(name, 'idle', 0)
    const down = pose(1)
    assert.deepEqual(pose(0), idle)
    assert.deepEqual(pose(-0.3), idle)
    assert.deepEqual(pose(1.3), down)
    assert.deepEqual(pose(0.91), down)
    assert.ok(down.head.x < down.shoulder.x - 0.26)
    assert.ok(down.hip.x < -0.2)
    near(down.head.y, 0.224)
    assert.ok(Math.abs(down.shoulder.y - 0.104 * g) < 1e-6)
    near(down.hip.y, down.shoulder.y)
    for (const limb of down.arms) near(limb.wrist.y, 0.064 * g)
    for (const leg of down.legs) {
      near(leg.ankle.y, 0.064)
      near(leg.toe.y, 0.055)
    }
    near(pose(0.53).hip.y, down.hip.y)
    assert.ok(pose(0.53).shoulder.y > down.shoulder.y + 0.075)
    near(pose(0.67).shoulder.y, down.shoulder.y)
    assert.ok(pose(0.67).head.y > 0.228)
    near(pose(0.73).head.y, 0.224)
    assert.ok(pose(0.78).head.y > 0.242)
    assert.ok(pose(0.88).head.y > 0.224 && pose(0.88).head.y < 0.229)
    let previous = idle
    const axis = new Line3(),
      closest = new Vector3()
    for (let i = 0; i <= 200; i++) {
      const t = i / 200,
        p = pose(t)
      assert.deepEqual(p, samplePose(name, 'rise', 1 - t))
      assert.ok(p.hip.y >= 0.104 * g && p.shoulder.y >= 0.104 * g && p.head.y >= 0.224 - 1e-8)
      near(p.shoulder.distanceTo(p.hip), 0.446)
      near(p.head.distanceTo(p.shoulder), idle.head.distanceTo(idle.shoulder))
      assert.ok(p.head.distanceTo(previous.head) < 0.04)
      for (const [j, { start, elbow, wrist }] of p.arms.entries()) {
        near(start.distanceTo(elbow), 0.331)
        near(wrist.distanceTo(elbow), 0.331)
        assert.ok(elbow.y >= 0.055 * g && wrist.y >= 0.064 * g - 1e-8)
        assert.ok(elbow.distanceTo(previous.arms[j].elbow) < 0.042)
        assert.ok(wrist.distanceTo(previous.arms[j].wrist) < 0.042)
        // The wrist arcs clear of both legs when the feet leave the ground.
        for (const { socket, knee, ankle } of p.legs) {
          assert.ok(
            axis.set(socket, knee).closestPointToPoint(wrist, true, closest).distanceTo(wrist) >
              0.138 * g,
          )
          assert.ok(
            axis.set(knee, ankle).closestPointToPoint(wrist, true, closest).distanceTo(wrist) > 0.13 * g,
          )
        }
      }
      for (const [j, { socket, knee, ankle, toe }] of p.legs.entries()) {
        near(socket.distanceTo(knee), 0.45)
        near(ankle.distanceTo(knee), 0.45)
        assert.ok(knee.y >= 0.067 * g && ankle.y >= 0.064 && toe.y >= 0.055 - 1e-8)
        assert.ok(knee.distanceTo(previous.legs[j].knee) < 0.042)
      }
      previous = p
    }
  }
})

test('clothing mounts are stable body-local vectors even under moving mirrored parents', () => {
  for (const name of roles) {
    const f = makeFighter(name)
    const parent = new Group()
    parent.rotation.set(0.34, -0.67, 0.31)
    parent.scale.set(-1.7, 0.26, 2)
    parent.add(f.body)
    const refs = { ...f.anchors }
    const pin = f.costume.getObjectByName('Knot')
    assert.ok(pin)
    for (const a of [...actions, 'fall', 'rise'] as const)
      for (const t of [0, 0.357, 0.53, 0.73, 1]) {
        parent.position.set(1 + t, t * 2, -0.44 * t)
        f.body.position.set(4 * t, -2, 7)
        f.body.rotation.y = 0.344 * t
        f.body.scale.set(-1, 0.94, 1)
        parent.updateMatrixWorld(true)
        f.pose(t * 3, a, t, 0.916)
        const p = samplePose(name, a, t, 0.916)
        for (const key of ['neck', 'shoulder', 'hip', 'head'] as const) {
          assert.equal(refs[key], f.anchors[key])
          near(refs[key].distanceTo(p[key].clone().multiplyScalar(proportions[name].scale)), 0)
        }
        assert.equal(refs.knot, f.anchors.knot)
        near(refs.knot.distanceTo(attachment(name, p)), 0)
        near(f.body.localToWorld(refs.knot.clone()).distanceTo(pin.getWorldPosition(new Vector3())), 0)
        near(f.anchors.lean, p.lean)
        near(f.anchors.gaze, p.gaze)
        near(f.anchors.frontal, p.frontal)
      }
    f.dispose()
  }
})

test('the cobalt cape and its cyan hem share one continuous sheet that pools on the floor', () => {
  const f = makeFighter('blue')
  const panels = f.costume.children.filter((n) => n instanceof Mesh && n.name.includes('streamer'))
  assert.equal(panels.length, 2)
  const [field, trim] = panels
  assert.ok(field instanceof Mesh && trim instanceof Mesh)
  const vertices = field.geometry.getAttribute('position')
  assert.equal(vertices, trim.geometry.getAttribute('position'))
  assert.ok(field.geometry.index.count > 3 * trim.geometry.index.count)
  const bounds = () => new Box3().setFromBufferAttribute(vertices)
  f.pose(1.55, 'idle', 0.26)
  const raised = bounds()
  assert.ok(raised.max.x - raised.min.x > 1.61 && raised.max.y - raised.min.y > 1.2)
  const standing = signature(f)
  f.pose(1.96, 'idle', 0.26)
  assert.notEqual(signature(f), standing)
  for (let i = 0; i <= 48; i++) {
    f.pose(i * 0.023, 'fall', i / 48)
    assert.ok(bounds().min.y >= 0)
  }
  const pooled = bounds()
  assert.ok(pooled.max.y < 0.16 && pooled.max.z - pooled.min.z > 1.3)
  const quiet = signature(f)
  f.pose(55.31, 'rise', 0)
  assert.equal(signature(f), quiet)
  f.pose(1.55, 'idle', 0.26)
  assert.equal(signature(f), standing)
  f.dispose()
})

test('all four stunt drawings join role-specific idle and remain continuous through the turn', () => {
  const centre = new Vector3()
  const segment = new Line3()
  for (const name of roles)
    for (const action of stunts) {
      const idle = samplePose(name, 'idle', 0)
      assert.deepEqual(samplePose(name, action, 0), idle)
      assert.deepEqual(samplePose(name, action, 1), idle)
      let previous = idle
      let knot = attachment(name, previous)
      for (let i = 1; i <= 360; i++) {
        const p = samplePose(name, action, i / 360)
        const next = attachment(name, p)
        near(p.shoulder.distanceTo(p.hip), 0.446)
        assert.ok(next.distanceTo(knot) < 0.066)
        for (const [j, arm] of p.arms.entries()) {
          assert.ok(arm.elbow.distanceTo(previous.arms[j].elbow) < 0.05)
          for (const [a, b] of [
            [arm.start, arm.elbow],
            [arm.elbow, arm.wrist],
          ]) {
            segment.set(a, b).closestPointToPoint(p.head, true, centre)
            assert.ok(centre.distanceTo(p.head) >= 0.224 + 0.055 * proportions[name].girth)
          }
        }
        for (const [j, leg] of p.legs.entries())
          assert.ok(leg.knee.distanceTo(previous.legs[j].knee) < 0.052)
        previous = p
        knot = next
      }
    }
})

test('the stunt landmarks read in profile and the corkscrew travels in depth', () => {
  for (const role of roles) {
    const at = (action: Action, t: number) => samplePose(role, action, t)
    const inverted = at('spin', 0.5)
    assert.ok(inverted.head.y < inverted.hip.y - 0.6)
    assert.ok(inverted.legs.every((l) => l.toe.y > inverted.hip.y))
    assert.ok(Math.abs(inverted.arms[1].wrist.z - inverted.arms[0].wrist.z) > 0.64)
    assert.ok(at('spin', 0.345).head.x > 0.6 && at('spin', 0.64).head.x < -0.4)
    const snap = at('snap', 0.447)
    assert.ok(snap.arms[1].wrist.x > 1.18)
    assert.ok(at('snap', 0.23).head.x < -0.2 && at('snap', 0.65).head.x < 0)
    const slide = at('skid', 0.48)
    near(slide.legs[0].ankle.y, 0.064)
    near(slide.legs[1].ankle.y, 0.064)
    assert.ok(slide.arms[0].wrist.x < -0.6 && slide.arms[0].wrist.y < 0.14)
    assert.ok(slide.hip.y < 0.3 && slide.legs[0].toe.x > 0.94)
    const arc = at('rebound', 0.49)
    assert.ok(arc.hip.y > 1.445 && arc.head.x < arc.hip.x - 0.65)
    assert.ok(arc.legs.every((l) => l.ankle.y > 0.8 && l.ankle.x < arc.hip.x - 0.4))
  }
})
