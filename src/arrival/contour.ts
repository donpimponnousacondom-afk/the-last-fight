import {
  DepthTexture,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  ShaderMaterial,
  UnsignedIntType,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type Group,
  type WebGLRenderer,
  type PerspectiveCamera,
} from 'three'

import { cutline, type Iris } from './cutline'

// One depth-tested contour around the union of the figure and the moving cloth.
// The mask has its own depth, so there are no lines where two limbs intersect.
// Train doors, luggage, columns and bystanders can all pass in front of the ink.
export class Contour {
  private film?: ReturnType<typeof cutline>
  private mask = new WebGLRenderTarget(1, 1, { depthBuffer: true, samples: 4 })
  private screen = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private quad = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        image: { value: this.mask.texture },
        inkDepth: { value: null },
        sceneDepth: { value: null },
        hasDepth: { value: false },
        chill: { value: 0 },
        paper: { value: new Vector3(1, 0.992, 0.967) },
        radius: { value: new Vector2() },
        bounds: { value: new Vector2() },
        centre: { value: new Vector2() },
      },
      vertexShader: `
      varying vec2 coord;
      void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}
    `,
      fragmentShader: `
      varying vec2 coord;
      uniform vec2 radius,centre,bounds;
      uniform vec3 paper;
      uniform float chill;
      uniform bool hasDepth;
      uniform sampler2D image,inkDepth,sceneDepth;
      float visibleAt(vec2 uv,float z){
        float alpha=texture2D(image,uv).a;
        return texture2D(inkDepth,uv).r<=z?alpha:0.;
      }
      void main(){
        if(any(greaterThan(abs(coord-centre),bounds)))discard;
        float z=hasDepth?texture2D(sceneDepth,coord).r+.00000036:1.;
        vec4 c=texture2D(image,coord);
        if(c.a>.001 && texture2D(inkDepth,coord).r>z)discard;
        if(chill>.001){
           float l=dot(c.rgb,vec3(.295,.575,.13));
           c.rgb=mix(c.rgb,(vec3(.042,.077,.124)*c.a+l*vec3(.369,.583,.692)),chill);
        }
        if(c.a>.999) {gl_FragColor=vec4(c.rgb,1.);return;}
        float coverage=c.a;
        vec2 dir=vec2(1.,0.);
        for(int i=0;i<48;i++){
          coverage=max(coverage,visibleAt(coord+dir*radius,z));
          if(i<24)coverage=max(coverage,visibleAt(coord+vec2(dir.x*dir.x-dir.y*dir.y,2.*dir.x*dir.y)*radius*.54,z));
          dir=mat2(.99144486,.13052619,-.13052619,.99144486)*dir;
        }
        if(coverage<.001)discard;
        gl_FragColor=vec4((c.rgb+paper*(coverage-c.a))/coverage,coverage);
      }
    `,
    }),
  )
  // Resample the real silhouette while its ink is still in the mask.
  // Three concentric copies of its cutline expand from the projected
  // torso. The artist can orbit the shot and the prints still line up.
  private print = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
      uniforms: {
        image: { value: this.mask.texture },
        age: { value: 0 },
        at: { value: new Vector2() },
        px: { value: new Vector2() },
      },
      vertexShader: `
    varying vec2 uv0;
    void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}
   `,
      fragmentShader: `
    varying vec2 uv0;
    uniform sampler2D image;
    uniform float age;
    uniform vec2 at,px;
    float printEdge(float t,float width){
      if(t<=0.)return 0.;
      float scale=1.+t*7.37+t*t*15.3;
      vec2 uv=at+(uv0-at)/scale;
      vec2 r=px*width*max(.173,2.1/scale);
      float c=texture2D(image,uv).a;
      float v=.0;
      for(int i=0;i<8;i++){
        float a=float(i)*.785398;
        v=max(v,abs(c-texture2D(image,uv+vec2(cos(a),sin(a))*r).a));
      }
      return v*smoothstep(.002,.04,t)*(1.-smoothstep(.26,.671,t));
    }
    void main(){
      if(texture2D(image,uv0).a>.04) discard;
      float a=printEdge(age,2.7);
      float b=printEdge(age-.087,1.73);
      float c=printEdge(age-.221,1.);
      gl_FragColor=vec4(mix(vec3(.407,.81,1.),vec3(.984,1.,1.),a),.817*a+.514*b+.353*c);
    }`,
    }),
  )
  imprint(renderer: WebGLRenderer, age: number, origin: Vector3) {
    const { width: w, height: h } = renderer.domElement
    const u = this.print.material.uniforms
    u.at.value.set(0.5 + 0.5 * origin.x, 0.5 + 0.5 * origin.y)
    u.px.value.set(1 / w, 1 / h)
    u.age.value = age
    const auto = renderer.autoClear
    renderer.autoClear = false
    this.print.frustumCulled = false
    renderer.render(this.print, this.screen)
    renderer.autoClear = auto
  }
  dispose() {
    this.film?.dispose()
    this.print.material.dispose()
    this.print.geometry.dispose()
    this.mask.dispose()
    this.quad.geometry.dispose()
    this.quad.material.dispose()
  }
  constructor() {
    this.mask.depthTexture = new DepthTexture(1, 1, UnsignedIntType)
    this.mask.depthTexture.minFilter = this.mask.depthTexture.magFilter = NearestFilter
    this.quad.material.uniforms.inkDepth.value = this.mask.depthTexture
    this.quad.frustumCulled = false
  }
  render(
    renderer: WebGLRenderer,
    camera: PerspectiveCamera,
    body: Group,
    depth: DepthTexture | null,
    w: number,
    h: number,
    groupFocus = 0,
    widthScale = 1,
    dark = false,
    chill = 0,
    iris?: Iris,
    keyline = false,
  ) {
    if (!body.visible) return
    const centre = new Vector3(0, 1, 0).add(body.position).applyMatrix4(camera.matrixWorldInverse)
    const distance = groupFocus || -centre.z
    if (distance < -2.4) return
    // Keep the edge at a constant world thickness, with a one-pixel minimum.
    const focal = h * camera.projectionMatrix.elements[5] * 0.5
    const radius = Math.min((0.0168 * widthScale * focal) / Math.max(0.09, distance), h * 0.014)
    const reach = (2.49 * focal) / Math.max(0.1, distance - 2.49)
    centre.applyMatrix4(camera.projectionMatrix)
    const u = this.quad.material.uniforms
    u.chill.value = chill
    if (dark) u.paper.value.set(0.023, 0.037, 0.081)
    else u.paper.value.set(1, 0.992, 0.967)
    u.paper.value.multiplyScalar(1 - 0.526 * chill)
    u.centre.value.set(0.5 + 0.5 * centre.x, 0.5 + 0.5 * centre.y)
    u.bounds.value.set(reach / w, reach / h)
    // A group of opposing actors may occupy the entire plate, regardless of its pivot.
    if (groupFocus) {
      u.centre.value.set(0.5, 0.5)
      u.bounds.value.set(1, 1)
    }
    u.radius.value.set(Math.max(0.86, radius) / w, Math.max(0.86, radius) / h)
    u.sceneDepth.value = depth
    u.hasDepth.value = depth !== null
    this.mask.setSize(w, h)
    const auto = renderer.autoClear
    try {
      renderer.autoClear = true
      renderer.setRenderTarget(this.mask)
      renderer.render(body, camera)
      renderer.autoClear = false
      renderer.setRenderTarget(null)
      if (groupFocus && renderer.extensions.has('EXT_color_buffer_float')) {
        this.film ??= cutline(this.mask)
        this.film.render(
          renderer,
          camera,
          depth,
          u.paper.value,
          chill,
          0.0168 * widthScale * focal,
          iris,
          keyline,
        )
      } else renderer.render(this.quad, this.screen)
    } finally {
      renderer.setRenderTarget(null)
      renderer.autoClear = auto
    }
  }
}
