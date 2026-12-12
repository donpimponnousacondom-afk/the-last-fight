import {
  Euler,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  type Material,
  type Object3D,
} from 'three'
import { makePeel } from '../battle/peel'
import { tau } from '../battle/cast-motion'
import { frozenBlock } from './rival'
import { burstAt, skyPane } from './sky-motion'
import { arc, smooth, span, tween, type Stage } from './stage'
const { sin, cos, PI } = Math

export function skyCityAt(s: number) {
  const spark = smooth(s, burstAt, 93.417)
  const flare = smooth(s, 93.034, 96.331)
  const wheel = smooth(s, 95.632, 100.082)
  const sweep = smooth(s, 99.748, 103.013)
  const breakUp = smooth(s, 102.882, 104.097)
  return {
    lift: 0.615 + 0.116 * spark + 0.059 * flare + 0.054 * wheel + 0.082 * sweep + 0.074 * breakUp,
    orbit: 0.165 + 0.112 * spark + 0.368 * flare + 0.951 * wheel + 1.796 * sweep + 0.597 * breakUp,
    debris: 0.52 + 0.093 * spark + 0.089 * flare + 0.104 * wheel + 0.061 * sweep + 0.133 * breakUp,
    radius: 22 + 2.55 * spark + 1.827 * flare + 3.612 * wheel + 4.011 * sweep,
    sweep,
    breakUp,
    table: smooth(s, 104.409, 106.891),
  }
}

// The dislodged ring and the tabletop are two arrangements of the same
// instanced bricks. Exchange their transforms in world space. An individual
// block falls on a parabola, pitches onto its landing face and skips once.
function avalanche(d: Stage) {
  const { debris } = d.m
  const group = debris.group
  debris.pose(1, 32, 'floor')
  const rests = group.children
    .filter((o): o is InstancedMesh => o instanceof InstancedMesh)
    .map((mesh) => {
      const floor = Array.from({ length: mesh.count }, (_, i) => {
        const m = new Matrix4()
        mesh.getMatrixAt(i, m)
        const xyz = new Vector3(),
          q = new Quaternion(),
          size = new Vector3()
        m.decompose(xyz, q, size)
        return { xyz, q, size }
      })
      return { mesh, floor }
    })
  const matrix = new Matrix4(),
    xyz = new Vector3(),
    spin = new Quaternion(),
    size = new Vector3()
  return (s: number, state: ReturnType<typeof skyCityAt>) => {
    const { debris: amount, orbit, radius } = state
    const release = smooth(s, burstAt, 99.664)
    group.position.set(-1.75 * (1 - release), 7.36 + 1.57 * release, 1.5 - 4.1 * release)
    group.rotation.z = 0.29 + 0.183 * release + 0.124 * state.sweep
    if (s >= 106.856) {
      group.position.setScalar(0)
      group.rotation.z = 0
      debris.pose(1, 32, 'floor')
      return
    }
    debris.pose(amount, radius, 'ring', 0.3 + orbit)
    // Newly exposed fragments emerge from the bright ring over twelve
    // frames. Keeping the original count intact preserves the frozen block.
    const prior = skyCityAt(s - 0.2).debris
    for (const { mesh } of rests) {
      const n = mesh.instanceMatrix.count
      const first = Math.ceil(prior * n)
      for (let i = first; i < mesh.count; i++) {
        const birth = 1 - smooth(i, prior * n, amount * n)
        mesh.getMatrixAt(i, matrix)
        mesh.setMatrixAt(i, matrix.scale(size.setScalar(birth)))
      }
    }
    if (s <= 104.165) return
    group.updateMatrix()
    for (const { mesh, floor } of rests) {
      for (let i = 0; i < mesh.count; i++) {
        const stagger = ((i * 43) % 109) / 109
        const age = s - 104.165 - 0.621 * stagger
        const flight = 1.575 + 0.182 * sin(i * 1.443)
        const drift = smooth(age, 0, flight)
        const fall = span(age, 0, flight)
        mesh.getMatrixAt(i, matrix)
        matrix.premultiply(group.matrix).decompose(xyz, spin, size)
        const rest = floor[i]
        if (rest) {
          const bounce = arc(span(age, flight, flight + 0.242))
          xyz.x = tween(xyz.x, rest.xyz.x, drift)
          xyz.z = tween(xyz.z, rest.xyz.z, drift)
          xyz.y = tween(xyz.y, rest.xyz.y, fall * fall) + bounce * (0.037 + 0.242 * stagger)
          spin.slerp(rest.q, drift)
          size.lerp(rest.size, drift)
        } else {
          xyz.y -= 17.5 * fall * fall
          size.multiplyScalar(1 - smooth(fall, 0.48, 1))
        }
        mesh.setMatrixAt(i, matrix.compose(xyz, spin, size))
      }
      mesh.instanceMatrix.needsUpdate = true
    }
    group.position.setScalar(0)
    group.rotation.z = 0
  }
}

