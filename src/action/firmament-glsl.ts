// Scene-linear pigments. Transparent ink is premultiplied so luminous
// strokes can bloom over dark surfaces while the station wells stay black.
const prelude = `
  uniform float chartTime, link, surge, opening, distanceOut, turn, fade, align;
  const float tau=6.28318530718;
  const vec3 moon=vec3(.817,.966,1.);
  const vec3 azur=vec3(.044,.873,.716);
  const vec3 ruby=vec3(1.,.012,.041);
  const vec3 ink=vec3(.001,.006,.017);
  float seed(float n){
    n=fract(n*.1031); n*=n+33.33; n*=n+n;
    return fract(n);
  }
  float line(float d,float w,float px){
    return (1.-smoothstep(max(.0,w-.56*px),w+.56*px,abs(d)))*min(1.,2.*w/px);
  }
  float bloom(float d,float w){return exp(-abs(d)/w);}
  mat2 rotate(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
`

export const astrolabe = {
  vertexShader:
    prelude +
    `
   varying vec2 chart;
   void main(){
     chart=position.xy;
     vec3 p=position;
     p.z+=.039*(1.-align+surge)*sin(6.*atan(p.y,p.x)+turn);
     gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
   }`,
  fragmentShader:
    prelude +
    `
   varying vec2 chart;
   // Cyclic local coordinates, in units of one turn. Integer counts
   // avoid cracks at the cut between the final stop and the first one.
   float sector(float a,float count){return (fract(a*count+.5)-.5)/count;}
   float stamp(vec2 st,float px,float radius){
      return line(length(st)-radius,.0044,px);
   }
   void main(){
      vec2 p=chart;
      float r=length(p);
      float px=max(.0006,fwidth(r));
      float a=atan(p.y,p.x)/tau+.5;
      float t=turn/tau;
      float q=a-t*.61;
      float b=a+t*.32;
      // The first clock winds forward while the inner ring backs up.
      float drift=.0021*sin(a*22.*tau+turn)+.0015*sin(a*41.*tau-turn);
      float base=1.-smoothstep(.0,.21,fract(q*4.)-1.11*align);
      float open=smoothstep(.0,.33,align);
      float island=seed(floor(fract(q)*61.)+8.);
      r-=fade*fade*(.085+.194*island);
      float x=r+drift;
      float gone=1.-smoothstep(.44*island,.44*island+.54,fade);
      float phase=fract(q*4.+.138);
      float cut=smoothstep(.02,.047,phase)*(1.-smoothstep(.78,.82,phase));
      float halo=0.;
      float cyan=0.;
      float scarlet=0.;
      float dark=0.;
      float click=bloom(r-.6-(chartTime-3.62)*5.27,.23);
      float power=.54+.53*align+.44*opening+surge+click*1.35;
      // Main engraved rail and an interrupted dark sash of minute ticks.
      float band=1.-smoothstep(.056,.056+px,abs(x-.986));
      dark+=.66*band*cut;
      cyan+=line(x-.931,.0043,px)+.51*line(x-1.047,.0024,px)*cut;
      float minute=abs(sector(q,132.))*tau*r;
      float major=1.-step(.002,abs(sector(q,33.))-abs(sector(q,132.)));
      float end=mix(.016,.043,major);
      halo+=line(minute,.0022+.0013*major,px)*cut*line(r-.957-end,end,px)*(.63+.62*major);
      float gate=1.-smoothstep(.015,.017,abs(sector(b,6.)));
      halo+=line(x-.869,.0038,px)*(1.-gate);
      cyan+=line(r-.641,.0027,px)*(.36+.48*gate);
      float bias=.78+.015*sin(6.*tau*q);
      halo+=line(r-bias,.0019,px)*smoothstep(.0,.3,cos(6.*tau*q));
      // Small hollow interchange circles, bright point, diamond index.
      vec2 stop=vec2(tau*sector(b,6.)*.87,r-.869);
      float hole=1.-smoothstep(.043,.043+px,length(stop));
      dark+=.91*hole;
      halo+=stamp(stop,px,.046)+1.4*line(length(stop),.011,px);
      cyan+=.7*line(dot(abs(stop),vec2(.707))-.068,.0027,px);
      // The long outer tracks change level with the 45-degree jogs of
      // an old transit map. A single scarlet arc counts down to release.
      float f=abs(sector(a+t*.17,4.))*tau;
      float shift=clamp(f-.26,.0,.144);
      float station=r-1.19-shift;
      float outer=smoothstep(.014,.062,f)*(1.-smoothstep(.64,.74,f));
      cyan+=.91*line(station,.004,px)*outer;
      halo+=.63*line(station-.034,.002,px)*smoothstep(.39,.55,f)*outer;
      vec2 mark=vec2(f-.553,station);
      halo+=stamp(mark,px,.029);
      float sweep=fract(b+.061);
      float red=1.-smoothstep(.188,.19,abs(sweep-.214));
      float rline=x-1.116;
      scarlet+=red*(2.08*line(rline,.0082,px)+.16*bloom(rline,.023));
      // Eight long needle points, four lap markers and staggered droplets.
      vec2 needle=vec2(tau*r*sector(q,8.),r-1.095);
      float taper=max(.001,.017*(1.-abs(needle.y)/.206));
      float flag=1.-smoothstep(.13,.21,abs(needle.y));
      halo+=line(needle.x,taper,px)*flag;
      float kite=dot(abs(needle-vec2(0.,.062)),vec2(1.,.51));
      cyan+=line(kite-.042,.0043,px);
      float dash=abs(sector(a-t,54.))*tau;
      cyan+=line(dash,.008,px)*line(x-1.462,.0036,px);
      float point=length(vec2(tau*r*sector(q,4.),r-1.536));
      halo+=1.36*line(point,.012,px)+.85*line(point-.045,.004,px);
      float runners=abs(sector(a-1.54*t,3.))*tau;
      float train=line(length(vec2(runners,x-.931)),.018,px);
      float glare=bloom(runners,.032)*bloom(r-.931,.023);
      halo+=1.5*train+2.*glare;
      cyan+=.082*bloom(x-.931,.061)+.046*bloom(x-.64,.042);
      // During breakup, the stops dwell for a beat after the rails fade.
      float dying=mix(gone,1.-smoothstep(.57,.98,fade),hole);
      float alpha=open*dying*(.5+.5*base);
      vec3 color=moon*halo+azur*cyan+ruby*scarlet;
      float body=clamp(dark+(.5*halo+.43*cyan+.54*scarlet),0.,1.);
      gl_FragColor=vec4((ink*body+color*power)*alpha,body*alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
   }`,
}

