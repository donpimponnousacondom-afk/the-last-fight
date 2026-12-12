import { BufferAttribute, Mesh, MeshBasicMaterial, type Group } from 'three'
import { type FrameBake } from './bus-frame'
import { Mount } from './bus-skin'
import { ease } from './miniature-kit'

export type Pane = {
  x: number
  y: number
  z: number
  halfWidth: number
  halfHeight: number
  hitX: number
  hitY: number
  radius: number
  birth: number
}

// Each rectangular pane still has its original six vertices at this point.
// Measure before tessellation so the cutter cannot drift off its own glass.
export function readPanes(body: Group, glass: MeshBasicMaterial) {
  const windows: Pane[] = []
  body.traverse((mesh) => {
    if (!(mesh instanceof Mesh) || mesh.material !== glass) return
    const p = mesh.geometry.attributes.position
    for (let i = 0; i < p.count; i += 6) {
      let x0 = Infinity,
        x1 = -Infinity,
        y0 = Infinity,
        y1 = -Infinity
      for (let j = i; j < i + 6; j++) {
        x0 = Math.min(x0, p.getX(j))
        x1 = Math.max(x1, p.getX(j))
        y0 = Math.min(y0, p.getY(j))
        y1 = Math.max(y1, p.getY(j))
      }
      const x = (x0 + x1) * 0.5,
        y = (y0 + y1) * 0.5,
        z = p.getZ(i)
      if (Math.abs(x) > 2.7) continue
      const halfWidth = (x1 - x0) * 0.5,
        halfHeight = (y1 - y0) * 0.5
      const towardsCentre = x > 0 ? -1 : 1
      const hitX = x + towardsCentre * (0.548 + 0.168 * Math.sin(x * 11.41 + z)) * halfWidth
      const hitY = y1 - 0.34 + 0.149 * Math.cos(x * 7.716 - z)
      windows.push({ x, y, z, halfWidth, halfHeight, hitX, hitY, birth: 2, radius: 0 })
    }
  })
  return windows
}

// A pane fails when its diagonals rack too far. Keep the first crossing on
// the baked timeline, even if the opening springs back on the next step.
function fail(p: Pane, bake: FrameBake) {
  const a = new Mount(p.x - p.halfWidth, p.y - p.halfHeight, p.z)
  const b = new Mount(p.x + p.halfWidth, p.y + p.halfHeight, p.z)
  const c = new Mount(p.x + p.halfWidth, p.y - p.halfHeight, p.z)
  const d = new Mount(p.x - p.halfWidth, p.y + p.halfHeight, p.z)
  const diag = 2 * Math.hypot(p.halfHeight, p.halfWidth)
  let worst = 0
  for (let i = 0; i < bake.frames.length; i++) {
    const f = bake.frames[i]
    const skew = Math.max(
      Math.abs(a.evaluate(f).distanceTo(b.evaluate(f)) / diag - 1),
      Math.abs(c.evaluate(f).distanceTo(d.evaluate(f)) / diag - 1),
    )
    if (skew > 0.052 && p.birth > 1) p.birth = i / (bake.frames.length - 1)
    worst = Math.max(worst, skew)
  }
  const radius = Math.min(p.halfWidth * 1.31, 0.514) * ease(worst, 0.087, 0.213)
  p.radius = radius > 0.072 ? radius : 0
}

