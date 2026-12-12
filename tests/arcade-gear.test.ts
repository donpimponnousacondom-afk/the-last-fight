import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DoubleSide,
  Group,
  Mesh,
  OrthographicCamera,
  PerspectiveCamera,
  Vector4,
  type BufferGeometry,
  type ShaderMaterial,
} from 'three'
import { makeArcade } from '../src/battle/arcade-gear'
import { relics } from '../src/battle/relics'

const hand = relics.filter((d) => d.id !== 'black-crown')
function instance(id: string) {
  const prop = makeArcade(id)
  const [ink] = prop.body.children
  assert.ok(ink instanceof Mesh)
  assert.equal(prop.body.children.length, 1)
  const { geometry, material } = ink as Mesh<BufferGeometry, ShaderMaterial>
  const xyz = geometry.getAttribute('position').array as Float32Array
  const rgb = geometry.getAttribute('color').array as Uint8Array
  const snapshot = () => ({ xyz: xyz.slice(), rgb: rgb.slice() })
  return { ...prop, geometry, material, xyz, rgb, snapshot }
}

type XY = [number, number]
const cross = (a: XY, b: XY, c: XY) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

// Analytic overlap in the local drawing plane. The different depth layers
// need not share vertices. Every island, including the short chain links,
// must have a continuous path back to the hand through painted triangles.
function silhouette(g: BufferGeometry) {
  const pos = g.getAttribute('position')
  const index = g.index!.array
  const triangles: { pts: XY[]; x0: number; x1: number; y0: number; y1: number }[] = []
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((n): XY => [pos.getX(index[i + n]), pos.getY(index[i + n])])
    const area = cross(a, b, c)
    if (Math.abs(area) < 1e-10) continue
    triangles.push({
      pts: area > 0 ? [a, b, c] : [a, c, b],
      x0: Math.min(a[0], b[0], c[0]),
      x1: Math.max(a[0], b[0], c[0]),
      y0: Math.min(a[1], b[1], c[1]),
      y1: Math.max(a[1], b[1], c[1]),
    })
  }
  triangles.sort((a, b) => a.x0 - b.x0)
  const parents = triangles.map((_, i) => i)
  const root = (i: number): number => (i === parents[i] ? i : (parents[i] = root(parents[i])))
  const separate = (a: XY[], b: XY[]) =>
    a.some((p, i) => b.every((r) => cross(p, a[(i + 1) % 3], r) < -1e-8))
  for (let i = 0; i < triangles.length; i++) {
    const a = triangles[i]
    for (let j = i + 1; j < triangles.length && triangles[j].x0 <= a.x1 + 1e-8; j++) {
      const b = triangles[j]
      if (a.y0 > b.y1 + 1e-8 || a.y1 < b.y0 - 1e-8 || root(i) === root(j)) continue
      if (!separate(a.pts, b.pts) && !separate(b.pts, a.pts)) parents[root(j)] = root(i)
    }
  }
  const contains = (x: number, y: number) => triangles.some(({ pts }) => !separate(pts, [[x, y]]))
  return { islands: new Set(parents.map(root)).size, contains }
}

test('all eleven silhouettes close over the wrist and keep a continuous, unforked profile', () => {
  const sticks = new Set(['transfer', 'rush-hour', 'express', 'stillwater'])
  const linked = new Set(['double-take', 'third-rail'])
  const small = new Set(['transfer', 'express', 'afterimage', 'redline'])
  assert.equal(hand.length, 11)
  for (const { id } of hand) {
    const p = instance(id)
    assert.ok(['left', 'right'].includes(p.body.userData.socket))
    assert.equal(p.body.userData.relic, id)
    p.geometry.computeBoundingBox()
    const { min, max } = p.geometry.boundingBox!
    assert.ok(min.x < -0.105 && min.x >= -0.55, id)
    assert.ok(small.has(id) ? max.x > 0.55 && max.x < 0.9 : max.x > 0.9 && max.x <= 1.4, id)
    if (sticks.has(id) || linked.has(id)) {
      assert.ok(min.y < -0.043 && max.y > 0.043 && min.y > -0.14 && max.y < 0.14, id)
    } else {
      assert.ok(min.y < -0.1 && max.y > 0.1, id)
    }
    if (id === 'rush-hour') assert.ok(min.x < -0.46)
    for (const [bend, follow] of [
      [0, 0],
      [1, -1],
      [-1, 1],
      [1, 1],
      [-1, -1],
    ]) {
      p.setMotion(bend, follow)
      p.animate(0.42, 0.65)
      const { islands, contains } = silhouette(p.geometry)
      assert.equal(islands, 1, id + ' detached ink')
      for (const x of [-0.046, 0, 0.048])
        for (const y of [-0.026, 0, 0.026]) assert.ok(contains(x, y), id)
      if (!linked.has(id)) {
        // The rejected lightning forks read as a patch of floating colour.
        // Scan across the painted strip for a single solid interval, with
        // a paper-thin taper on the silver drawings and no empty slots.
        for (let x = 0.223; x < max.x * 0.865; x += 0.036) {
          let was = false,
            runs = 0,
            width = 0
          for (let k = -40; k <= 40; k++) {
            const inside = contains(x, k * 0.005)
            if (inside) width++
            if (inside && !was) runs++
            was = inside
          }
          assert.equal(runs, 1, id + ' split at ' + x)
          assert.ok(width >= 15 && width <= 30, id + ' stroke width ' + width + ' at ' + x)
        }
      }
      const radius = p.geometry.boundingSphere!.radius
      for (let j = 0; j < p.xyz.length; j += 3) {
        assert.ok(Math.hypot(p.xyz[j], p.xyz[j + 1], p.xyz[j + 2]) < radius, id)
      }
    }
    p.dispose()
  }
})

