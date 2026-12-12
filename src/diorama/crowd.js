// Instanced pedestrian bodies, clothes, backpacks and props, with individually deformed sleeves.
// Spring Street After Dark · See THIRD_PARTY.md.
import {BoxGeometry,BufferAttribute,BufferGeometry,Color,DoubleSide,DynamicDrawUsage,Float32BufferAttribute,Matrix4,Mesh,MeshBasicMaterial,MeshStandardMaterial,Object3D,PlaneGeometry,SphereGeometry,Vector3} from 'three'
import {PI,TAU,clamp,createInstances,streetEdges,updateInstances} from './construction.js'
import {pedestrianRoutes} from './paths.js'

function bodyProfile(i, e = 12) {
  let t = [];
  let n = [];
  for (let r = 0; r < i.length; r++) {
    let [o, a, l, c = 0] = i[r];
    for (let h = 0; h < e; h++) {
      let f = TAU * h / e;
      if (t.push(a * Math.cos(f) + c, o, l * Math.sin(f)), r === 0) continue;
      let d = r * e + h;
      let u = r * e + (h + 1) % e;
      n.push(d - e, d, u, d - e, u, u - e);
    }
  }
  let s = new BufferGeometry();
  s.setIndex(n);
  s.setAttribute("position", new Float32BufferAttribute(t, 3));
  s.computeVertexNormals();
  return s;
}
function createSleeves(kit, people) {
  let profile = [[-0.25, 0.008], [-0.2, 0.047], [-0.105, 0.072], [0, 0.082], [0.21, 0.086], [0.58, 0.08], [0.76, 0.071], [0.83, 0.076], [0.93, 0.07], [1, 0.072], [1.12, 0.065], [1.26, 0.072], [1.44, 0.066], [1.7, 0.058], [1.79, 0.061], [1.84, 0.056], [1.88, 0.057], [1.9, 0.048], [1.91, 0.008]];
  let sides = 10;
  let count = people.length * 2 * profile.length * sides;
  let positions = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
  let normals = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
  let colors = new BufferAttribute(new Float32Array(count * 3), 3);
  let l = [];
  let geometry = new BufferGeometry();
  for (let S = 0; S < people.length * 2; S++) {
    let R = S * profile.length * sides;
    let E = new Color(people[S >> 1].coat);
    for (let G = 0; G < profile.length; G++) for (let P = 0; P < sides; P++) {
      let W = R + G * sides + P;
      let Q = R + G * sides + (P + 1) % sides;
      let re = G > 15 ? 0.84 : G === 8 ? 0.81 : 1;
      colors.setXYZ(W, E.r * re, E.g * re, E.b * re);
      if (G) {
        l.push(W - sides, W, Q, W - sides, Q, Q - sides);
      }
    }
  }
  geometry.setIndex(l);
  geometry.setAttribute("color", colors);
  geometry.setAttribute("position", positions);
  geometry.setAttribute("normal", normals);
  let material = new MeshStandardMaterial({
    roughness: 0.84,
    vertexColors: true,
    side: DoubleSide,
    clippingPlanes: streetEdges
  });
  let mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.userData.noBatch = true;
  kit.root.add(mesh);
  let d = new Vector3();
  let u = new Vector3();
  let m = new Vector3();
  let B = new Vector3();
  let p = new Vector3();
  let y = new Vector3();
  let A = new Vector3();
  let g = new Vector3(0, 0, 1);
  let C = new Vector3();
  let D = Array.from({
    length: sides
  }, (S, R) => [Math.cos(R * TAU / sides), Math.sin(R * TAU / sides)]);
  const writeArm = function (R, E, G, P, W, Q, re, k, le, oe, me) {
    d.set(Q - G, re - P, k - W);
    u.set(le - Q, oe - re, me - k);
    let Fe = R * profile.length * sides;
    for (let [se, ae] of profile) {
      let Me = clamp((se - 0.68) / 0.64, 0, 1);
      let Ce = 0.32 * Me * Me;
      A.copy(d).lerp(u, Me).normalize();
      B.set(G, P, W).addScaledVector(d, se - Ce).addScaledVector(u, Ce + Math.max(0, se - 1.32));
      if (se > 1.32) {
        B.addScaledVector(d, 1.32 - se);
      }
      p.crossVectors(A, g).normalize();
      y.crossVectors(p, A).normalize();
      for (let [be, de] of D) {
        m.copy(p).multiplyScalar(be).addScaledVector(y, de);
        C.copy(B).addScaledVector(m, ae).applyMatrix4(E);
        m.transformDirection(E);
        positions.setXYZ(Fe, C.x, C.y, C.z);
        normals.setXYZ(Fe, m.x, m.y, m.z);
        Fe++;
      }
    }
    if (R === people.length * 2 - 1) {
      positions.needsUpdate = true;
      normals.needsUpdate = true;
    }
  };
  writeArm.mesh = mesh;
  return writeArm;
}
function hairGeometry() {
  let i = bodyProfile([[-0.106, 0.117, 0.1], [-0.057, 0.122, 0.107], [0.011, 0.122, 0.107], [0.073, 0.119, 0.108], [0.121, 0.096, 0.096], [0.149, 0.053, 0.067], [0.156, 0, 0]], 18);
  let e = i.attributes.position;
  for (let t = 0; t < e.count; t++) {
    let n = e.getX(t);
    let s = e.getZ(t);
    let r = e.getY(t);
    let o = 0.158 * clamp((n + 0.094) / 0.176, 0, 1);
    e.setXYZ(t, n - 0.012 + s * 0.029, r + o * clamp((0.142 - r) / 0.24, 0, 1) + 0.006 * Math.sin(t * 3.73), s);
  }
  i.computeVertexNormals();
  return i;
}
function buildCrowd(kit, contactShadow) {
  let fabric = new MeshStandardMaterial({
    color: 16777215,
    roughness: 0.86,
    clippingPlanes: streetEdges
  });
  let screen = new MeshBasicMaterial({
    color: 13956095,
    clippingPlanes: streetEdges
  });
  let spheres = createInstances(kit, new SphereGeometry(1, 10, 7), fabric, 1350);
  let boxes = createInstances(kit, new BoxGeometry(1, 1, 1), fabric, 380);
  let limbs = createInstances(kit, bodyProfile([[-0.5, 0.84, 0.84], [-0.414, 1, 1], [-0.22, 1.018, 1.018], [0.03, 0.89, 0.89], [0.16, 0.872, 0.872], [0.205, 0.932, 0.932], [0.245, 0.85, 0.85], [0.43, 0.785, 0.785], [0.5, 0.76, 0.76]], 8), fabric, 620);
  let bodies = createInstances(kit, bodyProfile([[-0.057, 0, 0], [-0.054, 0.157, 0.205], [-0.02, 0.165, 0.211], [0.062, 0.154, 0.198, 0.008], [0.162, 0.138, 0.179, 0.018], [0.219, 0.143, 0.183, 0.018], [0.326, 0.152, 0.205, 0.018], [0.412, 0.138, 0.227, 0.023], [0.474, 0.122, 0.216, 0.022], [0.511, 0.102, 0.148, 0.022], [0.529, 0.076, 0.089, 0.02], [0.528, 0, 0]]), fabric, 80);
  let heads = createInstances(kit, bodyProfile([[-0.123, 0.011, 0.023, 0.054], [-0.111, 0.04, 0.047, 0.041], [-0.09, 0.066, 0.066, 0.025], [-0.063, 0.084, 0.078, 0.014], [-0.023, 0.093, 0.089, 0.009], [-0.001, 0.096, 0.092, 0.007], [0.018, 0.093, 0.091, 0.004], [0.038, 0.101, 0.093, 0.002], [0.072, 0.101, 0.094, -0.003], [0.112, 0.084, 0.076, -0.009], [0.134, 0.048, 0.06, -0.011], [0.138, 0, 0]], 18), fabric, 80);
  let hair = createInstances(kit, hairGeometry(), fabric, 80);
  let shoes = createInstances(kit, bodyProfile([[-0.086, 0, 0, 0.048], [-0.086, 0.137, 0.062, 0.051], [-0.069, 0.143, 0.067, 0.051], [-0.042, 0.143, 0.066, 0.051], [-0.016, 0.125, 0.062, 0.04], [0.032, 0.081, 0.057, 0.004], [0.043, 0, 0]]), fabric, 100);
  let soles = createInstances(kit, bodyProfile([[-0.086, 0, 0, 0.047], [-0.086, 0.139, 0.065, 0.051], [-0.067, 0.144, 0.068, 0.051], [-0.065, 0.14, 0.063, 0.051]]), fabric, 100);
  let phones = createInstances(kit, new BoxGeometry(1, 1, 1), screen, 80);
  let shadows = createInstances(kit, new PlaneGeometry(1, 1), contactShadow, 100);
  let umbrellas = createInstances(kit, new SphereGeometry(1, 10, 4, 0, TAU, 0, PI / 2), fabric, 30);
  let batches = [spheres, boxes, limbs, phones, shadows, umbrellas, bodies, heads, shoes, soles, hair];
  let body = new Object3D();
  let part = new Object3D();
  let pivot = new Object3D();
  let parentMatrix = new Matrix4();
  let transform = new Matrix4();
  let vertical = new Vector3(0, 1, 0);
  let axis = new Vector3();
  let palette = new Map();
  let instance = (Fe, se) => {
    part.updateMatrix();
    transform.multiplyMatrices(body.matrix, part.matrix);
    let ae = Fe.count++;
    (Fe.userData.actors ??= [])[ae] = currentIndex;
    Fe.setMatrixAt(ae, transform);
    if (se !== null) {
      if (!palette.has(se)) {
        palette.set(se, new Color(se));
      }
      Fe.setColorAt(ae, palette.get(se));
    }
  };
  let piece = (Fe, se, ae, Me, Ce, be, de, Le, ve = 0, v = 0, U = 0) => {
    part.position.set(ae, Me, Ce);
    part.scale.set(be, de, Le);
    part.rotation.set(v, U, ve);
    instance(Fe, se);
  };
  let oval = (...Fe) => piece(spheres, ...Fe);
  let segment = (Fe, se, ae, Me, Ce, be, de, Le, ve = 1) => {
    axis.set(Ce - se, be - ae, de - Me);
    let v = axis.length();
    part.position.set((se + Ce) / 2, (ae + be) / 2, (Me + de) / 2);
    part.scale.set(Le, v + 0.02, Le * ve);
    part.quaternion.setFromUnitVectors(vertical, axis.normalize());
    instance(limbs, Fe);
  };
  let coats = [1320506, 9387045, 2830905, 12949864, 3363663, 1580839, 3945541, 8216652, 3031380, 2893874, 8268074, 5133640, 15844764, 2437971, 11499831];
  let hairs = [2563095, 1446672, 5452065, 9729106, 2628888, 1052432, 8618110];
  let skins = [13406568, 10182720, 15449232, 7686193, 12154701, 15312770, 14524795];
  let trousers = [1448736, 2175048, 2634040, 2630179, 4081234, 4407621];
  let people = pedestrianRoutes();
  for (let Fe = 0; Fe < people.length; Fe++) {
    let se = people[Fe];
    se.coat = coats[Fe * 7 % coats.length];
    se.pant = trousers[Fe * 5 % trousers.length];
    se.face = skins[Fe * 5 % skins.length];
    se.hair = hairs[(Fe * 3 + 1) % hairs.length];
    se.umbrella = Fe === 5 || Fe === 13;
    se.pack = Fe % 7 === 0 && !se.flag;
    se.cap = Fe % 5 === 1;
    se.long = Fe % 4 === 3 || Fe % 7 === 4;
    se.scarf = Fe % 3 === 0;
    se.shoe = Fe % 5 === 2 ? 11577757 : 1512986;
  }
  let sleeve = createSleeves(kit, people);
  let currentIndex;
  const paint = (poses,only=-1) => {
    for (let se of batches) se.count = 0;
    for (let se = 0; se < people.length; se++) {
      if (only>=0 && only!==se) continue;
      currentIndex = se;
      let ae = people[se];
      let Fe = poses[se].time;
      let {
        x: Me,
        y: Ce,
        z: be,
        yaw: de,
        phase: Le,
        feet: ve,
        visible
      } = poses[se];
      let v = ae.flag === "seat";
      let U = !!ae.route;
      let ee = ae.flag === "phone" || v && se % 2 === 1;
      let N = U ? -Math.sin(TAU * Le) * 0.022 : Math.sin(1.62 * Fe + se) * 0.009;
      let J = Math.sin(Fe * 2.39 + se) * 0.006;
      let O = ve.reduce((_, H) => Math.min(_, H.fy + Math.sqrt(Math.max(0.24, 0.865 ** 2 - H.fx ** 2 - (Math.abs(H.fz) - 0.092) ** 2))), 1);
      let K = v ? 0.506 : U ? Math.min(O, 0.895 - 0.023 * Math.cos((Le - 0.026) * TAU * 2)) : 0.922;
      let z = U ? 0.094 * Math.cos((Le - 0.031) * TAU) : Math.sin(Fe * 0.72 + se) * 0.021;
      let F = K + 0.486 + J;
      body.position.set(Me, visible ? Ce : -1000, be);
      body.rotation.y = de;
      body.scale.setScalar(ae.scale);
      body.updateMatrix();
      piece(shadows, null, v ? 0.33 : 0, 0.016, 0, 0.94, 0.6, 1, 0, -PI / 2);
      let b = ae.coat;
      let T = ae.face;
      oval(ae.pant, 0, K + 0.012, N, 0.126, 0.118, 0.161);
      let V = v ? -0.145 : ee ? -0.081 : U ? -0.059 : -0.023;
      if (piece(bodies, b, 0, K, N, 0.932 + Math.sin(se * 1.99) * 0.05, 1, 0.912 + 0.081 * Math.cos(se * 1.33), V, 0, z), oval(b, 0.014, F + 0.017, N, 0.105, 0.048, 0.123), se % 3 === 1) oval(b, -0.085, F - 0.041, N, 0.092, 0.121, 0.167);else if (se % 3 === 2) for (let _ of [-1, 1]) piece(boxes, b, 0.139, F - 0.116, N + _ * 0.061, 0.035, 0.195, 0.074, 0.078, _ * 0.386, z);
      if (ae.long && !v && piece(limbs, b, 0, K - 0.028, N, 0.185, 0.328, 0.239, -0.018), se % 3 === 2) for (let _ = 0; _ < 3; _++) oval(2762023, 0.163, K + 0.092 + _ * 0.086, N, 0.009, 0.011, 0.011);else piece(boxes, 2631723, 0.158, K + 0.242, N, 0.009, 0.408, 0.008, 0.029);
      if (ae.pack) {
        oval(3418398, -0.162, F - 0.174, N, 0.103, 0.234, 0.179);
        piece(boxes, 6705726, -0.238, F - 0.224, N, 0.068, 0.166, 0.22);
        for (let _ of [-1, 1]) segment(4076327, -0.019, F + 0.031, N + _ * 0.154, 0.113, F - 0.228, N + _ * 0.124, 0.021);
      }
      if (ae.scarf) {
        oval(se % 2 ? 10832166 : 9601120, 0.019, F + 0.038, N, 0.114, 0.062, 0.139);
        piece(boxes, se % 2 ? 10832166 : 9601120, 0.145, F - 0.091, N + 0.043, 0.038, 0.246, 0.074, 0.01);
      }
      let Z = ee ? 0.108 : v ? 0.135 : U ? 0.079 : 0.054;
      let Ee = F + 0.196 - (ee ? 0.032 : 0);
      let Ae = N + Math.sin(Fe * 0.89 + se) * 0.007;
      segment(T, -V * 0.29, F, N, Z - 0.021, Ee - 0.048, Ae, 0.065);
      parentMatrix.copy(body.matrix);
      pivot.position.set(Z, Ee, Ae);
      pivot.rotation.set(0.028 * Math.sin(Fe * 0.78 + se), ee ? -0.173 : Math.sin(0.78 * Fe + se) * 0.126 + (U ? 0 : 0.108), ee ? -0.42 : v ? -0.198 : -0.092 + 0.052 * Math.sin(Fe * 0.97 + se), "YXZ");
      pivot.scale.set(0.968, 0.997, 0.921 + 0.065 * Math.sin(3.97 * se));
      pivot.updateMatrix();
      body.matrix.multiply(pivot.matrix);
      piece(heads, T, 0, 0, 0, 1, 1, 1);
      piece(hair, ae.hair, 0, 0.001, 0, 1, se % 3 === 1 ? 1.08 : 1, 1);
      oval(T, 0.099, -0.008, 0, 0.018, 0.031, 0.014, -0.234);
      oval(T, 0.11, -0.024, 0, 0.012, 0.01, 0.016);
      for (let _ of [-1, 1]) {
        oval(T, -0.011, -0.004, _ * 0.093, 0.019, 0.034, 0.013);
        oval(4730405, 0.092, 0.009, _ * 0.036, 0.005, 0.005, 0.013);
        oval(ae.hair, 0.092, 0.024, _ * 0.037, 0.005, 0.004, 0.021, 0, _ * 0.122);
        if (se % 6 === 4) {
          oval(4340019, 0.1, 0.011, _ * 0.038, 0.004, 0.021, 0.032);
          segment(4143416, 0.1, 0.021, 0.056 * _, -0.016, 0.018, 0.101 * _, 0.004);
        }
      }
      if (oval(8537653, 0.099, -0.055, 0, 0.004, 0.004, 0.022), ae.long) {
        oval(ae.hair, -0.083, -0.057, 0, 0.061, 0.148, 0.115, 0.176);
        for (let _ of [-1, 1]) oval(ae.hair, -0.039, -0.053, 0.089 * _, 0.052, 0.133, 0.029, 0.262);
      } else {
        if (se % 4 === 2) {
          oval(ae.hair, -0.067, 0.105, 0.009, 0.086, 0.071, 0.091, 0.165);
        }
      }
      if (ae.cap) {
        oval(b, -0.013, 0.101, 0, 0.125, 0.082, 0.115);
        oval(b, 0.084, 0.072, 0, 0.101, 0.012, 0.092, -0.1);
      }
      body.matrix.copy(parentMatrix);
      for (let _ of [-1, 1]) {
        let {
          q: H,
          fx: ie,
          fy: ne,
          fz: x,
          pitch: M,
          yaw: Y
        } = ve[_ < 0 ? 0 : 1];
        let $ = N + _ * 0.087;
        let ze = x - $;
        let Te = ne - K;
        let He = Math.hypot(ie, Te, ze);
        let Be = Math.sqrt(Math.max(1e-4, 0.433 ** 2 - He * He * 0.25));
        let xe = v ? 0.409 : 0.5 * ie - Be * Te / He;
        let Ke = v ? 0.487 : 0.5 * (K + ne) + Be * ie / He;
        let tt = $ + 0.52 * ze;
        segment(ae.pant, 0, K, $, xe, Ke, tt, 0.095, 0.92);
        oval(ae.pant, xe, Ke, tt, 0.08, 0.087, 0.076);
        segment(ae.pant, xe, Ke, tt, ie, ne, x, 0.08, 0.937);
        piece(shoes, ae.shoe, ie, ne, x, 1, 1, 1, M, 0, Y);
        piece(soles, se % 5 === 2 ? 13421759 : 1579289, ie, ne, x, 1, 1, 1, M, 0, Y);
        let $e = U ? -0.193 * Math.cos(TAU * (H - 0.031)) : Math.sin(se + 0.82 * Fe) * 0.013;
        let Se = ee && _ === 1;
        let Re = ae.umbrella && _ === 1;
        let we = !U && !v && !Se && se % 3 === 0 && _ === -1;
        let it = 0.78 * N + _ * 0.211;
        let ce = v ? 0.133 : Se ? 0.098 : $e * 0.513 - 0.038 - V * 0.234;
        let Oe = F - (we ? 0.247 : Se ? 0.251 : 0.277);
        let Ge = Se ? 0.303 : Re ? 0.224 : v ? 0.331 : we ? 0.132 : $e + 0.073;
        let Ue = Se ? F - 0.081 : Re ? F - 0.18 : v ? K + 0.126 : we ? K + 0.068 : F - 0.555 + Math.abs($e) * 0.239;
        let qe = Se ? 0.091 : v ? _ * 0.114 : we ? -0.123 : it;
        if (sleeve(2 * se + (_ === 1 ? 1 : 0), body.matrix, 0.009 - V * 0.405 + _ * z * 0.181, F - 0.044, N + _ * 0.175, ce, Oe, it, Ge, Ue, qe), oval(T, Ge, Ue, qe, 0.036, 0.061, 0.03, Se ? 0.172 : -0.21), oval(T, Ge + 0.021, Ue + 0.008, qe - 0.018 * _, 0.017, 0.032, 0.016, -0.55), Se && (piece(boxes, 1383200, Ge + 0.013, Ue + 0.054, qe, 0.021, 0.133, 0.079, -0.34), piece(phones, null, Ge + 0.003, Ue + 0.06, qe, 0.013, 0.113, 0.062, -0.34)), Re) {
          let We = se === 5 ? 3289404 : 9519915;
          segment(6841704, Ge, Ue - 0.116, qe, 0.036, 2.113, 0, 0.012);
          piece(umbrellas, We, 0.054, 1.881, 0, 0.512, 0.224, 0.512, 0.043);
          oval(2302499, 0.039, 2.128, 0, 0.027, 0.043, 0.027);
        }
        if (_ === -1 && se % 4 === 2 && !ae.pack && !ee && !v) {
          let We = se % 3 ? 10579526 : 4929072;
          piece(boxes, We, Ge, Ue - 0.207, qe - 0.012, 0.303, 0.273, 0.098, 0.02);
          for (let rt of [-1, 1]) segment(We, Ge + rt * 0.09, Ue - 0.082, qe - 0.012, Ge, Ue, qe, 0.012);
        }
      }
    }
    for (let se of batches) updateInstances(se);
  };
  return {
    paint,
    people: people,
    batches: batches,
    sleeves: sleeve.mesh
  };
}
export { buildCrowd }
