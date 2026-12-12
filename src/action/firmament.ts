import {
  BufferGeometry,
  CustomBlending,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RingGeometry,
  ShaderMaterial,
  Vector3,
} from 'three'
import { road, smooth, peak, type Stage } from './stage'
import { release, stopZ } from './orbit'
import { astrolabe, meridians } from './firmament-glsl'

const tau = 2 * Math.PI

// Inclination, longitude, latitude, angular run, radius, drift, number of
// stops. Each line is a separate railway around the same celestial sphere.
// Line 0 is the scarlet express. Interchanges use a second white ring.
const routes = [
  [0.32, 0.22, 0.081, 0.91, 1, 0.49, 16],
  [-0.28, -0.35, 0.034, 1, 0.97, -0.23, 18],
  [0.06, 0.09, 0.229, 0.82, 0.92, 0.16, 20],
  [0.87, 0.83, -0.06, 0.7, 0.88, -0.34, 9],
  [-1.12, -0.53, 0.08, 0.54, 0.91, 0.37, 11],
  [0.69, -1.47, 0.0, 0.76, 1.022, 0.18, 12],
  [0.18, 0.97, 0.258, 0.95, 0.63, -0.43, 12],
  [-0.06, 0.13, 0.025, 1, 0.606, 0.54, 14],
  [1.029, 0.25, 0.19, 0.61, 0.754, 0.21, 9],
] as const

