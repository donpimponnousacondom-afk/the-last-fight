// Street furniture, timed signals, shop lighting, tree canopies and street steam.
// Spring Street After Dark · See THIRD_PARTY.md.
import {AdditiveBlending,BufferGeometry,Color,DoubleSide,Euler,Float32BufferAttribute,Mesh,MeshBasicMaterial,MeshStandardMaterial,NormalBlending,PlaneGeometry,PointLight,Sprite,SpriteMaterial,TorusGeometry,Vector3} from 'three'
import {paintMap,seededRandom} from './construction.js'

let PI = Math.PI;
let TAU = PI * 2;
/** @param {import('./stage').StreetJoint} [joint] */
function buildStreet(kit, joint) {
  let {
    root: root,
    box: box,
    cyl: cyl,
    mat: mat,
    rod: rod,
    lit: lit,
    glow: glow
  } = kit;
  let random = seededRandom(236);

  let h = mat(5525586, {
    roughness: 0.56,
    metalness: 0.51
  });
  let f = mat(1711905);
  let d = mat(8550506, {
    metalness: 0.35,
    roughness: 0.42
  });
  let u = mat(13732386);
  let m = mat(2376764);
  let pointLight = (v, U, ee, N, J, O = 10) => {
    let K = new PointLight(N, J, O, 2);
    K.position.set(v, U, ee);
    root.add(K);
    return K;
  };
  let p = lit(16767644, 4.8);
  let y = paintMap(128, 128, (v, U, ee) => {
    let N = v.createRadialGradient(64, 64, 0, 64, 64, 64);
    N.addColorStop(0, "#fff");
    N.addColorStop(0.44, "#ffffff8a");
    N.addColorStop(1, "#ffffff00");
    v.fillStyle = N;
    v.fillRect(0, 0, 128, 128);
  });
  function pool(v, U, ee, N, J, O, K, z = true) {
    let F = new Mesh(new PlaneGeometry(N, J), new MeshBasicMaterial({
      map: y,
      color: O,
      transparent: true,
      depthWrite: false,
      blending: z ? AdditiveBlending : NormalBlending,
      opacity: K,
      toneMapped: false
    }));
    F.position.set(v, U, ee);
    F.rotation.x = -PI / 2;
    root.add(F);
  }
  function lamp(v, U, ee, N, J) {
    const begin=root.children.length;
    cyl(v, 3.53, U, 0.056, 0.101, 6.8, h, 12);
    cyl(v, 0.52, U, 0.141, 0.196, 0.77, h, 8);
    cyl(v, 0.195, U, 0.214, 0.228, 0.115, f, 8);
    for (let F of [0.82, 0.97, 3.1, 5.98, 6.88]) cyl(v, F, U, 0.117, 0.119, 0.11, d, 12);
    let O = [v, 6.21, U];
    for (let F = 1; F <= 6; F++) {
      let b = F / 6;
      let T = [v + ee * b, 6.21 + 1.05 * (1 - (1 - b) ** 2), U + N * b];
      rod(O, T, 0.055, h, 8);
      O = T;
    }
    rod([v, 6.85, U], [v + ee * 0.7, 7.17, U + N * 0.7], 0.027, h, 8);
    let K = v + ee;
    let z = U + N;
    box(K, 7.23, z, ee ? 0.86 : 0.42, 0.159, ee ? 0.42 : 0.86, h);
    box(K, 7.13, z, ee ? 0.68 : 0.36, 0.076, ee ? 0.36 : 0.68, p);
    glow(K, 7.025, z, 16758375, 3.8, 0.52);
    glow(K, 7.01, z, 16766110, 1.1, 0.64);
    if (J) {
      pointLight(K, 6.9, z, 16758373, 53, 13.7);
    }
    pool(K, 0.023, z, 7.7, 5.3, 16755802, 0.116);
    if(joint)joint("lamp",v,U,root,begin);
  }
  lamp(-18.8, 6.58, 0, 2.06, true);
  lamp(-3.48, 6.57, 0, 2.2, true);
  lamp(10.07, 6.58, 0, 2.09, true);
  lamp(14.59, -8, 2.18, 0, true);
  pointLight(9.63, 2.54, 4.96, 16753485, 22, 8);
  pointLight(-10.38, 2.32, 4.73, 16758129, 12, 7);
  for (let [v, U] of [[-20.3, 5], [-14.8, 5], [-8.1, 4.3], [-3.1, 4.6], [2.5, 5.4], [8.8, 6.7]]) pool(v, 0.151, 4.15, U, 4.8, 16755796, 0.24);
  function sign(v, U, ee, N, J, O, K, z = "#145442", F = "#f8f3e1") {
    let b = paintMap(512, 128, (V, Z, Ee) => {
      V.fillStyle = z;
      V.fillRect(0, 0, Z, Ee);
      V.strokeStyle = F;
      V.lineWidth = 4;
      V.strokeRect(6, 6, Z - 12, Ee - 12);
      V.font = "bold 85px Arial";
      V.fillStyle = F;
      V.textAlign = "center";
      V.fillText(v, Z / 2, 94, 472);
    });
    let T = new Mesh(new PlaneGeometry(J, O), new MeshBasicMaterial({
      map: b,
      side: DoubleSide
    }));
    T.position.set(U, ee, N);
    T.rotation.y = K;
    root.add(T);
  }
  let signals = [];
  function signal(v, U, ee, N, J) {
    let O = (V, Z) => [v + Math.cos(N) * V + Math.sin(N) * Z, ee - Math.sin(N) * V + Math.cos(N) * Z];
    let [K, z] = O(0, 0);
    box(K, U, z, 0.49, 1.337, 0.33, u, 0, N);
    let [F, b] = O(0, 0.18);
    box(F, U, b, 0.437, 1.26, 0.052, f, 0, N);
    let T = [];
    for (let V = 0; V < 3; V++) {
      let Z = U + 0.403 - V * 0.403;
      let [Ee, Ae] = O(0, 0.246);
      let _ = box(Ee, Z + 0.161, Ae, 0.36, 0.061, 0.292, f, 0, N);
      let H = lit([16718347, 16752904, 1900425][V], 3.6);
      let ie = cyl(Ee, Z, Ae, 0.15, 0.147, 0.083, H, 15, PI / 2, 0, 0);
      ie.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(Math.sin(N), 0, Math.cos(N)));
      ie.userData.noBatch = true;
      let [ne, x] = O(0, 0.33);
      let M = glow(ne, Z, x, [16721938, 16757792, 589721][V], 1.8, 0.5);
      T.push({
        lens: ie,
        halo: M,
        on: H.color.clone()
      });
    }
    signals.push({
      bulbs: T,
      side: J
    });
  }
  const signalStart=root.children.length;
  cyl(14.53, 3.2, 6.37, 0.081, 0.122, 6.15, h);
  cyl(14.53, 0.36, 6.37, 0.18, 0.238, 0.55, h);
  rod([14.53, 6.2, 6.37], [19.77, 6.2, 6.37], 0.065, h, 10);
  rod([14.53, 5.49, 6.37], [17.68, 6.19, 6.37], 0.04, h, 9);
  rod([14.53, 6.18, 6.37], [14.53, 6.18, 11.65], 0.06, h, 9);
  rod([14.53, 5.54, 6.37], [14.53, 6.18, 9.5], 0.032, h, 9);
  for (let [v, U, ee, N] of [[19.64, 6.37, 0, 1], [14.53, 11.61, -PI / 2, 0], [14.53, 8.65, PI / 2, 0], [16.63, 6.37, PI, 1]]) {
    rod([v, 6.2, U], [v, 5.84, U], 0.047, h);
    signal(v, 5.2, U, ee, N);
  }
  sign(kit.signs.street, 14.51, 3.71, 6.53, 1.77, 0.446, 0);
  sign(kit.signs.cross, 14.67, 4.21, 6.36, 2.05, 0.46, PI / 2);
  if(joint)joint("signal",14.53,6.37,root,signalStart);
  let R = new Color(1774866);
  function updateSignals(v) {
    let U = v % 24;
    for (let {
      bulbs: ee,
      side: N
    } of signals) {
      let J = (U + N * 12) % 24;
      let O = J < 10 ? 2 : J < 12 ? 1 : 0;
      ee.forEach(({
        lens: K,
        halo: z,
        on: F
      }, b) => {
        K.material.color.copy(b === O ? F : R);
        z.visible = b === O;
      });
    }
  }
  for (let [v, U] of [[-13.35, 6.55], [5.46, 6.55], [14.47, -1.87], [-22.9, 5.77]]) {
    cyl(v, 0.568, U, 0.327, 0.252, 0.868, m, 14);
    cyl(v, 1.01, U, 0.342, 0.343, 0.068, f);
    cyl(v, 1.053, U, 0.279, 0.279, 0.023, 1118994);
    for (let ee = 0; ee < 13; ee++) {
      let N = TAU * ee / 13;
      rod([v + Math.cos(N) * 0.26, 0.23, U + Math.sin(N) * 0.26], [v + Math.cos(N) * 0.333, 0.98, U + Math.sin(N) * 0.333], 0.016, h);
    }
  }
  for (let v of [-15.08, 8.76]) {
    cyl(v, 0.47, 6.36, 0.11, 0.143, 0.63, 9975340);
    cyl(v, 0.844, 6.36, 0.064, 0.175, 0.172, 9909544);
    cyl(v, 0.772, 6.36, 0.176, 0.176, 0.07, f);
    rod([v - 0.204, 0.581, 6.36], [v + 0.204, 0.581, 6.36], 0.076, d, 9);
  }
  for (let v of [-5.1, 3.94]) {
    for (let N of [v - 0.536, v + 0.536]) {
      let J = new Mesh(new TorusGeometry(0.335, 0.027, 6, 28), f);
      J.position.set(N, 0.49, 6.41);
      root.add(J);
      for (let O = 0; O < 6; O++) rod([N, 0.49, 6.41], [N + 0.32 * Math.cos(O * PI / 3), 0.49 + 0.32 * Math.sin(O * PI / 3), 6.41], 0.007, d, 4);
    }
    let ee = [[-0.536, 0.49], [-0.21, 0.946], [0, 0.51], [-0.536, 0.49], [-0.212, 0.946], [0.324, 0.91], [0, 0.51], [0.324, 0.91], [0.536, 0.49]];
    for (let N = 1; N < ee.length; N++) rod([v + ee[N - 1][0], ee[N - 1][1], 6.41], [v + ee[N][0], ee[N][1], 6.41], 0.023, 9716777, 7);
    box(v - 0.214, 0.99, 6.41, 0.224, 0.06, 0.11, f);
    rod([v + 0.31, 1.083, 6.41 - 0.21], [v + 0.31, 1.083, 6.41 + 0.21], 0.024, d);
    rod([v + 0.31, 1.08, 6.41], [v + 0.324, 0.9, 6.41], 0.029, f);
  }
  let G = mat(2507619);
  for (let v of [-1.93, 7.55]) {
    box(v, 0.693, 6.57, 0.64, 0.905, 0.54, G);
    cyl(v, 1.14, 6.57, 0.269, 0.269, 0.64, G, 15, 0, 0, PI / 2);
    box(v, 1.11, 6.854, 0.51, 0.087, 0.035, f);
    box(v, 0.85, 6.855, 0.269, 0.123, 0.027, 12830664);
    for (let U of [-1, 1]) box(v + U * 0.24, 0.242, 6.57, 0.07, 0.194, 0.47, G);
  }
  let P = paintMap(128, 128, (v, U, ee) => {
    for (let N = 0; N < 53; N++) {
      let J = random() * TAU;
      let O = Math.sqrt(random()) * 52;
      let K = 64 + Math.cos(J) * O;
      let z = 64 + Math.sin(J) * O;
      v.save();
      v.translate(K, z);
      v.rotate(random() * TAU);
      v.fillStyle = "rgba(255,255,255,1)";
      v.beginPath();
      v.moveTo(-3 - random() * 4, 0);
      v.quadraticCurveTo(0, -3 - random() * 6, 6 + random() * 4, 0);
      v.quadraticCurveTo(0, 3 + random() * 6, -7, 0);
      v.fill();
      v.restore();
    }
  });
  let W = new MeshStandardMaterial({
    map: P,
    alphaTest: 0.21,
    alphaToCoverage: true,
    roughness: 0.86,
    side: DoubleSide,
    vertexColors: true
  });
  let Q = [];
  let re = [];
  let k = [];
  let le = [];
  let oe = [];
  let me = new Vector3();
  let Fe = new Euler();
  let se = new Color();
  function leaf(v, U, ee, N, J, O) {
    let K = Q.length / 3;
    Fe.set(-random() * PI, random() * PI, random() * TAU);
    se.set(O).multiplyScalar(J);
    for (let [z, F] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      me.set((z - 0.5) * N, (F - 0.5) * N, 0).applyEuler(Fe);
      Q.push(v + me.x, U + me.y, ee + me.z);
      re.push(me.x * 0.46, 0.78, me.z * 0.46);
      le.push(se.r, se.g, se.b);
      k.push(z, F);
    }
    oe.push(K, K + 1, K + 2, K + 2, K + 3, K);
  }
  function tree(v, U, ee) {
    box(v, 0.152, U, 1.14, 0.026, 0.91, 2827553);
    pool(v, 0.157, U, 2.7, 1.72, 1051915, 0.63, false);
    for (let J = 0; J < 12; J++) box(v - 0.511 + J * 0.092, 0.175, U, 0.036, 0.028, 0.887, Ce);
    cyl(v, 1.44 * ee, U, 0.096 * ee, 0.169 * ee, 2.73 * ee, 4470315, 9);
    for (let J = 0; J < 9; J++) {
      let O = J * 2.4 + random() * 0.22;
      let K = (J === 8 ? 0.1 : 1) * ee * (0.86 + random() * 0.63);
      let z = v + K * Math.cos(O);
      let F = U + K * Math.sin(O);
      let b = (J === 8 ? 6.25 : 3.6 + random() * 1.94) * ee;
      let T = [v + (z - v) * 0.47, b * 0.68, U + (F - U) * 0.43];
      rod([v, (1.71 + random() * 0.82) * ee, U], T, 0.067 * ee, 4470315);
      rod(T, [z, b, F], 0.044 * ee, 4470315);
      for (let V = 0; V < 4; V++) {
        let Z = z + (random() - 0.5) * 1.6 * ee;
        let Ee = F + (random() - 0.5) * 1.51 * ee;
        let Ae = b + (random() - 0.28) * 1.64 * ee;
        rod(T, [Z, Ae, Ee], 0.021 * ee, 4470315, 5);
        for (let _ = 0; _ < 10; _++) {
          let H = Z + (random() - 0.5) * 1.38 * ee;
          let ie = Ee + (random() - 0.5) * 1.24 * ee;
          let ne = Ae + (random() - 0.5) * 1.25 * ee;
          leaf(H, ne, ie, (0.78 + random() * 0.89) * ee, (0.5 + random() * 0.77) * (0.61 + (ne - b) * 0.18 + 0.29), [8095789, 4281127, 5792809, 10121520, 3364654, 8021025][Math.floor(random() * 6)]);
        }
      }
    }
  }
  let Ce = mat(5262147);
  let trees = [[-21.39, 6.16, 1.02], [-16.24, 6.4, 0.83], [-9.19, 6.23, 1.02], [0.82, 6.19, 0.91], [14.46, -4.89, 0.91], [14.46, -11.57, 1.1]];
  trees.push([-22.96, -9.42, 0.8], [-12.17, -14.04, 0.79], [6.59, -14.03, 0.91]);
  for(const [x,z,scale] of trees) {
    if(!joint||x!==.82){
      tree(x,z,scale);
      continue;
    }
    // Reserve the one foreground crown for the bus impact. Use the same
    // random stream and the same individual leaves as the intact street.
    const save=[Q,re,k,le,oe], start=root.children.length;
    Q=[];re=[];k=[];le=[];oe=[];
    tree(x,z,scale);
    const canopy=new BufferGeometry();
    canopy.setIndex(oe);
    for(const [key,values,size] of [["position",Q,3],["normal",re,3],["uv",k,2],["color",le,3]]) canopy.setAttribute(key,new Float32BufferAttribute(values,size));
    root.add(new Mesh(canopy,W));
    joint("tree",x,z,root,start+14);
    [Q,re,k,le,oe]=save;
  }
  let foliage = new BufferGeometry();
  foliage.setIndex(oe);
  for (let [v, U, ee] of [["position", Q, 3], ["normal", re, 3], ["uv", k, 2], ["color", le, 3]]) foliage.setAttribute(v, new Float32BufferAttribute(U, ee));
  if (Q.length) {
    root.add(new Mesh(foliage, W));
  }
  let steamMap = paintMap(128, 128, (v, U, ee) => {
    for (let N = 0; N < 280; N++) {
      let J = random() * TAU;
      let O = Math.pow(random(), 1.55) * 51;
      let K = 64 + Math.cos(J) * O;
      let z = 64 + Math.sin(J) * O;
      let F = v.createRadialGradient(K, z, 0, K, z, random() * 15 + 3);
      F.addColorStop(0, "rgba(255,255,255,.25)");
      F.addColorStop(1, "rgba(255,255,255,0)");
      v.fillStyle = F;
      v.fillRect(0, 0, U, ee);
    }
  });
  let steam = [];
  for (let v = 0; v < (14); v++) {
    let U = new Sprite(new SpriteMaterial({
      map: steamMap,
      transparent: true,
      opacity: 0.065,
      depthWrite: false,
      color: 12960956,
      blending: AdditiveBlending
    }));
    root.add(U);
    steam.push(U);
  }
  return v => {
    updateSignals(v);
    steam.forEach((U, ee) => {
      let N = (v * 0.193 + ee / 14) % 1;
      let J = ee * 31.7;
      U.position.set(20.5 + N * (0.53 * Math.cos(J + v * 0.56) + 0.66), 0.16 + N * 4.15, 1.15 + Math.sin(J + v * 0.74) * N * 0.35);
      U.scale.set(1.1 + N * 2.05, 1.97 + 2.9 * N, 1);
      U.material.rotation = v * 0.14 + J;
      U.material.opacity = 0.088 * Math.sin(PI * N) ** 0.73;
    });
  };
}
export { buildStreet }
