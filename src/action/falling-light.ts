import {
  AdditiveBlending,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three'
import { deckFlex, decks, echoParry, windowBeat } from '../battle/landings'
import { seededRandom } from '../diorama/construction.js'
import { smooth, type Stage } from './stage'

// All times here are camera seconds. The fighters hold the crossing,
// but hot filings still fall. The last few escape the wet ironwork.
export const lockPoint = [-6.39, 11.145, 4.936] as const
const gravity = 16.78
const { abs, cos, sin, sqrt, min, max } = Math

function ribAt(x: number, z: number) {
  const deck = decks[x < -6.555 ? 2 : 3]
  if (abs(x - deck.x) > deck.w / 2 || z < deck.back || z > deck.front) return false
  if (z > deck.front - 0.084 || z < deck.back + 0.084) return true
  const pitch = (deck.w - 0.043) / (Math.ceil(deck.w / 0.071) - 1)
  const j = (x - deck.x + (deck.w - 0.043) / 2) / pitch
  return abs(j - Math.round(j)) * pitch < 0.021
}

type Filing = {
  start: number
  life: number
  seed: number
  hot: number
  width: number
  pos: Vector3
  vel: Vector3
  strike: number
  bounce: Vector3
  height: number
}

export function filings() {
  const rand = seededRandom(406201)
  const spit: Filing[] = []
  for (let i = 0; i < 258; i++) {
    const spray = i < 48
    const travel = rand()
    const offset = i === 0 ? 0 : rand() ** 1.65 * (spray ? 0.061 : 0.112)
    const start = echoParry + offset
    const pos = new Vector3(...lockPoint)
    pos.y -= 0.155 * smooth(offset, 0.068, 0.142)
    pos.z -= 0.032 * rand()
    const side = rand() < 0.463 ? -1 : 1
    const a = side * (0.04 + rand() ** 1.72 * 0.733)
    const speed = 1.507 + travel * 5.433
    const vel = new Vector3(
      spray ? side * (3.548 + rand() * 5.28) : speed * sin(a) - 0.36,
      spray ? (-0.31 + rand()) * 6.53 : -speed * cos(a),
      (rand() - 0.44) * (spray ? 4.7 : 2.68),
    )
    let height: number = decks[2].y,
      fall = 0
    // Intersect a moving landing rather than a hard-coded height.
    for (let n = 0; n < 4; n++) {
      fall = (vel.y + sqrt(vel.y ** 2 + 2 * gravity * (pos.y - height))) / gravity
      height = decks[2].y + deckFlex(windowBeat(start + fall), 2)
    }
    const hit = ribAt(pos.x + fall * vel.x, pos.z + fall * vel.z)
    const strike = hit ? fall : Infinity
    const bounce = new Vector3(0.42 * vel.x + (rand() - 0.5) * 3, 0.33 + rand() * 1.487, vel.z * 0.43)
    const life = spray
      ? 0.085 + 0.148 * rand()
      : min(0.278 + rand() * 0.446, strike + (2 * bounce.y) / gravity)
    const seed = rand()
    spit.push({
      start,
      life,
      seed,
      hot: 0.55 + 0.45 * rand(),
      width: 0.0041 + 0.0048 * seed ** 3,
      pos,
      vel,
      strike,
      bounce,
      height,
    })
  }
  return spit
}

export function falling(f: Filing, t: number, p: Vector3) {
  const at = min(t, f.strike)
  p.copy(f.pos).addScaledVector(f.vel, at)
  p.y -= 0.5 * gravity * at * at
  if (t > at) {
    const b = t - at
    p.addScaledVector(f.bounce, b)
    p.y = f.height + f.bounce.y * b - 0.5 * gravity * b * b
  }
  return p
}

export function fallingLight(d: Stage) {
  const iron = filings()
  const geo = new BufferGeometry()
  const attr = (size: number) =>
    new Float32BufferAttribute(iron.length * 4 * size, size).setUsage(DynamicDrawUsage)
  const p = attr(3),
    v = attr(3),
    data = attr(4)
  const index: number[] = []
  for (let j = 0; j < iron.length; j++) {
    const i = j * 4
    index.push(i, i + 1, i + 2, i + 1, i + 3, i + 2)
  }
  geo.setIndex(index)
  geo.setAttribute('position', p)
  geo.setAttribute('tangent3', v)
  geo.setAttribute('filing', data)
  const mat = new ShaderMaterial({
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
    toneMapped: false,
    vertexShader: `
      attribute vec3 tangent3;
      attribute vec4 filing;
      varying vec4 uvTemp;
      void main(){
        vec4 end=modelViewMatrix*vec4(position,1.);
        vec3 axis=mat3(modelViewMatrix)*tangent3;
        vec2 n=normalize(vec2(-axis.y,axis.x)+vec2(1e-7));
        float w=filing.w*(.39+.61*filing.y);
        end.xy+=n*w*filing.x;
        gl_Position=projectionMatrix*end;
        uvTemp=vec4(filing.xyz, length(axis));
      }`,
    fragmentShader: `
      varying vec4 uvTemp;
      void main(){
        float x=abs(uvTemp.x),y=uvTemp.y,heat=uvTemp.z;
        float taper=smoothstep(.0,.44,y)*(1.-smoothstep(.824,1.,y));
        float spine=(1.-smoothstep(.07,.52,x))*taper;
        float hot=mix(.37,1.,y)*heat;
        vec3 tint=mix(vec3(1.,.181,.037),vec3(1.,.743,.252),hot);
        vec3 radiant=tint*(3.1*spine+.25*(1.-x)*taper)+vec3(2.3)*spine*smoothstep(.51,.91,hot);
        gl_FragColor=vec4(radiant*1.63,heat);
      }`,
  })
  const mesh = new Mesh(geo, mat)
  mesh.name = 'Copper rain · through the fourth-floor grating'
  mesh.frustumCulled = mesh.visible = false
  d.temp.add(mesh)
  d.ends(() => {
    geo.dispose()
    mat.dispose()
  })
  const tail = new Vector3(),
    tip = new Vector3(),
    dir = new Vector3()
  return (time: number) => {
    mesh.visible = false
    if (time < echoParry || time > echoParry + 0.94) return
    let j = 0
    for (const f of iron) {
      const t = time - f.start
      if (t < 0 || t >= f.life) continue
      const bounce = t > f.strike
      const shutter = (0.009 + 0.013 * f.seed) * (bounce ? 0.76 : 1)
      falling(f, t, tip)
      falling(f, max(bounce ? f.strike : 0, t - shutter), tail)
      dir.subVectors(tip, tail)
      if (dir.lengthSq() < 0.000002) continue
      const heat =
        f.hot *
        (0.61 + 0.39 * (1 - t / f.life)) *
        (1 - smooth(t / f.life, 0.69, 1)) *
        (bounce ? 0.71 : 1)
      for (let k = 0; k < 4; k++) {
        const point = k < 2 ? tail : tip
        p.setXYZ(j, point.x, point.y, point.z)
        v.setXYZ(j, dir.x, dir.y, dir.z)
        data.setXYZW(j, k % 2 ? 1 : -1, k < 2 ? 0 : 1, heat, f.width)
        j++
      }
    }
    if (!j) return
    geo.setDrawRange(0, j * 1.5)
    p.needsUpdate = v.needsUpdate = data.needsUpdate = true
    mesh.visible = true
  }
}
