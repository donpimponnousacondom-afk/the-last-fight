// Bedrock, the underground cutaway, asphalt, reflective rain film and subway steps.
// Spring Street After Dark · See THIRD_PARTY.md.
import {BoxGeometry,DoubleSide,Float32BufferAttribute,Mesh,MeshBasicMaterial,PlaneGeometry,PointLight,RepeatWrapping,ShaderMaterial,SphereGeometry,Vector2} from 'three'
import {Reflector} from 'three/addons/objects/Reflector.js'
import {paintMap,seededRandom,tileMap} from './construction.js'

function buildFoundations(kit) {
  let {
    box: box,
    root: root,
    cyl: cyl,
    rod: rod,
    mat: mat,
    lit: lit,
    glow: glow
  } = kit;
  let random = seededRandom(1988);
  let PI = Math.PI;
  let images = kit.images;
  let rockMap = tileMap(images.rock);
  let rockNormal = tileMap(images.rockN, 1, 1, false);
  let rock = mat(15264493, {
    map: rockMap,
    normalMap: rockNormal,
    normalScale: new Vector2(1.45, 1.45),
    roughness: 0.67,
    vertexColors: true,
    emissive: 12761008,
    emissiveMap: rockMap,
    emissiveIntensity: 0.64
  });
  let soil = mat(11641756, {
    map: tileMap(images.earth),
    roughness: 0.82,
    vertexColors: true,
    bumpMap: tileMap(images.earth, 1, 1, false),
    bumpScale: 0.14
  });
  let concreteMap = tileMap(images.concrete);
  let concreteNormal = tileMap(images.concreteN, 1, 1, false);
  let concrete = mat(10062978, {
    map: concreteMap,
    normalMap: concreteNormal,
    roughness: 0.83
  });
  let A = mat(3748663, {
    metalness: 0.5,
    roughness: 0.5
  });
  let g = mat(1459e3, {
    metalness: 0.25,
    roughness: 0.43
  });
  let C = document.createElement("canvas");
  C.width = C.height = 512;
  let D = C.getContext("2d");
  D.drawImage(images.rockH, 0, 0, 512, 512);
  let S = D.getImageData(0, 0, 512, 512).data;
  let R = (N, J) => S[4 * ((Math.floor(N * 512) & 511) + 512 * (Math.floor(-J * 512) & 511))] / 255;
  function bedrock(N, J, O, K, z, F, b = 1, T = rock) {
    let V = new BoxGeometry(J - N, F - z, K - O, Math.ceil((J - N) * 3.6), Math.ceil((F - z) * 6), Math.ceil((K - O) * 3.6));
    let Z = V.attributes.position;
    let Ee = V.attributes.normal;
    let Ae = V.attributes.uv;
    let _ = [];
    for (let H = 0; H < Z.count; H++) {
      let ie = Z.getX(H) + (J + N) * 0.5;
      let ne = Z.getY(H) + (F + z) * 0.5;
      let x = Z.getZ(H) + (O + K) * 0.5;
      let M = (Math.abs(Ee.getX(H)) > 0.5 ? x : ie) / 5.08;
      let Y = (Math.abs(Ee.getY(H)) > 0.5 ? x : ne) / 4.29;
      let $ = R(M, Y);
      let ze = Math.min(1, Math.min(ne - z, F - ne) * 6, Math.abs(Ee.getX(H)) > 0.5 ? 4 * Math.min(x - O, K - x) : 4 * Math.min(ie - N, J - ie));
      let Te = Math.max(0, ze) * (($ - 0.55) * 0.78 + Math.sin(ie * 4.61 + x * 4.73 + ne * 1.89) * 0.047 + (random() - 0.5) * 0.08);
      Z.setXYZ(H, ie + Ee.getX(H) * (J === 21.58 ? Math.min(0.018, Te) : Te), ne, x + Ee.getZ(H) * (K === 5 ? Math.min(0.053, Te) : Te));
      Ae.setXY(H, M, Y);
      let He = (0.6 + 0.79 * $ + 0.19 * random()) * b;
      _.push(He, He * 0.99, He * 0.965);
    }
    V.computeVertexNormals();
    V.setAttribute("color", new Float32BufferAttribute(_, 3));
    root.add(new Mesh(V, T));
  }
  bedrock(-24, 24, -15, 15, -10.15, -8.61, 1.14);
  bedrock(-24, 21.58, -15, 5, -8.61, -2.66, 1.15);
  bedrock(21.58, 24, -15, 0, -8.61, -2.66, 1.13);
  bedrock(21.58, 24, 0, 5, -8.61, -6.84);
  bedrock(-24, 21.58, -15, 5, -2.66, -1.18, 0.86, soil);
  bedrock(21.58, 24, -15, 0, -2.66, -1.18, 0.84, soil);
  box(-1.21, -1.86, 5.15, 45.58, 1.42, 0.31, concrete);
  let G = mat(3290164, {
    metalness: 0.43,
    roughness: 0.54
  });
  for (let N = 0; N < 7; N++) {
    let J = -19 + N * 7;
    if (J > 21) break;
    box(J, -1.85, 9.15, 0.29, 1.38, 0.32, G);
    box(J, -1.45, 8.61, 0.31, 0.5, 6.96, G);
    box(J, -1.72, 8.61, 0.42, 0.086, 6.96, A);
    for (let O of [-1, 1]) rod([J, -2.26, 9.17], [J + O * 0.79, -1.37, 9.17], 0.057, G);
  }
  for (let N of [5.55, 9.16, 11.04]) {
    box(-1.24, -1.94, N, 45.52, 0.36, 0.14, G);
    box(-1.24, -2.113, N, 45.52, 0.057, 0.33, A);
  }
  let P = mat(12366242, {
    map: tileMap(images.concrete, 11, 0.43),
    normalMap: tileMap(images.concreteN, 11, 0.43, false),
    roughness: 0.78
  });
  box(0, -0.67, 13.606, 48, 0.976, 0.086, P);
  box(-23.47, -4.35, 14.84, 1.06, 6.65, 0.4, concrete);
  box(-23.5, -1.85, 13.05, 1.01, 1.35, 3.8, concrete);
  box(21.51, -3.99, 11.35, 0.35, 5.71, 0.38, concrete);
  box(21.51, -1.53, 11.51, 0.55, 0.44, 3.89, concrete);
  box(21.51, -1.59, 13.17, 0.57, 0.52, 0.46, concrete);
  box(21.51, -6.42, 11.34, 0.55, 0.68, 0.6, concrete);
  for (let N = 0; N < 42; N++) {
    let J = -23.48 + N * 1.144;
    box(J, -8.61, 14.93, 1.133, 0.19, 0.23, N % 5 === 0 ? 5327170 : 7431772);
    box(J, -8.73, 14.963, 1.135, 0.046, 0.213, A);
  }
  function W(N, J, O, K) {
    let z = (N + J) * 0.5;
    let F = (O + K) * 0.5;
    let b = J - N;
    let T = K - O;
    box(z, -0.93, F, b, 0.54, T, concrete);
    box(z, -0.49, F, b, 0.34, T, 4341052);
    box(z, -0.22, F, b, 0.2, T, 6445138);
    box(z, -0.076, F, b, 0.095, T, 2435117);
  }
  W(-24, 21.6, -15, 13.6);
  W(21.6, 24, -15, 0);
  W(21.6, 24, 10.4, 13.6);
  for (let [N, J, O] of [[-0.48, 0.095, 8471346], [-0.765, 0.072, 5261123], [-0.93, 0.044, 2565417]]) {
    rod([-23.92, N, 13.695], [23.92, N, 13.695], J, O, 10);
    for (let K = -23.4; K < 24; K += 4.05) rod([K, N, 13.695], [K + 0.095, N, 13.695], J * 1.32, A, 12);
  }
  for (let N = -23.8; N <= 24; N += 3.02) box(N, -0.68, 13.813, 0.083, 1.01, 0.051, 4736838);
  for (let N of [-23.91, 23.91]) {
    for (let J of [-1.5, -1.84, -2.08]) rod([N, J, -14.95], [N, J, -0.15], 0.134, J === -1.5 ? 6242608 : A, 12);
    for (let J = -14.6; J < 0; J += 2.65) box(Math.sign(N) * 23.999, -1.84, J, 0.17, 0.99, 0.115, A);
  }
  let Q = mat(11051418, {
    map: tileMap(images.paving),
    normalMap: tileMap(images.pavingN, 1, 1, false),
    normalScale: new Vector2(0.36, 0.36),
    roughness: 0.34,
    metalness: 0.07
  });
  function re(N, J, O, K) {
    let z = J - N;
    let F = K - O;
    let b = (N + J) / 2;
    let T = (O + K) / 2;
    box(b, 0.058, T, z, 0.129, F, 7960435);
    let V = new PlaneGeometry(z, F);
    V.rotateX(-PI / 2);
    let Z = V.attributes.position;
    let Ee = V.attributes.uv;
    for (let _ = 0; _ < Z.count; _++) Ee.setXY(_, (Z.getX(_) + b + 24) / 4.85, (Z.getZ(_) + T + 15) / 4.85);
    let Ae = new Mesh(V, Q);
    Ae.position.set(b, 0.1401, T);
    root.add(Ae);
  }
  re(-24, 15, -15, 7);
  re(21.6, 24, -15, 0);
  re(21.6, 24, 10.4, 13.6);
  for (let N = -23.5; N < 15; N++) for (let J of [6.93]) box(N, 0.087, J, 0.985, 0.16, 0.14, 9932419);
  for (let N = -14.5; N < 7; N++) box(14.93, 0.087, N, 0.14, 0.16, 0.985, 9538945);
  let k = paintMap(2048, 1280, (N, J, O) => {
    let K = J / 8;
    N.fillStyle = "#262527";
    N.fillRect(0, 0, J, O);
    N.globalAlpha = 0.65;
    for (let z = 0; z < 5; z++) for (let F = 0; F < 8; F++) {
      N.save();
      N.translate(F * K + K / 2, z * K + K / 2);
      N.rotate((z * 3 + F) % 4 * PI / 2);
      N.drawImage(images.road, -K / 2, -K / 2, K, K);
      N.restore();
    }
    N.globalAlpha = 1;
    N.fillStyle = "rgba(12,15,19,.39)";
    N.fillRect(0, 0, J, O);
    N.scale(J / 48, O / 30);
    N.translate(24, 15);
    for (let z = 0; z < 160; z++) {
      let F = random() * 48 - 24;
      let b = random() * 30 - 15;
      N.beginPath();
      N.moveTo(F, b);
      let T = random() * PI * 2;
      for (let V = 0; V < 10; V++) {
        T += random() - 0.5;
        F += Math.cos(T) * random() * 0.23;
        b += Math.sin(T) * random() * 0.23;
        N.lineTo(F, b);
      }
      N.lineWidth = 0.01 + random() * 0.025;
      N.strokeStyle = "rgba(14,14,13,.47)";
      N.stroke();
    }
    N.fillStyle = "#bc9353";
    for (let z of [10.245, 10.405]) N.fillRect(-24, z, 35.6, 0.075);
    for (let z of [18.21, 18.37]) N.fillRect(z, -15, 0.074, 17.65);
    N.fillStyle = "#d0cabc";
    for (let z = 0; z < 9; z++) {
      N.fillRect(12.35, 7.18 + z * 0.72, 2.48, 0.365);
      N.fillRect(15.1 + z * 0.72, 3.65, 0.35, 2.97);
    }
    N.fillRect(11.57, 10.49, 0.24, 3.11);
    N.fillRect(15.02, 2.88, 3.13, 0.25);
    for (let z = 0; z < 10; z++) {
      N.fillRect(-23.66 + z * 3.69, 7.45, 1.12, 0.084);
      N.fillRect(-23.66 + z * 3.69, 13.07, 1.12, 0.084);
    }
    for (let z = 0; z < 7; z++) N.fillRect(21.17, -15 + z * 2.65, 0.08, 1.12);
    for (let z = 0; z < 20300; z++) {
      N.fillStyle = "rgba(32,37,39," + random() * 0.68 + ")";
      N.fillRect(10 + random() * 12, 2 + random() * 12, random() * 0.08, random() * 0.043);
    }
    for (let z of [7.7, 9.39, 11.14, 12.74]) {
      let F = N.createLinearGradient(0, z - 0.37, 0, z + 0.37);
      F.addColorStop(0, "#10151a00");
      F.addColorStop(0.5, "#0c101546");
      F.addColorStop(1, "#10151a00");
      N.fillStyle = F;
      N.fillRect(-24, z - 0.4, 48, 0.8);
    }
  });
  let le = mat(14804460, {
    map: k,
    normalMap: tileMap(images.roadN, 8, 5, false),
    normalScale: new Vector2(0.21, 0.21),
    roughnessMap: tileMap(images.roadR, 8, 5, false),
    roughness: 0.62,
    metalness: 0.085
  });
  for (let [N, J, O, K] of [[-24, 15, 7, 13.6], [15, 21.6, -15, 13.6]]) {
    let z = new PlaneGeometry(J - N, K - O);
    z.rotateX(-PI / 2);
    z.translate((N + J) / 2, 0, (O + K) / 2);
    let {
      position: F,
      uv: b
    } = z.attributes;
    for (let T = 0; T < F.count; T++) b.setXY(T, (F.getX(T) + 24) / 48, 1 - (F.getZ(T) + 15) / 30);
    root.add(new Mesh(z, le));
  }
  let waterShader = {
    ...Reflector.ReflectorShader,
    vertexShader: `varying vec2 pavement;
` + Reflector.ReflectorShader.vertexShader.replace("void main() {", "void main() { pavement=vec2(position.x,-position.y);"),
    fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform sampler2D rNormal;
    uniform bool sidewalk;
    uniform float rainFilm;
    varying vec4 vUv;
    varying vec2 pavement;
    float hash(vec2 p) {vec3 h=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));h+=dot(h,h.yzx+33.33);return fract((h.x+h.y)*h.z);}
    float noise(vec2 p){vec2 f=fract(p);f=f*f*(3.-2.*f);vec2 i=floor(p);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
    void main(){
      vec2 p=pavement;
      if(sidewalk) {
        if(!((p.x<15.&&p.y<7.)||(p.x>21.6&&(p.y<0.||(p.y>10.4&&p.y<13.6)))))discard;
      } else if(!((p.x<15.&&p.y>7.&&p.y<13.6)||(p.x>=15.&&p.x<21.6&&p.y<=13.6)))discard;
      float wet=noise(p*vec2(1.49,.83))*.45+noise(p*vec2(4.,10.))*.32+noise(p*vec2(19.,41.))*.23;
      vec2 grain=texture2D(rNormal,p*.215).xy*2.-1.;
      vec2 uv=vUv.xy/vUv.w;
      vec2 offset=(vec2(noise(p*vec2(11.,38.)),noise(p*vec2(33.,64.)))-.5)*vec2(.0035,.016);
      uv+=offset*(1.45-wet)+grain*vec2(.004,.014);
      vec3 rgb=texture2D(tDiffuse,uv).rgb*.38;
      rgb+=(texture2D(tDiffuse,uv+vec2(.0009,.005)).rgb+texture2D(tDiffuse,uv-vec2(.0009,.005)).rgb)*.21;
      rgb+=(texture2D(tDiffuse,uv+vec2(-.001,.013)).rgb+texture2D(tDiffuse,uv-vec2(-.001,.013)).rgb)*.1;
      float cosIn=abs(cameraPosition.y)/max(.01,length(cameraPosition-vec3(p.x,0.,p.y)));
      float fresnel=.035+.965*pow(1.-min(1.,cosIn),5.);
      float mask=smoothstep(.19,.82,wet);
      float coverage=sidewalk?.14+mask*.18:min(.76,.10+.15*fresnel+.48*mask);
      gl_FragColor=vec4(rgb*(sidewalk?1.38:1.74),min(.81,coverage*rainFilm));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  };
  let roadReflection = new Reflector(new PlaneGeometry(48, 30), {
    textureWidth: 1100,
    textureHeight: 760,
    multisample: 0,
    clipBias: 5e-4,
    shader: waterShader
  });
  roadReflection.material.uniforms.rNormal = {
    value: tileMap(images.roadN, 1, 1, false)
  };
  roadReflection.material.uniforms.sidewalk = {
    value: false
  };
  roadReflection.material.uniforms.rainFilm = {
    value: 1
  };
  let wetMaterial = new ShaderMaterial({
    uniforms: {
      ...roadReflection.material.uniforms,
      sidewalk: {
        value: true
      }
    },
    vertexShader: waterShader.vertexShader,
    fragmentShader: waterShader.fragmentShader,
    transparent: true,
    depthWrite: false
  });
  let wetSidewalk = new Mesh(new PlaneGeometry(48, 30), wetMaterial);
  wetSidewalk.position.set(0, 0.148, 0);
  wetSidewalk.rotation.x = -PI / 2;
  wetSidewalk.renderOrder = -2;
  wetSidewalk.userData.noBatch = true;
  let drawReflection = roadReflection.onBeforeRender;
  roadReflection.onBeforeRender = function (...N) {
    wetSidewalk.visible = false;
    drawReflection.apply(this, N);
    wetSidewalk.visible = true;
  };
  root.add(wetSidewalk);
  roadReflection.userData.sidewalkWet = wetSidewalk;
  roadReflection.position.y = 0.009;
  roadReflection.rotation.x = -PI / 2;
  roadReflection.material.transparent = true;
  roadReflection.material.depthWrite = false;
  roadReflection.renderOrder = -3;
  root.add(roadReflection);
  for (let [N, J] of [[-8.7, 11.4], [20.5, 1.15], [5, 9], [-19, 8.5], [17, -8]]) {
    cyl(N, 0.014, J, 0.445, 0.446, 0.026, A, 28);
    cyl(N, 0.031, J, 0.398, 0.398, 0.012, 2303530, 28);
    for (let O = -4; O <= 4; O++) box(N, 0.04, J + O * 0.072, 0.7 * Math.sqrt(1 - O * O / 23), 0.015, 0.023, 4737350);
  }
  for (let N of [-18.4, -4.5, 9.5]) {
    box(N, 0.013, 7.19, 0.92, 0.018, 0.29, 1118742);
    for (let J = -5; J <= 5; J++) box(N + J * 0.074, 0.03, 7.19, 0.021, 0.012, 0.28, A);
  }
  let Me = 6.9 / 40;
  let Ce = 9.96 / 40;
  let be = mat(11970449, {
    map: tileMap(images.concrete, 1, 0.17),
    roughness: 0.65
  });
  let de = mat(12431776, {
    metalness: 0.48,
    roughness: 0.32
  });
  let Le = paintMap(512, 512, (N, J, O) => {
    N.fillStyle = "#49494a";
    N.fillRect(0, 0, J, O);
    for (let K = 0; K < 16; K++) for (let z = -1; z < 8; z++) {
      let F = 158 + random() * 30;
      N.fillStyle = "rgb(" + F + "," + (F - 5) + "," + (F - 17) + ")";
      N.fillRect(z * 64 + K % 2 * 32 + 1, K * 32 + 1, 62, 30);
    }
  });
  Le.wrapS = Le.wrapT = RepeatWrapping;
  Le.repeat.set(4.38, 2.98);
  let ve = mat(12039339, {
    map: Le,
    bumpMap: Le,
    bumpScale: 0.024,
    roughness: 0.32
  });
  box(21.599, -3.34, 4.31, 0.124, 6.84, 8.62, ve);
  box(21.6, -1.14, 4.32, 0.161, 0.135, 8.6, g);
  box(21.6, -1.34, 4.32, 0.158, 0.042, 8.6, g);
  for (let N = 0; N < 40; N++) {
    let J = (N + 0.5) * Ce;
    let O = 0.14 - (N + 1) * Me;
    let K = O + 6.84;
    if (box(22.81, O - K * 0.5, J, 2.32, K, Ce + 0.001, be), box(22.81, O + 0.004, J + 0.46 * Ce, 2.32, 0.019, 0.032, de), N % 4 === 0) for (let z of [21.8, 23.83]) cyl(z, O + 0.454, J, 0.027, 0.027, 0.921, A, 10);
    box(23.94, O + 0.044, J, 0.128, 0.105, Ce + 0.002, concrete);
  }
  for (let N of [21.8, 23.83]) {
    rod([N, 0.967, 0.034], [N, -5.871, 9.9], 0.042, de, 12);
    rod([N, 0.552, 0.034], [N, -6.286, 9.9], 0.022, A, 8);
    cyl(N, -6.316, 9.891, 0.03, 0.032, 0.904, A);
  }
  box(23.97, -7.71, 9.3, 0.19, 1.94, 4.36, concrete);
  box(23.94, -6.37, 10.71, 0.123, 0.81, 1.64, concrete);
  box(22.84, -6.37, 11.46, 2.14, 0.81, 0.143, concrete);
  rod([21.824, -5.781, 11.43], [23.944, -5.781, 11.43], 0.042, A);
  for (let N of [21.85, 22.86, 23.93]) cyl(N, -5.88, 11.44, 0.028, 0.032, 0.216, A, 8);
  for (let N of [21.66, 23.94]) {
    for (let J = 0; J <= 16; J++) box(N, 0.634, 0.16 + J * 0.21, 0.042, 1.01, 0.042, g);
    for (let J of [0.24, 1.07, 1.22]) box(N, J, 1.8, 0.09, 0.083, 3.54, g);
    for (let J of [0.14, 3.5]) {
      if (cyl(N, 0.95, J, 0.071, 0.1, 1.8, g), cyl(N, 0.22, J, 0.135, 0.16, 0.3, g), J === 3.5) continue;
      cyl(N, 1.78, J, 0.176, 0.121, 0.18, g);
      cyl(N, 1.91, J, 0.196, 0.176, 0.14, lit(1683568, 1.3));
      let O = new Mesh(new SphereGeometry(0.188, 14, 10), lit(15466440, 2.7));
      O.position.set(N, 2.016, J);
      root.add(O);
      glow(N, 2.03, J, 9437121, 1.52, 0.42);
    }
  }
  let v = paintMap(512, 112, (N, J, O) => {
    N.fillStyle = "#0d1517";
    N.fillRect(0, 0, J, O);
    N.fillStyle = "#ece8de";
    N.fillRect(11, 10, 490, 4);
    N.font = "bold 50px Arial";
    N.fillText(kit.signs.station, 19, 76, 375);
    N.fillStyle = kit.signs.paint;
    N.beginPath();
    N.arc(454, 61, 35, 0, 2 * PI);
    N.fill();
    N.fillStyle = kit.signs.ink;
    N.font = "bold 49px Arial";
    N.textAlign = "center";
    N.fillText(kit.signs.route, 454, 78);
  });
  let U = new Mesh(new PlaneGeometry(2.1, 0.48), new MeshBasicMaterial({
    map: v,
    side: DoubleSide
  }));
  U.position.set(21.599, 0.844, 1.8);
  U.rotation.y = -PI / 2;
  root.add(U);
  let ee = new PointLight(16768422, 24, 8.1, 2);
  ee.position.set(22.89, -1.42, 5.47);
  root.add(ee);
  for (let N = 0; N < 2; N++) {
    let J = 2.72 + 2.86 * N;
    rod([21.715, 1.34 - J * 0.69, J], [21.715, 1.34 - (J + 2.26) * 0.69, J + 2.26], 0.045, lit(16768172, 4.4));
  }
  return roadReflection;
}
export { buildFoundations }