const cutter = `
  // Hairline spokes grow before the clear centre gives way. The smaller
  // cellular fractures catch light like the edge of tempered glass.
  vec2 panePoint(vec2 v){
    vec3 n=fract(vec3(v.xyx)*vec3(.1231,.1733,.1099));
    n+=dot(n,n.yzx+17.73);
    return .14+.72*fract((n.xx+n.yz)*n.zy);
  }
  void openPane(inout vec4 colour){
    float age=damage-windowHit.w;
    if(age<=0.)return;
    vec2 p=windowHit.xy;
    float skew=sin(92.*windowHit.w);
    vec2 q=vec2(p.x+.273*skew*p.y,(.842+.125*skew)*p.y);
    float d=mix(length(q),max(abs(q.x),abs(q.y)),.63);
    float a=atan(q.y,q.x+.000001);
    float width=clamp(.65*fwidth(d),.0014,.029);
    float hole=windowHit.z*smoothstep(.011,.042,age);
    float edge=d-hole*(.99+.187*sin(5.*a+skew)+.089*sin(11.*a)+.071*sin(23.*a+.211)+.052*cos(39.*a));
    if(edge<0.)discard;
    float wet=(1.-smoothstep(.003,.011+width,edge))*smoothstep(.0,.08,hole);
    vec2 tile=mat2(.91,-.41,.41,.91)*p*18.6;
    vec2 base=floor(tile);
    float first=9.,second=9.;
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
      vec2 key=base+vec2(float(i),float(j));
      vec2 delta=key+panePoint(key)-tile;
      float dist=dot(delta,delta);
      second=min(second,max(first,dist));
      first=min(first,dist);
    }
    float bond=1.-smoothstep(.019,.087+width*6.,second-first);
    float stress=(1.-smoothstep(.036,.244,edge))*(1.-smoothstep(.017,.041,width));
    float spin=a*1.273+skew+.114*sin(a*5.+d*4.2)+.022*sin(d*43.+a);
    float hair=abs(fract(spin+.5)-.5)*(.074+d*.55);
    float spoke=1.-smoothstep(.0012,.0038+width,hair);
    float front=1.-smoothstep(.0,.11,d-16.*age);
    float light=front*(.68*wet+.339*bond*stress+.441*spoke*(1.-smoothstep(.203,.755,d)));
    colour.rgb=mix(colour.rgb,vec3(.347,.583,.724),stress*front*.221);
    colour.rgb+=vec3(.642,.879,1.)*light;
    colour.a=mix(colour.a,1.,min(1.,light+.29*stress*front));
  }
`

export function crackedGlass(
  body: Group,
  glass: MeshBasicMaterial,
  glow: MeshBasicMaterial,
  panes: Pane[],
  bake: FrameBake,
) {
  for (const p of panes) fail(p, bake)
  const progress = { value: 0 }
  const cabin = { value: 1 }
  for (const mat of [glass, glow]) {
    mat.customProgramCacheKey = () => 'M6 scored glass ' + mat.name
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.damage = progress
      shader.uniforms.cabinLight = cabin
      const vary = 'varying vec4 windowHit; varying float cabin;'
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute vec4 fracture;attribute float cabinStrip;' + vary,
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nwindowHit=fracture;cabin=cabinStrip;',
        )
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float damage,cabinLight;' + vary + cutter,
        )
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\nopenPane(diffuseColor);diffuseColor.rgb*=mix(1.,cabinLight,cabin);',
        )
    }
  }
  body.traverse((mesh) => {
    if (!(mesh instanceof Mesh) || (mesh.material !== glass && mesh.material !== glow)) return
    const p = mesh.geometry.attributes.position
    const fracture = new BufferAttribute(new Float32Array(p.count * 4), 4)
    const lamps = new BufferAttribute(new Float32Array(p.count), 1)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      fracture.setXYZW(i, 0, 0, 0, 2)
      if (mesh.material === glass) {
        const hit = panes.find(
          (v) =>
            Math.abs(v.z - z) < 0.001 &&
            Math.abs(v.x - x) <= v.halfWidth + 0.001 &&
            Math.abs(v.y - y) <= v.halfHeight + 0.001,
        )
        if (hit) fracture.setXYZW(i, x - hit.hitX, y - hit.hitY, hit.radius, hit.birth)
      } else if (x > 5.211 && x < 5.241 && z > 0.02 && y > 1.29 && y < 2.5) {
        fracture.setXYZW(i, z - 0.994, y - 1.528, 0, 0.167)
      } else if (Math.abs(z) < 1.132 && y > 2.42 && y < 2.839 && Math.abs(x) < 4.998) lamps.setX(i, 1)
    }
    mesh.geometry.setAttribute('fracture', fracture)
    mesh.geometry.setAttribute('cabinStrip', lamps)
  })
  return (amount: number) => {
    progress.value = amount
    const surge = ease(amount, 0.031, 0.048) * (1 - ease(amount, 0.21, 0.367))
    const flicker =
      0.07 + 0.93 * (Math.cos(134 * amount + 0.74 * Math.sin(63 * amount)) * 0.5 + 0.5) ** 3
    cabin.value = (1 - surge) * (1 - 0.765 * ease(amount, 0.134, 0.33)) + surge * flicker
  }
}
