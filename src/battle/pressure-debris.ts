import {
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  MathUtils,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  ShaderMaterial,
} from 'three'

const tau = 2 * Math.PI

// A small broken tile with a sloping bevel. The bottom is at the local
// origin, so the final resting matrix can sit exactly on the pavement.
function chip() {
  const hull = [
    [-0.86, -0.42],
    [-0.21, -0.93],
    [0.91, -0.44],
    [0.64, 0.8],
    [-0.49, 0.72],
  ]
  const data: number[] = []
  const at = (i: number, top: boolean) => {
    const [x, z] = hull[i % hull.length]
    return top ? [0.77 * x, 0.87 + 0.13 * Math.cos(i % hull.length), 0.87 * z] : [x, 0, z]
  }
  for (let i = 0; i < hull.length; i++) {
    const a = at(i, false),
      b = at(i + 1, false),
      c = at(i + 1, true),
      d = at(i, true)
    data.push(...a, ...d, ...b, ...b, ...d, ...c)
    data.push(0, 0.944, 0, ...c, ...d, 0, 0, 0, ...a, ...b)
  }
  const shape = new BufferGeometry()
  shape.setAttribute('position', new Float32BufferAttribute(data, 3))
  shape.computeVertexNormals()
  const corners = hull.flatMap((_, i) => [...at(i, false), ...at(i, true)])
  return { shape, corners }
}

