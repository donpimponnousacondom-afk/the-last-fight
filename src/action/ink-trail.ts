import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three'
import { clamp } from '../battle/cast-motion'
import type { Stage } from './stage'

// A pressure stroke has a broad translucent body, a narrow white leading
// edge and two gaps of bare air. Each section is sampled in world space.
// It leaves the hinge behind as the fighter moves, even on a reversed seek.
export function inkTrail(d: Stage, tint: number, duration = 0.145) {
  const count = 38,
    index: number[] = []
  const g = new BufferGeometry()
  const points = new Float32BufferAttribute(new Float32Array((count + 1) * 6), 3)
  const uv = new Float32BufferAttribute(new Float32Array((count + 1) * 4), 2)
  for (let i = 0; i <= count; i++) {
    const j = i * 2
    uv.setXY(j, i / count, 0)
    uv.setXY(j + 1, i / count, 1)
    if (i < count) index.push(j, j + 1, j + 2, j + 1, j + 3, j + 2)
  }
  g.setIndex(index)
  g.setAttribute('position', points)
  g.setAttribute('uv', uv)
  const mat = new ShaderMaterial({
    uniforms: { tint: { value: new Color(tint).multiplyScalar(2.42) }, gain: { value: 1 } },
    transparent: true,
    blending: AdditiveBlending,
    side: DoubleSide,
    forceSinglePass: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `varying vec2 p;
      void main(){p=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 p;uniform vec3 tint;uniform float gain;
      void main(){
       float u=p.x,v=p.y,feather=clamp(fwidth(v),.008,.18);
       float body=smoothstep(.0,.971,v)*.38;
       float lip=smoothstep(.86-feather,.89+feather,v);
       float filament=1.-smoothstep(.007,.03+feather,abs(v-.59-.063*u*u));
       float gap=smoothstep(.0,.029+feather,abs(v-.768));
       float tip=smoothstep(0.,.04,u)*pow(max(0.,1.-u),1.4);
       vec3 ink=tint*(body*gap+filament*.36+lip*.62)+vec3(lip*.843);
       gl_FragColor=vec4(ink,tip*gain);
      }`,
  })
  const mesh = new Mesh(g, mat)
  mesh.name = 'Kinetic ink'
  mesh.frustumCulled = false
  mesh.visible = false
  d.temp.add(mesh)
  d.ends(() => {
    g.dispose()
    mat.dispose()
  })
  return (age: number, range: number, path: (u: number) => [Vector3, Vector3], gain = 1) => {
    mesh.visible = age > 0 && age < range + duration && gain > 0.001
    if (!mesh.visible) return
    mat.uniforms.gain.value = gain
    for (let i = 0; i <= count; i++) {
      const t = age - (i / count) * duration
      const [a, b] = path(clamp(t / range))
      const weight = (1 - i / count) ** 0.68 * clamp(t / 0.018)
      a.lerp(b, 1 - weight)
      points.setXYZ(2 * i, a.x, a.y, a.z)
      points.setXYZ(2 * i + 1, b.x, b.y, b.z)
    }
    points.needsUpdate = true
  }
}

// A calligraphic crescent rooted at the point that drives the gesture.
// Using a second, lagged edge keeps the emitter and trail synchronized.
export function flourish(
  d: Stage,
  point: readonly number[],
  radius: number,
  tint: number,
  from: number,
  to: number,
  span = 0.236,
  slant = 0,
) {
  const stroke = inkTrail(d, tint, span * 0.811)
  return (age: number, strength = 1) => {
    stroke(
      age,
      span,
      (u) => {
        const a = from + (to - from) * u
        const at = (r: number) =>
          new Vector3(
            point[0] + radius * Math.cos(a) * r,
            point[1] + radius * Math.sin(a) * r,
            point[2] + slant * radius * Math.cos(a) * r,
          )
        return [at(0.831 + 0.161 * (2 * u - 1) ** 2), at(1)]
      },
      strength,
    )
  }
}