export const meridians = {
  vertexShader:
    prelude +
    `
    attribute vec4 track;
    attribute float routeId;
    varying vec2 uv0;
    varying vec4 info;
    varying float alpha;
    void main(){
      float phase=track.x;
      float node=track.w;
      float rate=track.z;
      float radius=distanceOut*track.y;
      float moving=turn*rate;
      float gather=1.-smoothstep(3.96,4.45,chartTime);
      float wind=.15*sin(.82*turn+routeId*3.1)+.26*opening;
      vec3 p=position;
      vec3 n=normal;
      p.xy=rotate(wind)*p.xy;n.xy=rotate(wind)*n.xy;
      p.xz=rotate(moving)*p.xz;n.xz=rotate(moving)*n.xz;
      float scatter=smoothstep(.0,1.,fade);
      float cell=phase*51.+routeId;
      float shift=.48*sin(6.7*cell)+.32*sin(cell*12.7);
      float branch=seed(routeId+1.);
      vec3 world=p*(radius*(1.+scatter*(.062+.053*shift)));
      world.y+=gather*(.88+.67*branch)-scatter*(1.9+branch*4.);
      vec4 view=modelViewMatrix*vec4(world,1.);
      vec3 tangent=mat3(modelViewMatrix)*n;
      vec3 eye=-view.xyz/max(.001,length(view.xyz));
      vec3 side=cross(eye,tangent);
      side/=max(.001,length(side));
      // The invisible ribbon is wide enough for a soft bloom on both sides.
      // Stops are discs in the camera plane pinned to the same 3D railway.
      if(node==0.)view.xyz+=side*(uv.y*radius*.019);
      else view.xy+=uv*radius*(node==1.?.018:.032);
      float appear=smoothstep(.0,.32,link-.4*branch);
      float run=smoothstep(.0,.1,link*(1.36-.21*branch)-phase);
      float flashes=pow(max(.0,cos(turn*4.+routeId)),7.);
      float behind=dot(normalize(mat3(modelViewMatrix)*p),eye);
      float depth=1.-.86*smoothstep(-.19,.47,behind);
      float nearFade=smoothstep(.14,1.12,-view.z)*smoothstep(.1,.42,-view.z/radius);
      alpha=appear*run*depth*nearFade*(.49+.51*opening+.16*flashes);
      alpha*=1.-.62*align*(1.-opening);
      uv0=uv;
      info=vec4(phase,node,routeId,rate);
      gl_Position=projectionMatrix*view;
    }`,
  fragmentShader:
    prelude +
    `
    varying vec2 uv0;
    varying vec4 info;
    varying float alpha;
    void main(){
      float phase=info.x, node=info.y, id=info.z;
      float rider=abs(fract(phase*3.-turn*info.w*.91+.5)-.5);
      float glow=bloom(rider,.052);
      float breakup=seed(floor(phase*59.)+id*173.);
      float ending=1.-smoothstep(.57*breakup,.41+.57*breakup,fade);
      float envelope=alpha*(node==0.?ending:1.-smoothstep(.25+.49*breakup,.5+.49*breakup,fade));
      float primary=1.-step(.5,id);
      vec3 hue=mix(azur,moon,mod(id,3.)*.28);
      hue=mix(hue,ruby,primary);
      float energy=.78+1.11*primary+.36*opening+1.32*glow+1.73*surge;
      vec3 color;
      float opacity;
      if(node==0.){
        float width=.072+.071*primary+.094*glow;
        float px=max(.01,fwidth(uv0.y));
        float wobble=.034*sin(phase*377.+id);
        float y=uv0.y+wobble;
        float mainLine=line(y,width,px);
        float trim=line(y-.41,.043,px)*(.4+.56*primary);
        float ticks=line(y+.36,.18,px)*line(fract(phase*96.+.5)-.5,.092,max(.008,fwidth(phase)*96.));
        float backlight=bloom(y,.39);
        color=hue*(energy*mainLine+.173*backlight+.38*trim)+moon*(.39*ticks+glow*mainLine);
        opacity=clamp(.65*mainLine+.19*backlight+.29*trim,0.,1.);
      }else{
        float d=length(uv0);
        float px=max(.01,fwidth(d));
        float rim=line(d-.532,.096,px);
        float eye=line(d,.166,px);
        float outline=(node-1.)*line(d-.838,.034,px);
        float diamond=(node-1.)*line(dot(abs(uv0),vec2(.681))-.462,.037,px);
        opacity=1.-smoothstep(.584,.674+px,d);
        opacity=clamp(opacity+.8*outline+.62*diamond,0.,1.);
        color=ink*opacity+moon*(rim*1.41+outline*.54)+hue*(energy*eye+.8*diamond+.28*bloom(d-.54,.16));
      }
      gl_FragColor=vec4(color*envelope,min(1.,opacity*envelope));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}
