import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three'

// One batch of ruled strips. Joined strips are heat left in the slipstream.
// Detached strips are small slivers whose long axis follows their velocity.
// The sides are extruded perpendicular to the *projected* curve, so the
// ribbon remains legible even when a tip swings directly towards the lens.
export function glints(capacity: number) {
  const shape = new BufferGeometry()
  const corners = 2 * capacity
  const attribute = (name: string, itemSize: number) => {
    const a = new BufferAttribute(new Float32Array(corners * itemSize), itemSize).setUsage(
      DynamicDrawUsage,
    )
    shape.setAttribute(name, a)
    return a
  }
  const position = attribute('position', 3),
    flow = attribute('flow', 3)
  const edge = attribute('edge', 4),
    fuel = attribute('fuel', 2)
  const indices = new Uint16Array(6 * capacity)
  shape.setIndex(new BufferAttribute(indices, 1).setUsage(DynamicDrawUsage))
  const dye = new ShaderMaterial({
    name: 'Crimson · burning silk',
    transparent: true,
    blending: AdditiveBlending,
    side: DoubleSide,
    forceSinglePass: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: { face: { value: new Vector3() }, scale: { value: 1 } },
    vertexShader: `
      attribute vec3 flow;
      attribute vec4 edge;
      attribute vec2 fuel;
      uniform vec3 face;
      uniform float scale;
      varying vec4 design;
      varying vec2 emission;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        vec3 v=mat3(modelViewMatrix)*flow;
        vec2 axis=v.xy+v.z*p.xy/max(.001,-p.z);
        vec2 tangent=length(axis)>.00001?normalize(axis):vec2(1.,0.);
        vec3 h=(modelViewMatrix*vec4(face,1.)).xyz;
        vec2 gap=p.xy-h.xy*(p.z/h.z);
        float mask=smoothstep(.316,.568,length(gap)/scale);
        p.xy+=vec2(-tangent.y,tangent.x)*edge.x;
        gl_Position=projectionMatrix*p;
        design=vec4(sign(edge.x),edge.yzw);
        emission=vec2(fuel.x,fuel.y*mask);
      }`,
    fragmentShader: `
      varying vec4 design;
      varying vec2 emission;
      void main(){
        float x=design.y,y=design.x,seed=design.w;
        float heat=emission.x;
        float intensity=emission.y;
        float falloff,core;
        if(design.z<.5){
          float bend=.083*sin(16.1*x+seed);
          float d=abs(y-bend);
          float filament=exp2(-132.*d*d);
          float mist=exp2(-7.3*d*d);
          float off=abs(y+.37-.107*sin(10.2*x+seed));
          float fleck=exp2(-288.*off*off)*smoothstep(.21,.57,sin(24.*x+seed));
          falloff=.29*mist+.66*filament+.24*fleck;
          core=filament*heat*heat;
        }else{
          // Needle point, broader copper heel and a fine luminous corona.
          float bow=sin(seed)*.127*(1.-x)*x;
          float d=abs(y-bow);
          float nib=pow(max(0.,sin(3.14159*x)),.563)*(.114+.218*x);
          float aa=clamp(.65*fwidth(y),.025,.49);
          core=1.-smoothstep(max(0.,nib-aa),nib+aa,d);
          core*=smoothstep(.0,.241,x)*(1.-smoothstep(.861,1.,x));
          float halo=exp2(-6.9*d*d-15.7*(x-.663)*(x-.663));
          falloff=core+.25*halo;
          heat*=.52+.48*x;
        }
        vec3 red=vec3(2.61,.011,.035), orange=vec3(4.62,.427,.025), gold=vec3(5.35,2.52,.366);
        vec3 light=mix(red,orange,smoothstep(.051,.541,heat));
        light=mix(light,gold,smoothstep(.483,.937,heat));
        light+=core*smoothstep(.67,1.,heat)*vec3(1.7,1.58,1.03);
        #ifdef FINE_GRAIN
          // Put just the sharp wafer on the same ink plate as the cloth.
          // Its softer halo is already in the graded, depth-tested scene.
          vec3 point=mix(vec3(1.,.026,.117),vec3(1.,.691,.173),heat*heat);
          point+=vec3(.243,.321,.449)*smoothstep(.85,1.,heat);
          float detail=design.z<.5?.24*core+.14*falloff:.622*core;
          gl_FragColor=vec4(point,clamp(detail*intensity,0.,1.));
        #else
          gl_FragColor=vec4(light,clamp(falloff*intensity*(design.z<.5?.967:.739),0.,1.));
        #endif
      }`,
  })
  const trace = dye.clone()
  trace.name = 'Crimson · ember cores'
  trace.defines = { FINE_GRAIN: 1 }
  trace.depthTest = false
  trace.uniforms = dye.uniforms
  const lines = new Mesh(shape, trace)
  lines.name = 'Six tails · hot threads'
  lines.frustumCulled = lines.visible = false
  lines.renderOrder = 17
  const mesh = new Mesh(shape, dye)
  mesh.name = 'Six tails · flying embers'
  mesh.frustumCulled = false
  mesh.visible = false
  let row = 0,
    count = 0
  function clear() {
    // Discard the unused tail of the last exposure on a backward seek.
    for (const a of [position, flow, edge, fuel]) a.array.fill(0, 0, row * a.itemSize)
    indices.fill(0, 0, count)
    row = count = 0
    shape.setDrawRange(0, 0)
    lines.visible = mesh.visible = false
  }
  function begin(face: Vector3, scale: number) {
    clear()
    dye.uniforms.face.value.copy(face)
    dye.uniforms.scale.value = scale
  }
  function pair(
    p: Vector3,
    v: Vector3,
    width: number,
    u: number,
    spark: boolean,
    seed: number,
    heat: number,
    energy: number,
  ) {
    for (const side of [-1, 1]) {
      position.setXYZ(row, p.x, p.y, p.z)
      flow.setXYZ(row, v.x, v.y, v.z)
      edge.setXYZW(row++, side * width, u, spark ? 1 : 0, seed)
      fuel.setXY(row - 1, heat, energy)
    }
    if (u <= 0) return
    const a = row - 4
    indices[count++] = a
    indices[count++] = a + 1
    indices[count++] = a + 2
    indices[count++] = a + 1
    indices[count++] = a + 2
    indices[count++] = a + 3
  }
  function finish() {
    lines.visible = mesh.visible = count > 0
    shape.setDrawRange(0, count)
    for (const attribute of [position, flow, edge, fuel, shape.index!]) attribute.needsUpdate = true
  }
  function dispose() {
    mesh.removeFromParent()
    lines.removeFromParent()
    trace.dispose()
    shape.dispose()
    dye.dispose()
  }
  return { mesh, lines, begin, pair, finish, clear, dispose }
}