export function makeChips(tint: Color, random: () => number, speed: number) {
  const count = 26
  const pivot = new Object3D()
  const palette = [0x615e59, 0x93969d, 0x44424c, 0x7d695b, 0xb3a99b]
  const samples = Array.from({ length: count }, (_, i) => {
    const side = i % 2 ? 1 : -1
    const x = side * (0.18 + 4.12 * random() ** 2)
    const z = (random() - 0.5) * 1.23
    const birth = Math.hypot(x, z / 0.415) / speed
    const r = 0.034 + 0.094 * random() ** 2
    const life = Math.min((1.53 - birth) / 1.44, 0.285 + 0.67 * random())
    const color = new Color(palette[i % palette.length])
    return {
      x,
      z,
      birth,
      life,
      r,
      color,
      vx: side * (0.65 + 2.41 * random()),
      vz: 1.55 * (random() - 0.5),
      turn: tau * random(),
      spin: side * (2.5 + random() * 11),
      aspect: 0.48 + 0.69 * random(),
      height: 0.27 + 0.36 * random(),
      flash: 0.4 + 0.56 * random(),
      pitch: side * (1 + Math.floor(random() * 2)),
    }
  }).sort((a, b) => a.birth - b.birth)
  const { shape, corners } = chip()
  const material = new MeshStandardMaterial({ roughness: 0.48, metalness: 0.18 })
  const chips = new InstancedMesh(shape, material, count)
  const shadows = new InstancedMesh(
    new PlaneGeometry(1, 1),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
      // Single-sided ground contact. The road mirror looks up at this
      // plane from below and must never see a second copy of the shadow.
      vertexShader: `
    varying vec2 uv0;
    varying float shade;
    void main(){
      uv0=uv;
      shade=instanceColor.r;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
    }`,
      fragmentShader: `
    varying vec2 uv0;
    varying float shade;
    void main(){
      float r=length(uv0*2.-1.);
      gl_FragColor=vec4(.001,.001,.005,(1.-smoothstep(.06,1.,r))*shade);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
    count,
  )
  shadows.name = 'Contact · paving shadows'
  shadows.renderOrder = 38
  chips.name = 'Set dressing · loose pavers'
  chips.renderOrder = 2
  const paint = new Color()
  for (const mesh of [chips, shadows]) {
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.setColorAt(0, paint)
    mesh.instanceColor!.setUsage(DynamicDrawUsage)
  }

  function sample(age: number, gain: number) {
    const energy = Math.sqrt(gain)
    let written = 0
    for (const s of samples) {
      const dt = age - s.birth
      if (dt <= 0) break
      // Three parabolic flights, each retaining less vertical speed.
      // Horizontal slip also decays at contact. Neither path depends on dt
      // accumulated from prior frames, including a reverse camera pass.
      const flight = s.life * (0.42 + 0.58 * energy)
      const first = Math.min(dt, flight)
      const second = Math.max(0, Math.min(dt - flight, flight * 0.32))
      const third = Math.max(0, Math.min(dt - 1.32 * flight, flight * 0.12))
      const distance = (first + 0.49 * second + 0.21 * third) * energy
      const x = s.x + s.vx * distance,
        z = s.z + s.vz * distance
      const airborne = dt < flight * 1.44
      const arc = dt < flight ? first : dt < 1.32 * flight ? second : third
      const duration = dt < flight ? flight : dt < 1.32 * flight ? 0.32 * flight : 0.12 * flight
      const height = airborne ? 4.905 * arc * (duration - arc) : 0
      const roll = airborne ? Math.sin((arc / duration) * Math.PI) : 0
      const r = s.r * energy * MathUtils.smoothstep(dt, 0, 0.026)
      const tilt = dt < flight ? 1 : dt < 1.32 * flight ? 0.38 : 0.13
      pivot.rotation.set(
        roll * s.pitch * 1.63 * tilt,
        s.turn + distance * s.spin,
        roll * tilt * s.pitch * 0.81,
        'YXZ',
      )
      pivot.scale.set(r, r * s.height, r * s.aspect)
      pivot.position.set(x, height, z)
      pivot.updateMatrix()
      // The lowest corner follows the flight path through each rotation.
      const m = pivot.matrix.elements
      let bottom = 0
      for (let j = 0; j < corners.length; j += 3) {
        bottom = Math.min(bottom, m[1] * corners[j] + m[5] * corners[j + 1] + m[9] * corners[j + 2])
      }
      m[13] -= bottom
      chips.setMatrixAt(written, pivot.matrix)
      const shine =
        gain *
        (1 - MathUtils.smoothstep(dt, 0.019, 0.267)) *
        (0.21 + Math.pow(Math.cos(distance * s.spin + s.turn), 8))
      chips.setColorAt(
        written,
        paint
          .copy(tint)
          .multiplyScalar(shine * (1 + 3.4 * s.flash))
          .add(s.color),
      )
      const haze = r * (3.74 + 1.6 * height)
      pivot.position.set(x + height * 0.065, 0.012, z + 0.13 * height)
      pivot.scale.set(haze, haze * s.aspect, 1)
      pivot.rotation.set(-Math.PI * 0.5, 0, s.turn + distance * s.spin)
      pivot.updateMatrix()
      shadows.setMatrixAt(written, pivot.matrix)
      shadows.setColorAt(written, paint.setScalar((0.76 * gain) / (1 + 5 * height)))
      written++
    }
    for (const mesh of [chips, shadows]) {
      mesh.visible = written > 0
      mesh.count = written
      mesh.instanceMatrix.array.fill(0, written * 16)
      mesh.instanceColor!.array.fill(0, written * 3)
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
      mesh.boundingSphere = null
      mesh.boundingBox = null
    }
  }
  return { chips, shadows, sample }
}

// Soft billows lifted after the leading edge, tinted from below. The keyed
// interior hash follows each puff rather than moving with the camera.
export function makeDust(tint: Color, random: () => number, speed: number) {
  const count = 46
  const points = Array.from({ length: count }, (_, i) => {
    const side = i % 2 ? 1 : -1,
      x = side * (0.04 + random() * 5.28),
      z = (random() - 0.5) * 1.24
    const start = Math.hypot(x, z / 0.415) / speed
    return {
      x,
      z,
      start,
      life: 0.27 + 0.27 * random(),
      drift: side * (0.54 + random() * 1.34),
      rise: 0.35 + random() * 0.72,
      puff: 0.17 + random() * 0.26,
      roll: side * (0.23 + random() * 0.38),
      seed: random() * 53,
    }
  })
  const plane = new PlaneGeometry(2, 2)
  const detail = new InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage)
  plane.setAttribute('details', detail)
  const material = new ShaderMaterial({
    transparent: true,
    side: DoubleSide,
    forceSinglePass: true,
    depthWrite: false,
    uniforms: { dye: { value: tint } },
    vertexShader: `
    attribute vec3 details;
    varying vec3 puff;
    varying vec2 pos;
    void main(){
      puff=details;pos=position.xy;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
    }`,
    fragmentShader: `
    uniform vec3 dye;
    varying vec3 puff;
    varying vec2 pos;
    float hash(vec2 p){
      vec3 u=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
      u+=dot(u,u.yzx+19.19);
      return fract((u.x+u.y)*u.z);
    }
    float noise(vec2 p){
      vec2 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                 mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
    }
    void main(){
      vec2 v=pos*2.35+vec2(puff.y,-puff.x*.85);
      float n=.61*noise(v)+.27*noise(v*2.39)+.12*noise(v*6.14);
      float d=length(pos)+.49*(.5-n);
      float a=1.-smoothstep(.06,.872,d);
      float top=smoothstep(.55,.792,d)*(1.-smoothstep(.79,.9,d));
      vec3 ash=vec3(.145,.147,.165)+.053*n;
      vec3 p=mix(dye,vec3(1.,.844,.605),.39);
      vec3 c=mix(ash,p,(1.-puff.x)*.71)+p*top*(1.-puff.x);
      gl_FragColor=vec4(c,puff.z*a*(.55+.45*n));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })
  const mesh = new InstancedMesh(plane, material, count)
  mesh.name = 'Wake · dust eddies'
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.renderOrder = 41
  const pivot = new Object3D()
  function sample(age: number, gain: number) {
    let written = 0
    for (const s of points) {
      const u = (age - s.start) / s.life
      if (u <= 0 || u >= 1 || age >= 0.9) continue
      const fade =
        gain *
        MathUtils.smoothstep(u, 0, 0.16) *
        (1 - MathUtils.smoothstep(u, 0.27, 1)) *
        (1 - MathUtils.smoothstep(age, 0.68, 0.9))
      const size = s.puff * (0.36 + 1.18 * Math.sqrt(u)) * (0.78 + 0.22 * gain)
      pivot.position.set(s.x + s.drift * (1 - (1 - u) ** 2) * s.life, 0.029 + s.rise * s.life * u, s.z)
      pivot.rotation.set(0, 0, s.roll * (1 - u * 2.4))
      pivot.scale.set(1.47 * size, size * (0.58 + 0.45 * u), 1)
      pivot.updateMatrix()
      mesh.setMatrixAt(written, pivot.matrix)
      detail.setXYZ(written, u, s.seed, 0.51 * fade)
      written++
    }
    mesh.count = written
    mesh.visible = written > 0
    mesh.instanceMatrix.array.fill(0, written * 16)
    detail.array.fill(0, written * 3)
    mesh.instanceMatrix.needsUpdate = true
    detail.needsUpdate = true
    mesh.boundingBox = mesh.boundingSphere = null
  }
  return { mesh, sample }
}