// Take the actual train out of its platform clipping planes. Within this
// passage its tunnel, rail arc and fall all belong to one continuous orbit.
function moonTrain(d: Stage) {
  const vehicle = d.m.stage.metro.train.clone(true)
  vehicle.visible = true
  vehicle.position.set(15.68, 4.21, -13)
  vehicle.rotation.set(0, 0, 0)
  const bank = new Map<Material, Material>()
  vehicle.traverse((node: Object3D) => {
    if (!(node instanceof Mesh)) return
    const clone = (source: Material) => {
      if (!bank.has(source)) {
        const m = source.clone()
        m.clippingPlanes = null
        bank.set(source, m)
      }
      return bank.get(source)!
    }
    node.material = Array.isArray(node.material) ? node.material.map(clone) : clone(node.material)
  })
  const orbit = d.group(vehicle)
  orbit.name = '6 · freed train'
  d.ends(() => bank.forEach((m) => m.dispose()))
  return (s: number) => {
    const u = smooth(s, 99.405, 104.279)
    const a = PI + tau * u
    const fall = span(s, 103.809, 105.992)
    orbit.visible = s > 99.406 && s < 105.992
    orbit.position.set(
      13.13 * sin(a),
      7.971 + 7.86 * cos(a) - 22 * fall * fall,
      5.144 + 3.03 * sin(a) - 9.17 * fall,
    )
    orbit.rotation.set(-0.19 - 0.477 * fall, -0.197, -a, 'ZYX')
    orbit.scale.setScalar(0.566 * smooth(s, 99.405, 100.335) * (1 - smooth(s, 105.492, 105.992)))
  }
}

