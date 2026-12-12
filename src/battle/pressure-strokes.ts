import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Mesh,
  NormalBlending,
  PlaneGeometry,
  ShaderMaterial,
  Sphere,
  Vector3,
  type Color,
} from 'three'

/** One indexed pass for any number of tapered bands, with edge softness
 * independent of width. Coordinates are in the emitter's local space.
 * Colors and intensity stay linear until the diorama's HDR composite. */
export function strokeBatch(name: string, capacity: number, additive: boolean) {
  const vertexCount = 2 * capacity
  const geometry = new BufferGeometry()
  const positions = new BufferAttribute(new Float32Array(vertexCount * 3), 3).setUsage(DynamicDrawUsage)
  const colors = new BufferAttribute(new Float32Array(vertexCount * 4), 4).setUsage(DynamicDrawUsage)
  const edges = new BufferAttribute(new Float32Array(vertexCount * 2), 2).setUsage(DynamicDrawUsage)
  const faces = new BufferAttribute(new Uint16Array(capacity * 6), 1).setUsage(DynamicDrawUsage)
  geometry.setAttribute('position', positions)
  geometry.setAttribute('pigment', colors)
  geometry.setAttribute('edge', edges)
  geometry.setIndex(faces)
  geometry.boundingSphere = new Sphere(new Vector3(0, 1.2, 0), 12.8)
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
    blending: additive ? AdditiveBlending : NormalBlending,
    vertexShader: `
    attribute vec4 pigment;
    attribute vec2 edge;
    varying vec4 paint;
    varying vec2 brush;
    void main(){
      brush=edge;
      paint=pigment;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `
    varying vec4 paint;
    varying vec2 brush;
    void main(){
      float coverage=1.-smoothstep(brush.y,1.,abs(brush.x));
      gl_FragColor=vec4(paint.rgb,paint.a*coverage);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })
  const mesh = new Mesh(geometry, material)
  mesh.name = name
  mesh.renderOrder = additive ? 44 : 43
  let n = 0,
    indices = 0,
    previousVertices = 0,
    previousIndices = 0,
    first = true
  function begin() {
    n = indices = 0
    first = true
  }
  function lift() {
    first = true
  }
  function point(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    color: Color,
    intensity: number,
    alpha: number,
    hardness = 0.62,
  ) {
    if (n >= vertexCount) throw Error('Pressure stroke batch overflow')
    positions.setXYZ(n, x - dx, y - dy, z)
    positions.setXYZ(n + 1, x + dx, y + dy, z)
    const r = color.r * intensity,
      g = color.g * intensity,
      b = color.b * intensity
    colors.setXYZW(n, r, g, b, alpha)
    colors.setXYZW(n + 1, r, g, b, alpha)
    edges.setXY(n, -1, hardness)
    edges.setXY(n + 1, 1, hardness)
    if (!first) {
      faces.array[indices++] = n - 2
      faces.array[indices++] = n - 1
      faces.array[indices++] = n
      faces.array[indices++] = n - 1
      faces.array[indices++] = n + 1
      faces.array[indices++] = n
    }
    first = false
    n += 2
  }
  function fleck(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    r: number,
    color: Color,
    light: number,
    alpha: number,
  ) {
    const inv = r / Math.max(0.0001, Math.hypot(dx, dy))
    lift()
    point(x - dx, y - dy, z, 0, 0, color, light * 0.4, alpha * 0.3)
    point(x - 0.22 * dx, y - 0.22 * dy, z, dy * inv, -dx * inv, color, light, alpha)
    point(x + dx * 0.27, y + dy * 0.27, z, 0, 0, color, light, alpha)
  }
  function end() {
    // Keep CPU bounds and frame hashes independent of the last seek,
    // while uploading only the vertices used by this drawing.
    if (n < previousVertices) {
      for (const attr of [positions, colors, edges]) {
        attr.array.fill(0, n * attr.itemSize, previousVertices * attr.itemSize)
      }
    }
    if (indices < previousIndices) faces.array.fill(0, indices, previousIndices)
    previousVertices = n
    previousIndices = indices
    mesh.visible = indices > 0
    geometry.boundingBox = null
    geometry.setDrawRange(0, indices)
    if (!mesh.visible) return
    for (const a of [positions, colors, edges, faces]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, a === faces ? indices : n * a.itemSize)
      a.needsUpdate = true
    }
  }
  return { mesh, begin, lift, point, fleck, end }
}

