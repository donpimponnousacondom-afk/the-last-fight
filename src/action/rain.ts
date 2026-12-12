import { DoubleSide, InstancedMesh, Object3D, PlaneGeometry, ShaderMaterial } from 'three'
import { seededRandom } from '../diorama/construction.js'
import { frac, span, peak, smooth, type Stage } from './stage'
import { release, stopZ } from './orbit'

// World-space droplets use an analytic silver rim and a reflected strip
// of scarf. Their axis becomes the tangent of their own flight on release.
export function mercury(d: Stage) {
  const r = seededRandom(3511993),
    total = 729
  const geo = new PlaneGeometry(2, 2)
  const material = new ShaderMaterial({
    name: 'Suspended rain',
    side: DoubleSide,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
    uniforms: { clock: { value: 0 }, seal: { value: 0 }, approach: { value: 0 }, insert: { value: 0 } },
    vertexShader: `
    varying vec2 uvDrop;
    varying float seed;
    varying float depth;
    void main(){
      mat4 m=modelViewMatrix*instanceMatrix;
      vec3 pos=m[3].xyz;
      depth=-pos.z;
      vec2 w=m[0].xy;
      vec2 n=length(w)>.00001?normalize(w):vec2(1.,0.);
      pos.xy+=w*position.x+vec2(-n.y,n.x)*position.y*length(m[1].xyz);
      uvDrop=position.xy;
      seed=fract(float(gl_InstanceID)*.75487766);
      gl_Position=projectionMatrix*vec4(pos,1.);
    }`,
    fragmentShader: `
    varying vec2 uvDrop;
    varying float seed;
    varying float depth;
    uniform float clock,seal,approach,insert;
    void main(){
      vec2 p=uvDrop;
      float r=length(p);
      if(r>1.||depth<.34)discard;
      vec3 N=vec3(p,sqrt(max(0.,1.-r*r)));
      vec3 c=vec3(.039,.099,.166);
      float rim=pow(1.-N.z,1.81);
      float gleam=pow(max(0.,dot(N,vec3(-.408,.48,.781))),24.);
      float stripe=abs(p.y+.32*sin(p.x*3.1+clock*.79+seed*3.)+.17);
      c+=vec3(.147,.411,.531)*pow(.51-.46*p.y,2.);
      c+=step(.791,seed)*vec3(1.34,.026,.057)*(1.-smoothstep(.059,.136,stripe))*(1.-r*r);
      c+=vec3(.8,1.27,1.42)*(rim*1.316+gleam*4.08+.43*seal);
      c+=vec3(.65,1.02,1.17)*smoothstep(.317,.831,p.x-p.y)*pow(r,2.4);
      float fade=smoothstep(.34,.96,depth)*(1.-smoothstep(17.,31.,depth));
      // Leave space for the three cyan streaks on the way in. Let the
      // suspended droplets come back to full exposure around the orbit.
      float nearLens=1.-smoothstep(3.1,10.7,depth);
      fade *= 1.-.44*approach*nearLens;
      c *= mix(vec3(1.),vec3(.79,.65,.59),approach);
      fade *= 1.-insert*(1.-smoothstep(.99,2.52,depth));
      gl_FragColor=vec4(c,(1.-smoothstep(.91,1.,r))*fade*(.442+.46*seed));
    }`,
  })
  const grid = new InstancedMesh(geo, material, total)
  grid.frustumCulled = false
  grid.name = 'Mercury rain'
  const node = new Object3D()
  d.temp.add(grid)
  d.ends(() => {
    grid.dispose()
    geo.dispose()
    material.dispose()
  })
  const drops = Array.from({ length: total }, (_, i) => {
    const a = r() * 6.283,
      b = 0.977 + 7.13 * r()
    if (i < 14) {
      // The first three pass within a hand of his cheek before deceleration.
      return {
        x: [-0.466, 0.36, -1.45][i] ?? (r() - 0.47) * 7.3,
        y: [1.346, 1.412, 1.213][i] ?? 1.32 + r() * 0.733,
        z: [0.215, -0.194, -0.251][i] ?? (r() - 0.5) * 1.17,
        a: r(),
        q: r(),
        radius: i < 3 ? 0.05 : 0.022 + 0.018 * r(),
      }
    }
    return {
      x: b * Math.cos(a),
      y: 6.23 * r(),
      z: b * Math.sin(a),
      a: r(),
      q: r(),
      radius: 0.005 + 0.033 * r() ** 3,
    }
  })
  return (t: number) => {
    const age = t - release
    const c = Math.max(0, 2.762 - t)
    const flow = ((c * c) / (0.67 + c)) * 0.93
    const before = 1 - smooth(t, 1.867, 2.851)
    const still = span(t, 2.715, release)
    const drift = flow - 0.077 * still
    const movement = Math.max(0, t - release - 0.41)
    const approach = smooth(t, -0.51, 0.71) - smooth(t, 2.561, 3.719)
    material.uniforms.approach.value = approach
    material.uniforms.insert.value = smooth(t, 7.983, 9.079) - smooth(t, release, release + 0.29)
    material.uniforms.clock.value = -drift + movement
    material.uniforms.seal.value = peak(t, release + 0.257, 0.432)
    grid.visible = t > -1.329 && t < 14.06
    if (!grid.visible) return
    drops.forEach(({ x, y, z, a, q, radius }, i) => {
      const distance = Math.hypot(x, y - 1.024, z)
      const sweep = Math.max(0, age - distance / 13)
      const push = sweep * (5.72 + q * 7.31) * (1 + 0.61 * smooth(sweep, 0.391, 1.292))
      const k = 1 + push / Math.max(0.38, distance)
      const s = i < 14
      const f = s ? 1 : 7 * frac((y + drift * (6.3 + q * 2.7) + 7) / 7)
      const h = s ? y + 0.542 * drift : f
      const xx = x - (s ? 9.35 * drift : 1.324 * drift)
      const flash = smooth(sweep, 0, 0.371)
      const drop = 4.83 * sweep * sweep
      const j = s ? xx * k : x * k + (xx - x)
      node.position.set(j, h + (y - 0.462) * (k - 1) - drop, stopZ + z * k)
      const size =
        radius *
        (1 - (s ? 0.35 : 0.178) * approach) *
        smooth(t, -1.329, -0.089) *
        (s ? smooth(t, 0.69, 1.44) : smooth(f, 0, 0.31) * smooth(f, 6.99, 6.63)) *
        (1 - smooth(sweep, 0.873, 2.412))
      // Keep the cheek highlights compact. Long horizontal rain trails
      // used to read as another volley ahead of the actual release.
      const stretch =
        1 + before * (s ? 2.1 + 0.44 * a : 3.74 - 1.11 * approach) + (1.321 + 6.45 * a) * flash
      node.scale.set(size * stretch, size * (1 - 0.453 * flash), size)
      const angle = s ? -0.101 : -1.323
      node.rotation.set(0, 0, angle * (1 - flash) + flash * Math.atan2(y - 0.493 - sweep, x))
      node.updateMatrix()
      grid.setMatrixAt(i, node.matrix)
    })
    grid.instanceMatrix.needsUpdate = true
  }
}
