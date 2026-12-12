import { Color, DoubleSide, ShaderMaterial } from 'three'
import type { Pattern } from './patterns'

const dyes = {
  hero: [0x5d0019, 0xf50921, 0xff5251],
  blue: [0x040943, 0x114bd1, 0x37dfff],
  red: [0x04040c, 0x21172c, 0xa34b62],
  white: [0x030615, 0x1b2743, 0x788caa],
  yellow: [0xad3901, 0xffb400, 0xfff68e],
}
// The sticker pass is display-referred. The specular lobe follows the
// fibres, so the colour shifts as folds turn rather than as the clock runs.
export function dye(p: Pattern) {
  const [shade, base, glint] = dyes[p.role].map((c) => new Color(c).convertLinearToSRGB())
  return new ShaderMaterial({
    name: p.role + ' satin ' + p.layer,
    side: DoubleSide,
    toneMapped: false,
    defines: { [p.role.toUpperCase()]: 1 },
    uniforms: {
      shade: { value: shade },
      base: { value: base },
      glint: { value: glint },
      power: { value: 0 },
      clock: { value: 0 },
    },
    vertexShader: `
    varying vec3 viewN,eye;
    varying vec2 st;
    #ifdef BLUE
    attribute float fray;
    varying float rawEdge;
    #endif
    void main(){
       #ifdef BLUE
       rawEdge=fray;
       #endif
       vec4 pos=modelViewMatrix*vec4(position,1.);
       viewN=normalMatrix*normal;
       eye=-pos.xyz;
       st=uv;
       gl_Position=projectionMatrix*pos;
    }`,
    fragmentShader: `
    varying vec3 viewN,eye;
    varying vec2 st;
    uniform vec3 shade,base,glint;
    #ifdef BLUE
    varying float rawEdge;
    #endif
    uniform float power,clock;
    float rule(float x,float w){
      float a=clamp(fwidth(x)*.68,.0004,.018);
      return 1.-smoothstep(w-a,w+a,abs(x));
    }
    void main(){
      vec3 n=normalize(viewN+vec3(0.,0.,.00001));
      vec3 v=normalize(eye);
      if(dot(n,v)<0.)n=-n;
      vec3 light=normalize(vec3(-.43,.88,.53));
      float u=st.x,y=st.y;
      float fibre=sin(14.86*y+1.79*sin(5.83*u)+1.55*u);
      float inner=sin(26.9*y-2.*u+1.27*cos(6.7*u));
      float sheen=dot(normalize(v+light),n);
      float grazing=pow(1.-clamp(dot(n,v),0.,1.),2.);
      float l=dot(n,light)+.098*fibre+.036*inner;
      float diffuse=.09+.91*smoothstep(-.66,.84,l);
      float spec=.34*pow(max(sheen,0.),13.)+.53*grazing;
      float edge=min(y,1.-y);
      float lip=rule(edge,.027);
      vec3 col=mix(shade,base,diffuse);
      col=mix(col,glint,clamp(spec,0.,.87));
      #ifdef HERO
        col=mix(col,glint,.5*lip);
        col.r+=.029+.053*power;
        col*=.943+.057*sin(10.21*y+.67*sin(7.*u)+sin(15.*u)*.3);
        float heat=sin(u*8.15-clock*3.71+y*1.41)*.37+.63;
        float core=pow(1.-abs(2.*y-1.),2.);
        col+=power*core*vec3(.171,.338,.163)*(.69+heat);
        col=mix(col,vec3(1.,.945,.684),.676*power*smoothstep(.799,.997,u));
      #endif
      #ifdef BLUE
        // Double piping follows the cut edge and the hem's three scallops.
        float cut=min(1.-u,edge*(.25+.49*u));
        float tape=max(rule(cut-.011,.009),rule(cut-.033,.0027));
        float border=1.-smoothstep(.0,.087,cut);
        col=mix(col,shade,.37*border);
        vec2 q=(st-vec2(.697,.506))*vec2(1.75,1.);
        float d=length(q);
        float mark=max(rule(d-.115,.0087)*smoothstep(-.005,.047,q.x+.063),
                       rule(d-.088,.0042)*smoothstep(-.01,.066,q.x+.057));
        float centre=rule(abs(q.y)+1.32*abs(q.x),.044);
        vec3 silver=mix(vec3(.023,.404,.85),vec3(.411,1.,1.),diffuse*.76+spec);
        col=mix(col,silver,max(tape,max(centre,mark))*.954);
        float fibreEnd=.69+.31*sin(183.*u+12.*y);
        col=mix(col,vec3(.39,.91,1.),rawEdge*fibreEnd);
        col+=rawEdge*rawEdge*max(0.,sheen)*vec3(.27,.34,.52);
      #endif
      #ifdef RED
        col+=vec3(.47,.043,.071)*lip*(.4+power);
        col+=vec3(.42,.027,.039)*power*grazing;
      #endif
      #ifdef WHITE
        col+=.076*lip;
      #endif
      #ifdef YELLOW
        col=mix(col,glint,.73*lip);
      #endif
      gl_FragColor=vec4(clamp(col,0.,1.),1.);
    }`,
  })
}