// Light that races over the wet pavement. The band is narrower at the far
// side. Two faint echoes and a short reflected streak trail the pressure.
export function makeGround(tint: Color, speed: number) {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
    blending: AdditiveBlending,
    uniforms: {
      clock: { value: 0 },
      gain: { value: 0 },
      front: { value: 0 },
      radius: { value: 0 },
      dye: { value: tint },
    },
    vertexShader: `
     uniform float radius;
     varying vec2 p;
     void main(){
       p=position.xy*radius;
       gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
     }`,
    fragmentShader: `
     uniform float clock,gain,front;
     uniform vec3 dye;
     varying vec2 p;
     float bell(float v){return exp(-v*v);}
     float edge(float x,float width,float pixel){return 1.-smoothstep(width,width+pixel,abs(x));}
     void main(){
       float d=length(p);
       float a=atan(p.y,p.x+.00001);
       float pixel=clamp(fwidth(d),.003,.17);
       float seed=sin(17.*a+1.3*sin(7.*a)+clock*3.);
       float drift=sin(47.*a+2.*seed+clock*5.);
       float x=d-front+.014*seed+.009*drift;
       float broken=smoothstep(-.8,.4,sin(5.*a-.8*clock)+.36*sin(21.*a));
       float after=x+.14+.21*clock+.038*seed;
       float rim=edge(x,.013+.012*broken,pixel)*(.68+.32*broken);
       float wake=edge(after,.012,pixel)*broken;
       float back=edge(x+.51+.41*clock+.032*drift,.012,pixel)*max(0.,-seed);
       float speedlines=bell((x+.1)/.32)*smoothstep(.62,.95,drift);
       float glow=bell(x/.24)+.32*bell((x+.46)/.6);
       float pool=bell(d/(.8+.49*front))*exp(-clock*6.);
       float path=bell(p.x/.144)*bell(p.y/(.62+front))*(.5+.5*seed);
       vec3 hot=mix(dye,vec3(1.,.98,.86),.18);
       vec3 energy=hot*(2.5*rim+.72*wake+.46*back)+
         dye*(.44*glow+.23*speedlines+1.8*pool+.72*path*exp(-clock*9.));
       float cutoff=1.-smoothstep(.33,1.39,d-front);
       gl_FragColor=vec4(energy,gain*cutoff*(1.-smoothstep(.54,.89,clock)));
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
     }`,
  })
  const mesh = new Mesh(new PlaneGeometry(2, 2), material)
  mesh.name = 'Pavement · compression and two echoes'
  mesh.rotation.x = -Math.PI * 0.5
  mesh.position.y = 0.019
  mesh.renderOrder = 40
  function sample(age: number, gain: number) {
    mesh.visible = age < 0.89
    if (!mesh.visible) return
    const front = speed * age,
      radius = front + 1.41
    mesh.scale.set(radius, 0.415 * radius, 1)
    const u = material.uniforms
    u.clock.value = age
    u.front.value = front
    u.radius.value = radius
    u.gain.value = gain
  }
  return { mesh, sample }
}

// The flare stretches sideways behind two frames of dark ink. Its
// falloff reaches zero before the top and side edges of the local plane.
export function makeFlash(tint: Color) {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
    blending: AdditiveBlending,
    uniforms: { clock: { value: 0 }, gain: { value: 0 }, dye: { value: tint } },
    vertexShader: `
     varying vec2 p;
     void main(){
       p=uv*2.-1.;
       p.y=(p.y+1.)*.5;
       gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
     }`,
    fragmentShader: `
     varying vec2 p;
     uniform vec3 dye;
     uniform float gain,clock;
     float bell(float v){return exp(-v*v);}
     void main(){
       vec2 q=vec2(p.x,p.y-.094);
       float k=1.-smoothstep(.018,.158,clock);
       float a=atan(q.y,q.x+.00001);
       float radius=length(q*vec2(1.43,.93));
       float swirl=sin(6.*a+clock*6.)+.73*cos(13.*a+clock*17.);
       float flare=bell(radius/(.192+.053*swirl))+.47*bell(radius/.49);
       float core=bell(q.y*32.)*bell(q.x*2.7)+bell(q.x*36.)*bell(q.y*3.1);
       float star=bell((q.x-.26*q.y)*71.)*bell(q.y*2.63);
       vec3 color=vec3(1.,.93,.77)*(7.8*core+3.*star+6.4*bell(radius*8.))+2.7*flare*dye;
       float cutoff=1.-smoothstep(.61,.99,max(abs(p.x),p.y));
       gl_FragColor=vec4(color,gain*k*k*cutoff);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
     }`,
  })
  const mesh = new Mesh(new PlaneGeometry(2, 1), material)
  mesh.name = 'White gold · contact flare'
  mesh.renderOrder = 42
  function sample(age: number, gain: number) {
    mesh.visible = age < 0.159
    if (!mesh.visible) return
    const height = (0.95 + age * 3.7) * (0.6 + 0.4 * gain)
    mesh.position.set(0, 0.5 * height + 0.016, 0.092)
    mesh.scale.set((1.41 + 4.4 * age) * (0.66 + 0.34 * gain), height, 1)
    material.uniforms.clock.value = age
    material.uniforms.gain.value = gain
  }
  return { mesh, sample }
}