// Precompute ribbons and stops in unit-sphere coordinates. Only a handful
// of uniforms change on a seek, including during the breakup. Side normals
// store the tangent used to give strokes their width in the current view.
function atlas() {
  const geo = new BufferGeometry()
  const positions: number[] = [],
    tangents: number[] = [],
    uv: number[] = [],
    track: number[] = [],
    ids: number[] = []
  const indices: number[] = [],
    stops: number[] = []
  for (const [id, [bank, yaw, lat, run, scale, rate, n]] of routes.entries()) {
    const start = id === 0 ? 0.73 : id * 1.63
    let prev = 0
    const steps = n * 16
    const ramp = (t: number, a: number) => Math.min(0.164, Math.max(0, (t - a) * tau * run))
    const path = (t: number) => {
      const turn = start + t * tau * run
      const y =
        lat + (id % 3 === 2 ? 0 : ramp(t, 0.124) - ramp(t, 0.285) - ramp(t, 0.571) + ramp(t, 0.833))
      return new Vector3(Math.cos(turn) * Math.cos(y), Math.sin(y), Math.sin(turn) * Math.cos(y))
        .applyAxisAngle(xAxis, bank)
        .applyAxisAngle(yAxis, yaw)
    }
    for (let j = 0; j <= steps; j++) {
      const phase = j / steps,
        pos = path(phase)
      const dir = path(phase + 0.0001)
        .sub(path(phase - 0.0001))
        .normalize()
      const point = (x: number, y: number, style: number) => {
        positions.push(pos.x, pos.y, pos.z)
        tangents.push(dir.x, dir.y, dir.z)
        uv.push(x, y)
        track.push(phase, scale, rate, style)
        ids.push(id)
      }
      // The stop quads share the exact centre of the paired rail vertices.
      const i = positions.length / 3
      point(phase, -1, 0)
      point(phase, 1, 0)
      if (j !== 0) indices.push(prev, prev + 1, i, prev + 1, i + 1, i)
      prev = i
      if (j % 16 === 0 && (j !== steps || run !== 1)) {
        const q = j / 16
        const style = (q + id) % 4 === 0 ? 2 : 1
        for (const [x, y] of [
          [-1, -1],
          [-1, 1],
          [1, -1],
          [1, 1],
        ])
          point(x, y, style)
        stops.push(i + 2, i + 3, i + 4, i + 3, i + 5, i + 4)
      }
    }
  }
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geo.setAttribute('normal', new Float32BufferAttribute(tangents, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.setAttribute('track', new Float32BufferAttribute(track, 4))
  geo.setAttribute('routeId', new Float32BufferAttribute(ids, 1))
  // The midnight centres occlude both incoming and outgoing rail lines.
  geo.setIndex(indices.concat(stops))
  return geo
}
const xAxis = new Vector3(1, 0, 0),
  yAxis = new Vector3(0, 1, 0)

/** A mechanical alignment becomes a spherical transit diagram. All times
 * are local to the uninterrupted orbit. Both drawings are in the HDR
 * world, so wet-surface reflections and depth work from a manual camera. */
export function firmament(d: Stage): (t: number) => void {
  const uniforms = {
    chartTime: { value: 0 },
    link: { value: 0 },
    surge: { value: 0 },
    opening: { value: 0 },
    distanceOut: { value: 1 },
    turn: { value: 0 },
    fade: { value: 0 },
    align: { value: 0 },
  }
  function layer(
    geometry: BufferGeometry,
    shader: { vertexShader: string; fragmentShader: string },
    name: string,
    order: number,
  ) {
    const material = new ShaderMaterial({
      uniforms,
      ...shader,
      transparent: true,
      side: DoubleSide,
      forceSinglePass: true,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    })
    const mesh = new Mesh(geometry, material)
    mesh.name = name
    mesh.renderOrder = order
    mesh.frustumCulled = false
    d.ends(() => {
      geometry.dispose()
      material.dispose()
    })
    return mesh
  }
  const network = layer(atlas(), meridians, 'Celestial railways', 35)
  const dial = layer(new RingGeometry(0.395, 1.695, 192, 3), astrolabe, 'Station clock', 34)
  const body = d.group(dial, network)
  body.name = 'Firmament'
  body.visible = false
  body.position.set(0, road + 1.399, stopZ)
  return (t: number) => {
    body.visible = t > 6.3 && t < 14.8
    if (!body.visible) return
    const age = Math.max(0, t - release)
    const align = smooth(t, 6.99, 9.42)
    const leave = smooth(t, 13, 14.8)
    const click = smooth(t, 9.838, 9.962)
    const fall = smooth(t, 11.31, 12.95)
    const pull = smooth(t, 10.43, release)
    // At 1.49 seconds the express line starts slowing. Match its speed
    // on both sides of the transition into the outer orbit.
    const distance =
      13 * Math.min(age, 1.49) + 6.65 * (1 - Math.exp((-13 / 6.65) * Math.max(0, age - 1.49)))
    const snap = peak(age, 0.071, 0.091) * smooth(t, 10.718, 10.816)
    uniforms.chartTime.value = t - 6.3
    uniforms.align.value = align
    uniforms.link.value = smooth(t, 6.3, 8.35)
    uniforms.opening.value = smooth(t, release, 11.31)
    uniforms.surge.value = snap + 0.68 * peak(age, 0.352, 0.237) * smooth(t, 10.71, 10.88)
    uniforms.fade.value = leave
    uniforms.turn.value =
      0.29 * (t - 6.3) -
      0.262 * Math.max(0, t - 8.94) +
      0.168 * click +
      0.31 * pull +
      1.12 * (1 - Math.exp(-age * 2.7)) +
      0.395 * age
    uniforms.distanceOut.value = (4.61 - 0.84 * align) * (1 - pull) + 0.674 * pull + distance
    // Fold from behind the crossed fingers into a horizontal clock over
    // the intersection. Its far arc passes between the rooftops.
    dial.visible = t > 6.97
    dial.position.set(
      0.131 * align * (1 - fall),
      1.42 * (1 - align) + 0.205 * align + 0.39 * smooth(t, 10.82, 11.55) + 1.423 * fall,
      -(0.97 + 0.761 * (1 - align) + 0.234 * distance) * (1 - fall),
    )
    dial.rotation.set(
      -1.07 * (1 - align) - Math.PI * 0.5 * fall,
      0.578 * (1 - align),
      0.23 * (1 - align),
      'YXZ',
    )
    dial.scale.setScalar(
      1.48 * (1 - align) + 0.626 * align - 0.07 * pull + (0.413 - 0.057 * fall) * distance,
    )
  }
}
