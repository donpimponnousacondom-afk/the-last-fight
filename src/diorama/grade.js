// HDR composite. Bloom and depth-aware ambient occlusion are evaluated at reduced resolution.
// Spring Street After Dark · See THIRD_PARTY.md.
import {
  DepthTexture,
  HalfFloatType,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  UnsignedIntType,
  Vector2,
  Vector4,
  WebGLRenderTarget,
} from 'three'

function createGrade(renderer) {
  let gl = renderer.getContext()
  if (!gl.getExtension('EXT_color_buffer_float'))
    return {
      depth: null,
      storm() {},
      size() {},
      render: (E, G) => renderer.render(E, G),
    }
  let samples = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)
  let target = (E = false) =>
    new WebGLRenderTarget(4, 4, {
      type: HalfFloatType,
      depthBuffer: E,
      samples: E && samples?.length ? Math.min(4, samples[0]) : 0,
    })
  let color = target(true)
  let highlights = target()
  let horizontal = target()
  let core = target()
  let bloom = target()
  let small = target()
  color.depthTexture = new DepthTexture(4, 4, UnsignedIntType)
  color.depthTexture.minFilter = color.depthTexture.magFilter = NearestFilter
  let ao = target()
  let filtered = target()
  let screen = new Scene()
  let camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  let quad = new Mesh(new PlaneGeometry(2, 2))
  quad.frustumCulled = false
  screen.add(quad)
  let shader = (E, G) =>
    new ShaderMaterial({
      uniforms: Object.fromEntries(
        Object.entries(G).map(([P, W]) => [
          P,
          {
            value: W,
          },
        ]),
      ),
      depthWrite: false,
      depthTest: false,
      vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:
        `varying vec2 vUv;
` + E,
    })
  let threshold = shader(
    `
    uniform sampler2D source;
    uniform vec2 stepSize;
    vec3 sampleHot(vec2 pos){
      vec3 p=texture2D(source,pos).rgb;float l=dot(p,vec3(.31,.58,.11));
      return min(vec3(6.),p)*smoothstep(.24,1.0,l);
    }
    void main(){
      vec2 d=stepSize;
      vec3 c=sampleHot(vUv+d)+sampleHot(vUv-d)+sampleHot(vUv+vec2(-d.x,d.y))+sampleHot(vUv+vec2(d.x,-d.y));
      gl_FragColor=vec4(c*.25,1.);
    }
  `,
    {
      source: color.texture,
      stepSize: new Vector2(),
    },
  )
  let gaussian = shader(
    `
    uniform vec2 delta;
    uniform sampler2D source;
    void main(){
      vec3 c=texture2D(source,vUv).rgb*.227027;
      c+=(texture2D(source,vUv+delta*1.384615).rgb+texture2D(source,vUv-delta*1.384615).rgb)*.316216;
      c+=(texture2D(source,vUv+delta*3.230769).rgb+texture2D(source,vUv-delta*3.230769).rgb)*.07027;
      gl_FragColor=vec4(c,1.);
    }
  `,
    {
      source: null,
      delta: new Vector2(),
    },
  )
  let occlusion = shader(
    `
    uniform sampler2D depth;
    uniform vec2 px;
    uniform vec2 focal;
    uniform float zNear;
    uniform float zFar;
    float distanceZ(vec2 uv){
      float d=texture2D(depth,uv).x;
      return zNear*zFar/(zFar+d*(zNear-zFar));
    }
    vec3 point(vec2 uv) {
      float z=distanceZ(uv);
      return vec3((2.*uv-1.)*focal,-1.)*z;
    }
    vec3 shortest(vec3 a,vec3 b){return abs(a.z)<abs(b.z)?a:b;}
    void main(){
      vec3 center=point(vUv);
      float dist=-center.z;
      if(dist>zFar*.95){gl_FragColor=vec4(1.,dist,0.,1.);return;}
      vec3 h=shortest(point(vUv+vec2(px.x,0.))-center,center-point(vUv-vec2(px.x,0.)));
      vec3 v=shortest(point(vUv+vec2(0.,px.y))-center,center-point(vUv-vec2(0.,px.y)));
      vec3 normal=normalize(cross(h,v));
      float start=6.283185*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      vec2 dir=vec2(cos(start),sin(start));
      float radius=clamp(.93/(dist*2.*focal.y),px.y*6.,px.y*63.);
      float total=0.;
      for(int i=0;i<15;++i){
        float f=(float(i)+.83)/15.;
        vec2 off=dir*vec2(px.x/px.y,1.)*(radius*f*f+px.y*1.8);
        vec3 delta=point(vUv+off)-center;
        float d2=dot(delta,delta)+.0000004;
        float weight=clamp(1.-d2*.72,0.,1.);
        total+=max(0.,dot(normal,delta)*inversesqrt(d2)-.095)*weight;
        dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
      }
      gl_FragColor=vec4(clamp(1.-total*.133,.36,1.),dist,0.,1.);
    }
  `,
    {
      depth: color.depthTexture,
      px: new Vector2(),
      focal: new Vector2(),
      zNear: 0.15,
      zFar: 650,
    },
  )
  let denoise = shader(
    `
    uniform sampler2D source;
    uniform vec2 px;
    void main(){
      vec2 cur=texture2D(source,vUv).rg;
      float weight=0.,ao=0.;
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
        vec2 q=texture2D(source,vUv+px*vec2(float(x),float(y))).rg;
        float w=1./(1.+abs(q.g-cur.g)*9.);
        weight+=w;ao+=w*q.r;
      }
      gl_FragColor=vec4(ao/max(weight,.001),cur.g,0.,1.);
    }
  `,
    {
      source: ao.texture,
      px: new Vector2(),
    },
  )
  // Thin-lens approximation. A depth-weighted, golden-angle disc preserves the
  // train lights as soft highlights while protecting detail at the focus plane.
  const disc = target()
  const bokeh = shader(
    `
    uniform sampler2D source;
    uniform sampler2D depth;
    uniform float zNear;
    uniform float zFar;
    uniform float focus;
    uniform float aperture;
    uniform vec2 pitch;
    float radius(vec2 uv) {
      float inverseDepth=mix(1./zNear,1./zFar,texture2D(depth,uv).r);
      return aperture*clamp(abs(1.-focus*inverseDepth),0.,1.16);
    }
    void main(){
      float r=radius(vUv);
      vec3 center=texture2D(source,vUv).rgb;
      if(r<.48){gl_FragColor=vec4(center,0.);return;}
      vec3 sum=center;
      float total=1.;
      vec2 dir=vec2(1.,0.);
      for(int i=0;i<86;i++){
        float d=sqrt((float(i)+.55)/86.);
        vec2 uv=vUv+dir*pitch*r*d;
        vec3 s=texture2D(source,uv).rgb;
        float allowed=smoothstep(.03,1.,radius(uv)-r*d+.84);
        float weight=allowed*(1.+min(2.,dot(s,vec3(.21,.56,.11))));
        sum+=s*weight;
        total+=weight;
        dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
      }
      gl_FragColor=vec4(sum/total,smoothstep(.48,2.,r));
    }
  `,
    {
      source: color.texture,
      depth: color.depthTexture,
      zNear: 0.15,
      zFar: 650,
      focus: 1,
      aperture: 0,
      pitch: new Vector2(),
    },
  )
  let composite = shader(
    `
    uniform sampler2D source;
    uniform sampler2D core;
    uniform sampler2D bloom;
    uniform sampler2D ao;
    uniform bool plate;
    uniform float stormStrength;
    uniform vec2 stock;
    uniform vec4 lamp;
    uniform bool focusEnabled;
    uniform sampler2D defocused;
    // Opaque still/video captures include the viewport's elliptical gradient in
    // the final pass. This avoids an extra 2D canvas copy before VideoEncoder.
    vec3 studioBackdrop(vec2 uv) {
      float d = length((uv-vec2(.52,.57))/vec2(.52,.57))*.70710678118;
      vec3 color=mix(vec3(21.,28.,39.),vec3(16.,21.,30.),clamp(d/.34,0.,1.));
      color=mix(color,vec3(11.,14.,20.),clamp((d-.34)/.34,0.,1.));
      return mix(color,vec3(8.,10.,15.),clamp((d-.68)/.32,0.,1.))/255.;
    }
    void main(){
      vec4 c=texture2D(source,vUv);
      vec3 s=texture2D(core,vUv).rgb*.157+texture2D(bloom,vUv).rgb*.183;
      float occ=texture2D(ao,vUv).r;
      if(focusEnabled){
        vec4 field=texture2D(defocused,vUv);
        c.rgb=mix(c.rgb,field.rgb,field.a);
        occ=mix(occ,1.,field.a*.86);
      }
      float l=dot(c.rgb,vec3(.3,.586,.114));
      float shade=mix(occ,1.,smoothstep(.23,1.,l));
      vec3 graded=c.rgb*shade*mix(vec3(.916,1.,1.13),vec3(1.07,1.033,.988),smoothstep(.032,.79,l));
      graded+=vec3(.001,.0017,.0032)*c.a;
      graded=mix(vec3(dot(graded,vec3(.299,.587,.114))),graded,.946);
      graded*=1.-.119*dot(vUv-.5,vUv-.5);

      // Graduated exposure for the lit miniature, below the flat ink.
      // Keep glass and chrome highlights off the hard clipping shoulder.
      vec2 local=(vUv-lamp.xy)*vec2(1.777778,.75)/max(.001,lamp.z);
      float warmth=lamp.w*(1.-smoothstep(.88,1.58,length(local)));
      float dim=exp2(-stock.x+1.13*warmth);
      float shoulder=stock.y*(1.-warmth);
      float peak=max(graded.r,max(graded.g,graded.b));
      graded*=dim/(1.+shoulder*max(0.,peak-.51));
      graded+=s*vec3(1.04,.965,.87)*dim/(1.+.93*shoulder);
      graded*=mix(vec3(1.),vec3(.823,.927,1.041),lamp.w-warmth);
      gl_FragColor=vec4(graded,clamp(c.a+max(s.r,max(s.g,s.b))*.56,0.,1.));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      if(stormStrength>0.){
        vec3 art=gl_FragColor.rgb;
        float brightness=dot(art,vec3(.244,.688,.068));
        float hot=smoothstep(.72,1.08,brightness);
        float cyan=smoothstep(.06,.5,art.b-art.r);
        vec3 silver=vec3(.023,.037,.061)+vec3(.35,.548,.68)*pow(brightness,1.54);
        silver=mix(silver,max(art,silver),max(cyan*.91,hot*.92));
        float softness=1.-.43*pow(length(vUv-.5),1.5);
        gl_FragColor.rgb=mix(art,silver*softness,stormStrength);
      }
      float speckle=fract(52.982*.0001+52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      gl_FragColor.rgb+=gl_FragColor.a*((speckle-.5)*.012);
      if(plate)gl_FragColor=vec4(clamp(gl_FragColor.rgb,0.,1.)+(1.-gl_FragColor.a)*studioBackdrop(vUv),1.);
    }
  `,
    {
      source: color.texture,
      core: core.texture,
      bloom: bloom.texture,
      ao: filtered.texture,
      plate: false,
      stormStrength: 0,
      focusEnabled: false,
      defocused: disc.texture,
      stock: new Vector2(),
      lamp: new Vector4(0, 0, 1, 0),
    },
  )
  function resize(antialias = true) {
    let E = new Vector2()
    renderer.getDrawingBufferSize(E)
    let G = Math.ceil(E.x / 4)
    let P = Math.ceil(E.y / 4)
    const lastSamples = color.samples
    color.setSize(E.x, E.y)
    color.samples = !antialias || E.x * E.y > 31e5 ? 0 : samples?.length ? Math.min(4, samples[0]) : 0
    if (lastSamples !== color.samples) color.dispose()
    for (let W of [highlights, horizontal, core]) W.setSize(G, P)
    small.setSize(Math.ceil(G * 0.5), Math.ceil(P * 0.5))
    bloom.setSize(small.width, small.height)
    ao.setSize(Math.ceil(E.x / 2), Math.ceil(E.y / 2))
    filtered.setSize(ao.width, ao.height)
    bokeh.uniforms.pitch.value.set(1 / E.x, 1 / E.y)
    occlusion.uniforms.px.value.set(1 / E.x, 1 / E.y)
    denoise.uniforms.px.value.set(1 / ao.width, 1 / ao.height)
    threshold.uniforms.stepSize.value.set(1 / E.x, 1 / E.y)
  }
  function pass(E, G) {
    quad.material = E
    renderer.setRenderTarget(G)
    renderer.render(screen, camera)
  }
  function blur(E, G, P, W) {
    gaussian.uniforms.source.value = E.texture
    gaussian.uniforms.delta.value.set(P / E.width, W / E.height)
    pass(gaussian, G)
  }
  return {
    depth: color.depthTexture,
    storm(strength) {
      composite.uniforms.stormStrength.value = strength
    },
    size: resize,
    render(
      E,
      G,
      plate = false,
      focus = 1,
      blurAmount = 0,
      glass = { aperture: 0, weight: 0, exposure: 0, shoulder: 0, lamp: [0, 0, 1, 0] },
    ) {
      composite.uniforms.stock.value.set(glass.exposure, glass.shoulder)
      composite.uniforms.lamp.value.fromArray(glass.lamp)
      composite.uniforms.plate.value = plate
      renderer.setRenderTarget(color)
      renderer.render(E, G)
      let P = occlusion.uniforms
      P.zNear.value = G.near
      P.zFar.value = G.far
      P.focal.value.set(1 / G.projectionMatrix.elements[0], 1 / G.projectionMatrix.elements[5])
      pass(occlusion, ao)
      pass(denoise, filtered)
      pass(threshold, highlights)
      blur(highlights, horizontal, 1, 0)
      blur(horizontal, core, 0, 1)
      blur(core, small, 3.87, 0)
      blur(small, bloom, 0, 1.94)
      composite.uniforms.focusEnabled.value = blurAmount > 0
      if (blurAmount > 0) {
        disc.setSize(
          glass.weight > 0 ? color.width : ao.width,
          glass.weight > 0 ? color.height : ao.height,
        )
        const u = bokeh.uniforms
        u.focus.value = focus
        u.zNear.value = G.near
        u.zFar.value = G.far
        u.pitch.value.set((1 - 0.248 * glass.weight) / color.width, 1 / color.height)
        u.aperture.value =
          (1 - glass.weight) * color.height * 0.000238 * blurAmount * Math.min(1, 2.95 / focus) +
          (glass.aperture * color.height) / 1080
        pass(bokeh, disc)
      }
      pass(composite, null)
    },
  }
}
export { createGrade }
