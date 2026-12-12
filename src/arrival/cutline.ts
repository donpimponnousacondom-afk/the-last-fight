import {
  AdditiveBlending,
  AlwaysDepth,
  BufferGeometry,
  DepthTexture,
  HalfFloatType,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  UnsignedIntType,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three'

export type Iris = { focus: number; aperture: number; limit: number }
const vertex = 'void main(){gl_Position=vec4(position.xy,0.,1.);}'
const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
const target = (withDepth = false) => {
  const t = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    depthBuffer: withDepth,
  })
  if (withDepth) {
    t.depthTexture = new DepthTexture(1, 1, UnsignedIntType)
    t.depthTexture.minFilter = t.depthTexture.magFilter = NearestFilter
  }
  return t
}

const readDepth = `
  uniform vec2 inverse;
  uniform sampler2D ink, inkDepth, wall;
  uniform bool hasWall;
  float metres(float depth){
    return 1./mix(inverse.x,inverse.y,depth);
  }
  float sceneAt(ivec2 p){
    return hasWall?texelFetch(wall,p,0).r+.00000036:1.;
  }
`

// Dilate the union of the ink in two passes. Each covered texel has a
// circle of its own projected radius. Horizontal rows keep r² - dx².
// The vertical pass subtracts dy² and takes the upper envelope. A figure
// leaving the camera can never change the strokes on another actor.
const horizontal =
  readDepth +
  `
  uniform float weight,reach;
  void main(){
    ivec2 p=ivec2(gl_FragCoord.xy);
    vec3 best=vec3(-65504.,0.,0.);
    int w=textureSize(ink,0).x;
    for(int j=-17;j<=17;++j){
      ivec2 q=p+ivec2(int(round(float(j)*reach)),0);
      if(q.x<0||q.x>=w)continue;
      float alpha=texelFetch(ink,q,0).a;
      if(alpha<.001)continue;
      float d=texelFetch(inkDepth,q,0).r;
      if(d>sceneAt(q))continue;
      float z=metres(d);
      float r=clamp(weight/z,.92,15.12*reach)+alpha-.5;
      float x=float(q.x-p.x);
      float e=r*r-x*x;
      if(e>best.x)best=vec3(e,r,z);
    }
    gl_FragColor=vec4(best,1.);
  }`

const vertical =
  readDepth +
  `
  uniform sampler2D row;
  uniform float reach,chill;
  uniform bool keyline;
  uniform vec3 paper;
  void main(){
    ivec2 p=ivec2(gl_FragCoord.xy);
    float z=sceneAt(p);
    vec4 c=texelFetch(ink,p,0);
    float own=texelFetch(inkDepth,p,0).r;
    if(c.a>.001 && own>z)discard;
    if(chill>.001){
      float l=dot(c.rgb,vec3(.295,.575,.13));
      c.rgb=mix(c.rgb,(vec3(.042,.077,.124)*c.a+l*vec3(.369,.583,.692)),chill);
    }
    gl_FragDepth=own;
    if(c.a>.999){gl_FragColor=c;return;}
    float alpha=c.a;
    float outer=c.a;
    float surface=metres(min(1.,z));
    int h=textureSize(ink,0).y;
    for(int j=-17;j<=17;++j){
      ivec2 q=p+ivec2(0,int(round(float(j)*reach)));
      if(q.y<0||q.y>=h) continue;
      vec3 s=texelFetch(row,q,0).rgb;
      float y=float(q.y-p.y);
      // Yellow crosses an ivory bus and the lit taxi roofs. Carry a narrow
      // navy keyline on the outside of its white trim, in the same union.
      // Dilate from the nearest ink depth so bars can still occlude it.
      if(s.z>surface+.003)continue;
      float d=s.x-y*y;
      if(keyline){
        float pen=min(1.86*reach,.34*s.y+.59*reach);
        float coverage=.5+(d+pen*(2.*s.y+pen))/max(.001,2.*(s.y+pen));
        if(coverage>outer){
          outer=min(1.,coverage);
          if(c.a<.001&&alpha<.001)gl_FragDepth=(1./max(.001,s.z)-inverse.x)/(inverse.y-inverse.x);
        }
      }
      if(d < -s.y)continue;
      float a=clamp(.5+d/max(.001,2.*s.y),0.,1.);
      if(a>alpha){
        alpha=a;
        if(c.a<.001)gl_FragDepth=(1./max(.001,s.z)-inverse.x)/(inverse.y-inverse.x);
      }
    }
    float back=.86*max(0.,outer-alpha);
    if(alpha+back<.001)discard;
    gl_FragColor=vec4(c.rgb+paper*(alpha-c.a)+vec3(.044,.075,.126)*back,alpha+back);
  }`

// True scatter, including empty pixels around the silhouette. Spreading
// premultiplied pigments keeps backlit holes in a cape transparent. A disk
// has a 1.33:1 vertical oval aperture and a soft, slightly lifted rim.
const defocusVertex = `
  uniform vec2 dimensions,inverse;
  uniform sampler2D paint,depth;
  uniform float focus,aperture,cap;
  varying vec4 emission;
  varying vec2 kernel;
  void main(){
    int w=int(dimensions.x);
    ivec2 p=ivec2(gl_VertexID%w,gl_VertexID/w);
    emission=texelFetch(paint,p,0);
    if(emission.a<.001){
      gl_PointSize=1.;
      gl_Position=vec4(-4.,-4.,0.,1.);
      return;
    }
    float d=texelFetch(depth,p,0).x;
    float r=clamp(aperture*abs(1.-focus*mix(inverse.x,inverse.y,d)),0.,cap);
    float diameter=1.+2.*ceil(r+.5);
    kernel=vec2(r,diameter);
    gl_PointSize=diameter;
    gl_Position=vec4((vec2(p)+.5)*2./dimensions-1.,0.,1.);
  }`