function fleet(d: Stage) {
  const { m } = d
  const before = d.temp.children.length
  frozenBlock(d)
  const fixed = d.temp.children.slice(before)
  const trim = fixed.find((c) => c.name === 'Stillness · suspended trim')!
  const hubs = fixed
    .filter((c) => c !== trim)
    .map((node) => ({ node, start: node.position.clone(), q: node.quaternion.clone() }))
  const caps = m.traffic.cabs.map(({ cab }) => ({
    cab,
    from: cab.position.clone(),
    q: cab.quaternion.clone(),
  }))
  const spin = new Quaternion(),
    dest = new Quaternion(),
    euler = new Euler(0, 0, 0, 'YXZ')
  const axis = new Vector3(0.321, 0.692, 1).normalize()
  const point = new Vector3()
  const parked = [
    [9.061, 0.791, -3.69, -0.458, 0.33],
    [15.411, 0.211, -5.431, 0.071, -1.11],
  ]
  return (s: number, state: ReturnType<typeof skyCityAt>) => {
    const wake = smooth(s, burstAt, 95.566)
    const drop = smooth(s, burstAt, 97.314)
    trim.visible = drop < 1
    trim.position.set(0, -29 * drop * drop, 18 * drop)
    for (const [i, { node, start, q }] of hubs.entries()) {
      const u = smooth(s, burstAt + 0.075 * i, 96.13 + 0.296 * i)
      node.visible = u < 1
      node.position.copy(start)
      node.position.x += 11.341 * u * (i === 0 ? 1 : -1)
      node.position.y += 2.319 * arc(u) - 23.201 * u * u
      node.position.z += 6.562 * u
      node.quaternion.copy(q).premultiply(spin.setFromAxisAngle(axis, 13.61 * u))
    }
    for (const [j, { cab, from, q }] of caps.entries()) {
      const a = (tau * j) / 5 + 0.58 + state.orbit
      const lift = smooth(s, burstAt + 0.049 * j, 95.224 + 0.197 * j)
      point.set(12 * cos(a) - 1, 7.84 + 5 * sin(a) + 2.315 * state.sweep, 6 + 4 * sin(2 * a))
      // The one cab visible behind the lens during the orbit returns by
      // the far shoulder of the arc, outside the two central silhouettes.
      cab.position.lerpVectors(from, point, lift)
      if (j === 3) cab.position.x += 25.51 * arc(lift)
      cab.position.y += (1.179 + 0.347 * j) * arc(lift)
      cab.rotation.set(0.113 * lift * sin(a), 0.2 - a * 0.84, a + 0.35, 'YXZ')
      cab.quaternion.slerp(q, 1 - lift)
      const fall = span(s, 104.152 + 0.052 * j, 106.381 + 0.055 * j)
      const move = smooth(fall, 0, 1)
      const to = parked[j - 1]
      cab.visible = !!to || fall < 1
      if (to) {
        const [x, y, z, roll, turn] = to
        point.set(x, y, z)
        const high = cab.position.y
        cab.position.lerp(point, move)
        const land = span(fall, 0, 0.853)
        cab.position.y = tween(high, y, land * land) + 0.447 * arc(span(fall, 0.853, 1))
        dest.setFromEuler(euler.set(0, turn, roll, 'YXZ'))
        cab.quaternion.slerp(dest, move)
      } else {
        cab.position.z -= 18.94 * move
        cab.position.y -= 34.76 * fall * fall
      }
    }
    const gone = span(s, 103.712, 105.949)
    m.coach(
      119 + 9.319 * wake + state.sweep,
      0.895 + 0.105 * wake,
      [
        -6.34 - 6.64 * wake + 1.337 * state.sweep,
        0.11 + 5.923 * wake - 28.517 * gone * gone,
        8.068 - 6.773 * wake - 15 * gone,
      ],
      -0.227 * wake,
    )
    m.bus.body.rotation.z = 0.346 * wake - 1.715 * state.sweep - 2.123 * gone
    m.bus.body.visible = gone < 1
  }
}

export function skyCity(d: Stage) {
  const { m } = d
  const rubble = avalanche(d)
  const traffic = fleet(d)
  const train = moonTrain(d)
  const peel = makePeel()
  d.temp.add(peel.body)
  d.ends(peel.dispose)
  const lane = peel.body.getObjectByName('Flying lane 6') as Mesh
  const leading = lane.geometry.getAttribute('position')
  const corner = new Vector3()
  const sash = m.pane.body.getObjectByName('Floating window')!
  const left = new Vector3(),
    right = new Vector3()
  return (s: number) => {
    const state = skyCityAt(s)
    m.tabletop(state.table)
    m.buildings.pose(state.lift, 0.45 + 0.37 * state.orbit)
    for (const { body, floor } of m.buildings.units) {
      if (floor < 0 && body.visible) body.scale.multiplyScalar(1 - smooth(state.lift, 0.718, 0.78))
      body.position.y -= state.table * state.table * 11.51
    }
    traffic(s, state)
    rubble(s, state)
    train(s)
    peel.body.visible = state.table < 1
    peel.body.position.copy(m.stage.block.position)
    peel.pose(s - (76 + 8 / 3), 1, state.sweep)
    // The scarf hooks the actual moving lip of the foremost lane.
    if (state.sweep > 0 && lane.visible) {
      // Seven pairs form each lane cross-section. The second vertex is
      // the front edge of the painted face on the last cross-section.
      corner.fromBufferAttribute(leading, leading.count - 7 * 2 + 1)
      lane.localToWorld(corner)
    } else corner.set(-18, 0.064, 13.598)
    const pane = skyPane(s)
    m.windowAt(pane.clock, pane.free, pane.position)
    m.pane.body.scale.setScalar(pane.scale)
    m.pane.body.rotation.z = pane.roll
    m.pane.pose(pane.clock, pane.free, pane.tap)
    sash.localToWorld(left.set(-0.851, 0.388, 0.284))
    sash.localToWorld(right.set(0.851, 0.388, 0.284))
    return { corner, left, right }
  }
}