test('each family keeps its own enamel and dark keyline, with a bright edge even at idle', () => {
  for (const { id, wave, socket } of hand) {
    const p = instance(id)
    assert.equal(p.body.userData.socket, socket)
    let dark = 0,
      light = 0,
      signature = 0
    for (let i = 0; i < p.rgb.length; i += 3) {
      const r = p.rgb[i],
        g = p.rgb[i + 1],
        b = p.rgb[i + 2]
      if (Math.max(r, g, b) < 64) dark++
      if (Math.min(r, g, b) > 185) light++
      if (wave === 'white' && r < 140 && g > 130 && b > 95) signature++
      if (wave === 'yellow' && r > 220 && g > 110 && b < 140) signature++
      if (wave === 'blue' && b > 225 && r < 115) signature++
      if (wave === 'red' && r > 175 && g < 118 && b < 147) signature++
    }
    const vertices = p.rgb.length / 3
    assert.ok(dark > 0.04 * vertices && light > 0 && signature > 0.18 * vertices, id)
    p.dispose()
  }
})

test('the ivory bars remain visibly wider than the links, and follow the signed hand motion', () => {
  for (const id of ['double-take', 'third-rail']) {
    const p = instance(id)
    const { contains } = silhouette(p.geometry)
    const pair = id === 'double-take'
    const bars = pair
      ? [
          [0.257, 0],
          [0.94, -0.016],
        ]
      : [
          [0.148, 0],
          [0.596, 0.015],
          [1.077, 0.023],
        ]
    const links = pair
      ? [[0.57, -0.026]]
      : [
          [0.353, -0.005],
          [0.824, 0.024],
        ]
    for (const [x, y] of bars) {
      assert.ok(contains(x, y - 0.035) && contains(x, y + 0.035), id)
    }
    for (const [x, y] of links) {
      assert.ok(contains(x, y) && !contains(x, y - 0.035), id)
    }
    for (const direction of [-1, 1]) {
      p.setMotion(direction)
      p.animate(0.42, 0.85)
      p.geometry.computeBoundingBox()
      const box = p.geometry.boundingBox!
      assert.ok(direction > 0 ? box.max.y > 0.55 : box.min.y < -0.55, id)
    }
    p.dispose()
  }
})