const defocusFragment = `
  varying vec4 emission;
  varying vec2 kernel;
  void main(){
    float r=kernel.x;
    vec2 p=(gl_PointCoord-.5)*kernel.y;
    float d=length(p*vec2(1.33,1.));
    float l=1.-smoothstep(r-.73,r+.73,d);
    l*=1.+.117*smoothstep(r*.65,r,d);
    float disc=l/max(1.,2.46*r*r+.25);
    float g=exp(-dot(p,p)*.835)*.2657;
    float tiny=mix(float(d<.51),g,smoothstep(.22,1.19,r));
    float w=mix(tiny,disc,smoothstep(1.15,2.24,r));
    gl_FragColor=emission*w;
  }`
const finish = `
  uniform sampler2D sum;
  void main(){
    vec4 c=texelFetch(sum,ivec2(gl_FragCoord.xy),0);
    gl_FragColor=c/max(1.,c.a);
  }`

export function cutline(mask: WebGLRenderTarget) {
  const shape = new PlaneGeometry(2, 2)
  const rows = target(),
    paint = target(true),
    sum = target()
  const common = {
    ink: { value: mask.texture },
    inkDepth: { value: mask.depthTexture },
    inverse: { value: new Vector2() },
    reach: { value: 1 },
    weight: { value: 1 },
    wall: { value: null as DepthTexture | null },
    hasWall: { value: false },
    row: { value: rows.texture },
    paper: { value: new Vector3() },
    chill: { value: 0 },
    keyline: { value: false },
  }
  const opts = { toneMapped: false, depthTest: false, depthWrite: false, vertexShader: vertex }
  const scan = new Mesh(
    shape,
    new ShaderMaterial({ ...opts, uniforms: common, fragmentShader: horizontal }),
  )
  const rim = new Mesh(
    shape,
    new ShaderMaterial({
      ...opts,
      uniforms: common,
      fragmentShader: vertical,
      transparent: true,
      premultipliedAlpha: true,
      depthFunc: AlwaysDepth,
    }),
  )
  const optical = {
    paint: { value: paint.texture },
    depth: { value: paint.depthTexture },
    inverse: common.inverse,
    dimensions: { value: new Vector2() },
    focus: { value: 0 },
    aperture: { value: 0 },
    cap: { value: 0 },
  }
  const spots = new Points(
    new BufferGeometry(),
    new ShaderMaterial({
      ...opts,
      vertexShader: defocusVertex,
      transparent: true,
      blending: AdditiveBlending,
      premultipliedAlpha: true,
      uniforms: optical,
      fragmentShader: defocusFragment,
    }),
  )
  const composite = new Mesh(
    shape,
    new ShaderMaterial({
      ...opts,
      uniforms: { sum: { value: sum.texture } },
      transparent: true,
      premultipliedAlpha: true,
      fragmentShader: finish,
    }),
  )
  scan.frustumCulled = rim.frustumCulled = spots.frustumCulled = composite.frustumCulled = false
  function render(
    r: WebGLRenderer,
    cam: PerspectiveCamera,
    depth: DepthTexture | null,
    paper: Vector3,
    chill: number,
    weight: number,
    iris?: Iris,
    keyline = false,
  ) {
    const { width: w, height: h } = mask
    common.inverse.value.set(1 / cam.near, 1 / cam.far)
    common.weight.value = weight
    common.wall.value = depth
    common.hasWall.value = !!depth
    common.reach.value = Math.max(1, h / 1080)
    common.paper.value.copy(paper)
    common.chill.value = chill
    common.keyline.value = keyline
    rows.setSize(w, h)
    r.autoClear = false
    r.setRenderTarget(rows)
    r.render(scan, camera)
    const soften = !!iris && iris.aperture > 0.24 && iris.limit > 0.24
    rim.material.depthTest = rim.material.depthWrite = soften
    if (!soften) {
      r.setRenderTarget(null)
      r.render(rim, camera)
      return
    }
    paint.setSize(w, h)
    sum.setSize(w, h)
    r.setRenderTarget(paint)
    r.clear()
    r.render(rim, camera)
    optical.dimensions.value.set(w, h)
    optical.aperture.value = iris.aperture * (h / 1080)
    optical.cap.value = iris.limit * (h / 1080)
    optical.focus.value = iris.focus
    spots.geometry.setDrawRange(0, w * h)
    r.setRenderTarget(sum)
    r.clear()
    r.render(spots, camera)
    r.setRenderTarget(null)
    r.render(composite, camera)
  }
  function dispose() {
    for (const sheet of [scan, rim, spots, composite]) sheet.material.dispose()
    for (const plate of [rows, paint, sum]) plate.dispose()
    shape.dispose()
    spots.geometry.dispose()
  }
  return { render, dispose }
}