test('absolute time only travels through the pigment, while the two joint lags are independent and reversible', () => {
  for (const { id, period } of hand) {
    const p = instance(id)
    const s = period * 0.331
    p.animate(s, 0.47)
    const rest = p.snapshot()
    p.animate(s + 0.127 * period, 0.47)
    assert.deepEqual(p.xyz, rest.xyz, id + ' drifted')
    assert.notDeepEqual(p.rgb, rest.rgb, id + ' has no glint')
    p.setMotion(0.72, -0.86)
    p.animate(s, 0.47)
    const posed = p.snapshot()
    assert.notDeepEqual(p.xyz, rest.xyz, id + ' has no follow-through')
    if (id === 'double-take' || id === 'third-rail') {
      p.setMotion(0.72, 0.86)
      p.animate(s, 0.47)
      assert.notDeepEqual(p.xyz, posed.xyz, id)
      p.setMotion(-0.72, -0.86)
      p.animate(s, 0.47)
      assert.notDeepEqual(p.xyz, posed.xyz, id)
    }
    p.setMotion(0.72, -0.86)
    for (const time of [s - period, s + period * 117, s]) {
      p.animate(time, 0.47)
      assert.deepEqual(p.snapshot(), posed, id)
    }
    p.setMotion(9)
    p.animate(s, 2)
    const full = p.snapshot()
    p.setMotion(1, 1)
    p.animate(s, 1)
    assert.deepEqual(p.snapshot(), full, id)
    p.setMotion()
    p.animate(s, 0.47)
    assert.deepEqual(p.snapshot(), rest, id)
    assert.equal(p.geometry.getAttribute('position').array, p.xyz)
    assert.equal(p.geometry.getAttribute('color').array, p.rgb)
    assert.throws(() => p.animate(NaN), RangeError)
    assert.throws(() => p.animate(0, Infinity), RangeError)
    assert.throws(() => p.setMotion(0, NaN), RangeError)
    p.dispose()
  }
})

test('front, mirrored and reverse views keep the highlights in front of enamel and behind the wrist', () => {
  const lenses = [
    new PerspectiveCamera(35, 16 / 9, 0.04, 100),
    new OrthographicCamera(-2, 2, 1, -1, 0.04, 100),
  ]
  for (const { id } of hand) {
    const p = instance(id)
    const layer = p.geometry.getAttribute('printLayer')
    assert.equal(p.material.side, DoubleSide)
    assert.equal(p.material.toneMapped, false)
    const offsets = new Set<number>()
    for (let i = 0; i < layer.count; i++) {
      assert.equal(layer.getY(i), 0, id + ' has a label')
      assert.equal(layer.getX(i), p.xyz[3 * i + 2])
      offsets.add(layer.getX(i))
    }
    assert.ok(offsets.size >= 6)
    const depths = Array.from(offsets).sort((a, b) => b - a)
    for (const camera of lenses)
      for (const yaw of [0, 0.9, Math.PI / 2, 2.1, Math.PI])
        for (const face of [-1, 1]) {
          p.body.rotation.set(0.15, yaw, -0.37)
          p.body.scale.set(0.9 * face, 0.9, 0.9)
          p.body.position.set(-0.6, 0.02, -7)
          p.body.updateMatrixWorld()
          const m = p.body.matrixWorld
          const point = new Vector4(0.27, 0.025, 0, 1).applyMatrix4(m)
          const clip = point.clone().applyMatrix4(camera.projectionMatrix)
          let previous = clip.z / clip.w
          for (const dz of depths) {
            // Mirror the vertex calculation with both kinds of projection.
            const corrected = point.clone()
            corrected.z += dz * new Vector4(0, 1, 0, 0).applyMatrix4(m).length()
            corrected.applyMatrix4(camera.projectionMatrix)
            const ink = clip.clone()
            ink.z = (corrected.z * clip.w) / corrected.w
            assert.equal(ink.x / ink.w, clip.x / clip.w)
            assert.equal(ink.y / ink.w, clip.y / clip.w)
            assert.ok(ink.z / ink.w > previous, id)
            previous = ink.z / ink.w
          }
        }
    p.dispose()
  }
})

test('handoffs preserve edits to the root, support the head accessory and release a single draw exactly once', () => {
  const a = new Group(),
    b = new Group()
  for (const { id } of relics) {
    const p = instance(id)
    a.add(p.body)
    p.mount()
    if (id === 'black-crown') assert.equal(p.material.uniforms.worn.value, 1)
    p.body.position.set(0.13, -0.11, 0.32)
    p.body.scale.set(-1.3, 1.3, 1.3)
    p.body.rotation.set(0.05, 0.4, 0.27)
    p.body.updateMatrix()
    const saved = p.body.matrix.clone()
    b.add(p.body)
    p.mount(false)
    p.setMotion(-0.05, 0.84)
    p.animate(0.77, 0.83)
    p.body.updateMatrix()
    assert.deepEqual(p.body.matrix, saved)
    assert.equal(a.children.length, 0)
    assert.equal(p.body.parent, b)
    let releases = 0
    p.geometry.addEventListener('dispose', () => releases++)
    p.material.addEventListener('dispose', () => releases++)
    p.dispose()
    p.dispose()
    assert.equal(b.children.length, 0)
    assert.equal(releases, 2)
  }
  assert.throws(() => makeArcade('unknown'), RangeError)
})
