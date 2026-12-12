// Vehicle surfaces, glass, reflection maps, brake lamps and wheel geometry.
// Spring Street After Dark · See THIRD_PARTY.md.
import {AdditiveBlending,BoxGeometry,BufferAttribute,BufferGeometry,CanvasTexture,CatmullRomCurve3,Color,CylinderGeometry,DoubleSide,Float32BufferAttribute,LatheGeometry,Mesh,MeshBasicMaterial,MeshPhysicalMaterial,PlaneGeometry,RepeatWrapping,SRGBColorSpace,SphereGeometry,TorusGeometry,TubeGeometry,Vector2,Vector3} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {PI,TAU,clamp,streetEdges} from './construction.js'
import {halfTrack,halfWheelbase,tireRadius} from './paths.js'

function decal(i, e, t) {
  let n = document.createElement("canvas");
  n.width = i;
  n.height = e;
  t(n.getContext("2d"), i, e);
  let s = new CanvasTexture(n);
  s.colorSpace = SRGBColorSpace;
  s.anisotropy = 4;
  return s;
}
function makeHeadlightBeam(i) {
  let e = decal(256, 128, (t, n, s) => {
    let r = 911;
    let o = () => (r = Math.imul(r, 16807) >>> 0) / 4294967296;
    for (let h = 0; h < 1800; h++) {
      let f = o();
      let d = (1 - f) ** 2;
      let u = (o() + o() + o() - 1.5) * (0.18 + 0.39 * f);
      t.globalAlpha = d * (0.045 + 0.27 * o());
      t.fillStyle = i ? "#ff2611" : h % 2 === 0 ? "#ffdb9c" : "#f3f9ff";
      t.fillRect(f * n, (0.5 + u) * s, 1 + (2 + 11 * o()), 0.45 + 1.67 * o());
    }
    t.globalAlpha = 0.48;
    let a = t.createRadialGradient(0, s * 0.5, 0, 0, s * 0.5, n * 0.83);
    a.addColorStop(0, i ? "#ff3726" : "#fff2d8");
    a.addColorStop(1, "rgba(0,0,0,0)");
    t.fillStyle = a;
    t.fillRect(0, 0, n, s);
    t.globalAlpha = 1;
    t.globalCompositeOperation = "destination-in";
    let l = t.createLinearGradient(0, 0, 0, s);
    for (let [h, f] of [[0, 0], [0.24, 1], [0.76, 1], [1, 0]]) l.addColorStop(h, "rgba(0,0,0," + f + ")");
    t.fillStyle = l;
    t.fillRect(0, 0, n, s);
    let c = t.createLinearGradient(0, 0, n, 0);
    c.addColorStop(0, "transparent");
    c.addColorStop(0.12, "black");
    c.addColorStop(0.74, "black");
    c.addColorStop(1, "transparent");
    t.fillStyle = c;
    t.fillRect(0, 0, n, s);
  });
  return new MeshBasicMaterial({
    map: e,
    transparent: true,
    opacity: i ? 0.64 : 0.54,
    depthWrite: false,
    blending: AdditiveBlending,
    clippingPlanes: streetEdges,
    toneMapped: false
  });
}
function makeContactShadow() {
  let i = decal(128, 128, (e, t, n) => {
    let s = e.createRadialGradient(64, 64, 8, 64, 64, 64);
    s.addColorStop(0, "rgba(0,0,0,0.94)");
    s.addColorStop(0.6, "rgba(0,0,0,.81)");
    s.addColorStop(1, "rgba(0,0,0,0)");
    e.fillStyle = s;
    e.fillRect(0, 0, t, n);
  });
  return new MeshBasicMaterial({
    map: i,
    transparent: true,
    depthWrite: false,
    opacity: 0.92,
    clippingPlanes: streetEdges
  });
}
function taxiSign(i) {
  let e = i === "medallion";
  let t = decal(e ? 128 : 256, 128, (n, s, r) => {
    if (e) {
      n.fillStyle = "#191918";
      n.beginPath();
      n.arc(64, 64, 62, 0, TAU);
      n.fill();
      n.fillStyle = "#ffd34d";
      n.font = "900 107px Arial";
      n.textAlign = "center";
      n.fillText("T", 64, 103);
    } else {
      n.fillStyle = "#ffefc5";
      n.fillRect(0, 0, s, r);
      n.fillStyle = "#1e1711";
      n.textAlign = "center";
      n.font = "bold 91px Arial";
      n.fillText("TAXI", 128, 95);
    }
  });
  return new MeshBasicMaterial({
    map: t,
    transparent: e,
    alphaTest: 0.15,
    side: DoubleSide,
    clippingPlanes: streetEdges
  });
}
function sweepProfile(i, e, t) {
  let n = [];
  let s = [];
  let r = e[0].length;
  e.forEach((c, h) => {
    for (let f = 0; f < r; f++) if (n.push(...c[f]), h > 0) {
      let d = (h - 1) * r + f;
      let u = (h - 1) * r + (f + 1) % r;
      s.push(d, u, d + r, d + r, u, u + r);
    }
  });
  let o = (e.length - 1) * r;
  for (let c = 1; c < r - 1; c++) s.push(0, c + 1, c, o, o + c, o + c + 1);
  let a = new BufferGeometry();
  a.setAttribute("position", new Float32BufferAttribute(n, 3));
  a.setIndex(s);
  a.computeVertexNormals();
  let l = new Mesh(a, t);
  i.add(l);
}
function bodyPanels(i, e, t) {
  let n = new CatmullRomCurve3([[-2.352, 0.547, 0.719], [-2.3, 0.714, 0.812], [-2.165, 0.843, 0.895], [-1.926, 0.892, 0.956], [-1.53, 0.941, 0.989], [-0.81, 0.918, 0.969], [0.47, 0.914, 0.94], [1.285, 0.943, 0.911], [1.748, 0.917, 0.868], [2.064, 0.858, 0.787], [2.247, 0.733, 0.72], [2.35, 0.464, 0.617]].map(o => new Vector3(...o)));
  let s = [];
  for (let o of n.getSpacedPoints(80)) s.push(o.x);
  for (let o of [-1, 1]) for (let a = 0; a <= 22; a++) {
    let l = PI * a / 22;
    s.push(o * halfWheelbase + 0.405 * Math.cos(l));
  }
  function r(o) {
    let a = 0;
    let l = 1;
    for (let C = 0; C < 18; C++) {
      let D = (a + l) / 2;
      if (n.getPoint(D).x < o) {
        a = D;
      } else {
        l = D;
      }
    }
    let {
      y: c,
      z: h
    } = n.getPoint((a + l) / 2);
    let f = Math.abs(Math.abs(o) - halfWheelbase);
    let d = Math.sqrt(Math.max(0, 0.405 ** 2 - f * f));
    let m = (f <= 0.405 ? tireRadius + d : Math.max(0.206, 0.3 - (f - 0.405) * 1.85)) + Math.max(0, Math.abs(o) - 1.98) * 0.227;
    if (t) {
      h += 0.047;
    }
    let B = 0.921 + 0.072 * Math.min(1, d * 5);
    let p = 0.019 + 0.029 * clamp((o - 0.61) / 0.88, 0, 1);
    let y = clamp((o - 0.56) / 0.77, 0, 1) * clamp((2.26 - o) / 0.35, 0, 1);
    let A = Math.min(1, d * 4.2);
    let g = [[0.655 * c, m + 0.023], [c * B - 0.022, m], [c * B, m + 0.027], [(0.966 + 0.032 * A) * c, m + (h - m) * 0.29], [0.992 * c, m + (h - m) * 0.55], [c, m + (h - m) * 0.659], [0.992 * c, h - (h - m) * 0.246], [0.966 * c, h - (h - m) * 0.145], [0.928 * c, h - 0.042], [0.866 * c, h - 0.022], [0.79 * c, h - 0.016 + y * 0.021], [0.711 * c, h - 0.003 + y * 0.008], [0.641 * c, h + 0.009 - y * 0.011], [0.455 * c, h + 0.013 + p * 0.41], [0.23 * c, h + 0.013 + p * 0.91]];
    return [...g.map(([C, D]) => [o, D, -C]), [o, h + 0.014 + p, 0], ...g.reverse().map(([C, D]) => [o, D, C])];
  }
  s.sort((o, a) => o - a);
  sweepProfile(i, s.filter((o, a) => !a || o - s[a - 1] > 1e-4).map(r), e);
}
function wheelGeometry() {
  let i = [];
  let e = (s, r) => {
    let o = new Color(r);
    let a = new Float32Array(s.attributes.position.count * 3);
    for (let l = 0; l < s.attributes.position.count; l++) o.toArray(a, l * 3);
    s.setAttribute("color", new BufferAttribute(a, 3));
    i.push(s);
  };
  function t(s, r, o = 32) {
    let a = new LatheGeometry(s.map(([l, c]) => new Vector2(l, c)), o);
    a.rotateX(PI / 2);
    e(a, r);
  }
  t([[0.218, -0.105], [0.292, -0.105], [0.321, -0.094], [0.333, -0.079], [0.336, -0.058], [0.336, -0.031], [0.332, -0.029], [0.332, -0.022], [0.336, -0.021], [0.336, 0.016], [0.332, 0.017], [0.332, 0.024], [0.336, 0.026], [0.336, 0.058], [0.331, 0.084], [0.309, 0.101], [0.29, 0.108], [0.261, 0.111], [0.226, 0.107], [0.215, 0.102]], 1118484);
  t([[0.226, -0.104], [0.228, 0.099], [0.226, 0.113], [0.218, 0.116], [0.207, 0.114], [0.201, 0.095], [0.19, 0.071]], 8884633);
  t([[0.213, 0.052], [0.213, 0.064], [0.054, 0.064], [0.054, 0.05]], 2369067, 24);
  t([[0.171, 0.066], [0.167, 0.071], [0.068, 0.071], [0.068, 0.066]], 6447715, 22);
  t([[0.075, 0.057], [0.07, 0.107], [0.058, 0.123], [0.042, 0.123], [0.039, 0.129], [0, 0.129]], 8884894, 18);
  for (let s = 0; s < 5; s++) {
    let r = s * TAU / 5;
    for (let a of [-1, 1]) {
      let l = new BoxGeometry(0.174, 0.028, 0.027);
      l.rotateY(0.046);
      l.rotateZ(a * 0.175);
      l.translate(0.13, a * 0.024, 0.095);
      l.rotateZ(r);
      e(l, 8423567);
    }
    let o = new CylinderGeometry(0.011, 0.011, 0.013, 6);
    o.rotateX(PI / 2);
    o.translate(0.051, 0, 0.126);
    o.rotateZ(r + 0.11);
    e(o, 4014666);
  }
  let n = mergeGeometries(i);
  for (let s of i) s.dispose();
  return n;
}
function makeCarFactory(kit, contactShadow) {
  let models = {};
  let skyline = decal(512, 128, (W, Q, re) => {
    let k = W.createLinearGradient(0, 0, 0, re);
    k.addColorStop(0, "#354363");
    k.addColorStop(0.47, "#8e9fb3");
    k.addColorStop(0.6, "#252836");
    k.addColorStop(1, "#171c24");
    W.fillStyle = k;
    W.fillRect(0, 0, Q, re);
    let le = 19;
    let oe = () => (le = Math.imul(le, 48271) >>> 0) / 4294967296;
    for (let me = 0; me < Q;) {
      let Fe = 22 + Math.floor(oe() * 36);
      let se = 22 + oe() * 31;
      W.fillStyle = oe() > 0.4 ? "#292b35" : "#363747";
      W.fillRect(me, se, Fe, 77 - se);
      for (let ae = me + 3; ae < me + Fe - 4; ae += 8) for (let Me = se + 4; Me < 64; Me += 10) {
        W.fillStyle = oe() > 0.63 ? "#edb975" : "#414958";
        W.fillRect(ae, Me, 4, 6);
      }
      W.fillStyle = oe() > 0.5 ? "#9b6b41" : "#505771";
      W.fillRect(me + 3, 65, Fe - 6, 6);
      me += Fe;
    }
  });
  skyline.wrapS = RepeatWrapping;
  kit.root.userData.reflectionTexture = skyline;
  function applyCityReflections(W, Q) {
    W.clippingPlanes = streetEdges;
    W.onBeforeCompile = re => {
      re.uniforms.cityView = {
        value: skyline
      };
      re.uniforms.coatGain = {
        value: Q
      };
      re.fragmentShader = `uniform sampler2D cityView; uniform float coatGain;
` + re.fragmentShader.replace("#include <opaque_fragment>", `
        vec3 reflectedCity = inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
        vec2 skylineUV=vec2(atan(reflectedCity.z,reflectedCity.x)*.159155+.5,reflectedCity.y*.49+.5);
        float edge=1.-clamp(dot(normalize(vViewPosition),normal),0.,1.);
        outgoingLight += texture2D(cityView,skylineUV).rgb * coatGain*(.55+edge*edge*1.7);
        #include <opaque_fragment>
      `);
    };
    return W;
  }
  let r = kit.mat(1381657, {
    roughness: 0.77
  });
  let o = kit.mat(11779013, {
    metalness: 0.7,
    roughness: 0.27
  });
  let a = kit.mat(6317680, {
    metalness: 0.56,
    roughness: 0.36
  });
  let l = kit.mat(792096, {
    roughness: 0.135,
    metalness: 0.31,
    transparent: true,
    opacity: 0.64,
    depthWrite: false,
    emissive: 398114,
    emissiveIntensity: 0.23
  });
  let c = kit.mat(396048, {
    roughness: 0.31
  });
  let h = kit.lit(16773320, 3.9);
  let f = kit.lit(16747278, 1.7);
  applyCityReflections(l, 0.24);
  let d = kit.mat(1448221, {
    roughness: 0.6
  });
  let u = kit.mat(921361, {
    roughness: 0.43
  });
  let m = kit.mat(2434858, {
    metalness: 0.74,
    roughness: 0.18
  });
  let B = kit.mat(5902094, {
    roughness: 0.19,
    metalness: 0.12
  });
  let p = kit.lit(16761466, 1.6);
  let y = kit.lit(16772303, 2.2);
  let A = new SphereGeometry(1, 15, 9);
  let g = 0;
  let C = ["JGC-7425", "6P93", "DDJ-2729", "GXH-4438", "FML-3082", "JTF-4519", "KVM-9068", "JWB-3178", "FTD-2308", "4W61", "JBF-9402"];
  let D = contactShadow;
  let S = makeHeadlightBeam(false);
  let R = makeHeadlightBeam(true);
  let E = taxiSign("medallion");
  let G = taxiSign("taxi");
  let P = new PlaneGeometry(1, 1);
  return (W, Q = false) => {
    let re = W === 16755971;
    let k = kit.group();
    let le = k.group();
    let oe = le.root;
    let me = kit.lit(16717316, 1.15);
    let Fe = R.clone();
    me.clippingPlanes = streetEdges;
    me.onBeforeCompile = function () {};
    let se = models[W] ??= applyCityReflections(new MeshPhysicalMaterial({
      color: W,
      metalness: re ? 0.19 : 0.36,
      roughness: 0.265,
      clearcoat: 0.54,
      clearcoatRoughness: 0.19
    }), 0.032);
    let ae = C[g++];
    let Me = kit.mat(16777215, {
      roughness: 0.4,
      map: decal(256, 128, z => {
        z.fillStyle = re ? "#f4a91c" : "#f3f0dd";
        z.fillRect(0, 0, 256, 128);
        z.fillStyle = "#0f233b";
        z.fillRect(0, 3, 256, 10);
        z.fillRect(0, 118, 256, 6);
        z.textAlign = "center";
        z.font = "bold 21px sans-serif";
        z.fillText("NEW YORK", 128, 35);
        z.font = "bold 53px sans-serif";
        z.fillText(ae, 128, 93, 237);
        for (let F of [23, 233]) {
          z.beginPath();
          z.arc(F, 24, 4, 0, TAU);
          z.fill();
        }
      })
    });
    function Ce(z, F, b, T, V, Z, Ee, Ae = 0, _ = 0) {
      let H = new Mesh(A, Ee);
      H.scale.set(T, V, Z);
      H.position.set(z, F, b);
      H.rotation.set(0, Ae, _);
      oe.add(H);
      return H;
    }
    function be(z, F, b, T = 5) {
      let V = new CatmullRomCurve3(z.map(Z => new Vector3(...Z)));
      oe.add(new Mesh(new TubeGeometry(V, Math.max(z.length * 2, 6), F, T, false), b));
    }
    function de(z, F, b, T, V, Z, Ee = 0, Ae = 0, _ = 0) {
      let H = new Mesh(P, Z);
      H.rotation.set(Ee, Ae, _);
      H.scale.set(T, V, 1);
      H.position.set(z, F, b);
      (F < 0.1 ? k.root : oe).add(H);
      return H;
    }
    let Le = (...z) => le.box(...z);
    let ve = (...z) => le.rod(...z);
    bodyPanels(oe, se, Q);
    let v = Q ? 1.565 : 1.399;
    let U = Q ? -1.528 : -0.882;
    let ee = Q ? -2.022 : -1.81;
    let N = (z, F, b) => {
      let T = [[F, 0.866], [F, 0.938], [0.943 * F, 0.938 + (b - 0.938) * 0.32], [0.887 * F, 0.938 + (b - 0.938) * 0.64], [0.824 * F, b - 0.067], [0.757 * F, b - 0.019], [0.658 * F, b - 0.001], [0.42 * F, b + 0.017]];
      return [...T.map(([V, Z]) => [z, Z, -V]), [z, b + 0.028, 0], ...T.reverse().map(([V, Z]) => [z, Z, V])];
    };
    sweepProfile(oe, [[ee, 0.762, 0.958], [ee + 0.116, 0.8, 1.045], [U - 0.08, 0.831, v - 0.086], [U, 0.835, v - 0.051], [U + 0.21, 0.836, v - 0.006], [U + 0.403, 0.835, v + 0.007], [0.069, 0.831, v], [0.259, 0.824, v - 0.02], [0.393, 0.821, v - 0.056], [0.525, 0.822, v - 0.113], [1.155, 0.823, 0.976], [1.223, 0.791, 0.951]].map(z => N(...z)), l);
    let J = (z, F, b) => [[z, b - 0.018, -F], [z, b + 0.01, -0.966 * F], [z, b + 0.032, -0.807 * F], [z, b + 0.058, -0.49 * F], [z, b + 0.071, 0], [z, b + 0.058, 0.49 * F], [z, b + 0.032, 0.807 * F], [z, b + 0.01, 0.966 * F], [z, b - 0.018, F]];
    sweepProfile(oe, [[U - 0.086, 0.583, v - 0.083], [U + 0.028, 0.661, v - 0.04], [U + 0.224, 0.694, v - 0.004], [U + 0.43, 0.691, v + 0.013], [0.088, 0.681, v - 0.003], [0.279, 0.663, v - 0.021], [0.386, 0.617, v - 0.064]].map(z => J(...z)), se);
    Le(0, 0.275, 0, 3.84, 0.13, 1.03, r);
    Ce(-0.313, 0.974, 0, 1.476, 0.083, 0.754, d);
    Ce(0.835, 1.001, 0, 0.342, 0.074, 0.735, r);
    for (let z of [-1, 1]) for (let F of [-1.013, -0.128]) {
      Ce(F, 1.082, z * 0.384, 0.101, 0.201, 0.226, d, 0, 0.139);
      Ce(F - 0.045, 1.216, z * 0.384, 0.073, 0.091, 0.124, d);
    }
    Ce(0.071, 1.082, -0.377, 0.135, 0.165, 0.205, r);
    Ce(0.127, 1.245, -0.377, 0.097, 0.117, 0.09, kit.mat(10318939));
    Ce(0.089, 1.303, -0.377, 0.115, 0.082, 0.106, r);
    for (let z of [-1, 1]) ve([0.112, 1.063, -0.382 + z * 0.165], [0.457, 1.135, -0.382 + z * 0.115], 0.044, d);
    let O = new Mesh(new TorusGeometry(0.168, 0.015, 6, 22), u);
    O.rotation.y = PI * 0.5;
    O.rotation.x = 0.52;
    O.position.set(0.458, 1.083, -0.38);
    oe.add(O);
    Le(0.49, v - 0.066, 0, 0.036, 0.044, 0.217, r);
    for (let z = 0; z < 2; z++) {
      let F = -0.671 + 0.61 * z;
      be([[1.239, 1.009, F], [1.115, 1.069, F + 0.181], [1.055, 1.102, F + 0.38]], 0.011, r);
      be([[1.163, 1.044, F + 0.075], [1.048, 1.108, F + 0.395], [0.981, 1.147, F + 0.663]], 0.014, u);
    }
    if (Q) for (let z of [-1, 1]) be([[-1.472, v + 0.016, z * 0.554], [-1.312, v + 0.095, z * 0.554], [-0.337, v + 0.104, z * 0.55], [0.15, v + 0.021, z * 0.554]], 0.021, a);
    for (let z of [-halfWheelbase, halfWheelbase]) {
      Le(z, 0.585, 0, 0.69, 0.22, 1.13, r);
      le.cyl(z, tireRadius + 0.027, 0, 0.323, 0.323, 1.11, r, 24, PI / 2);
      for (let F of [-1, 1]) {
        let b;
        for (let T = 0; T <= 17; T++) {
          let V = PI * T / 17;
          let Z = [z + 0.405 * Math.cos(V), tireRadius + 0.404 * Math.sin(V), F * (0.905 + 0.014 * Math.sin(V))];
          if (b) {
            ve(b, Z, 0.016, Q ? c : se);
          }
          b = Z;
        }
      }
    }
    Ce(2.325, 0.508, 0, 0.049, 0.133, 0.519, u);
    Ce(2.311, 0.328, 0, 0.047, 0.083, 0.627, u);
    for (let z = -2; z <= 2; z++) {
      let F = 0.453 - 0.042 * Math.abs(z);
      be([[2.344, 0.514 + 0.041 * z, -F], [2.375, 0.52 + 0.042 * z, 0], [2.344, 0.514 + 0.041 * z, F]], 0.0081, a);
    }
    for (let z = -3; z <= 3; z++) ve([2.363, 0.278, z * 0.113], [2.363, 0.39, z * 0.113], 0.005, a);
    Ce(2.388, 0.538, 0, 0.017, 0.041, 0.055, o);
    be([[-2.209, 0.474, -0.803], [-2.337, 0.474, -0.49], [-2.367, 0.474, 0], [-2.337, 0.474, 0.49], [-2.209, 0.474, 0.803]], 0.021, o);
    Le(-2.355, 0.628, 0, 0.031, 0.214, 0.414, r);
    Le(2.367, 0.347, 0, 0.021, 0.169, 0.371, r);
    de(2.381, 0.347, 0, 0.352, 0.151, Me, 0, PI / 2);
    de(-2.373, 0.625, 0, 0.358, 0.16, Me, 0, -PI / 2);
    Ce(-2.338, 0.785, 0, 0.018, 0.025, 0.055, o);
    be([[-2.165, 0.69, -0.78], [-2.287, 0.372, -0.651], [-2.314, 0.32, 0], [-2.287, 0.372, 0.651], [-2.165, 0.69, 0.78]], 0.024, d);
    if (re) {
      Le(-0.294, v + 0.106, 0, 0.97, 0.064, 0.432, r);
      Le(-0.294, v + 0.226, 0, 0.88, 0.218, 0.323, p);
    }
    de(0, 0.019, 0, 6.11, 2.84, D, -PI / 2);
    for (let z of [-1, 1]) for (let F of [-1, 1]) de(z * halfWheelbase, 0.025, F * halfTrack, 0.979, 0.522, D, -PI / 2);
    for (let z of [-1, 1]) {
      let F = (T, V, Z) => [T, V, Z * z];
      let b = (T, V, Z) => be(T.map(Ee => F(...Ee)), V, Z);
      b([[ee - 0.019, 0.92, 0.831], [ee + 0.113, 1.019, 0.78], [U - 0.071, v - 0.088, 0.693], [U + 0.188, v - 0.014, 0.664]], Q ? 0.073 : 0.065, se);
      b([[U, v - 0.038, 0.652], [U + 0.28, v + 0.018, 0.656], [0.089, v + 0.003, 0.653], [0.397, v - 0.064, 0.635], [0.674, v - 0.209, 0.729], [1.162, 0.965, 0.835]], 0.037, se);
      b([[-0.231, 0.929, 0.836], [-0.263, 1.186, 0.764], [-0.28, v - 0.021, 0.681]], 0.041, c);
      b([[-1.779, 0.952, 0.854], [-1.077, 0.952, 0.865], [0.226, 0.929, 0.859], [1.085, 0.902, 0.87]], 0.015, o);
      if (Q) {
        b([[-1.049, 0.961, 0.844], [-1.108, v - 0.047, 0.685]], 0.044, c);
      }
      for (let T of [-0.949, -0.21, 0.913]) {
        b([[T + 0.035, 0.291, 0.89], [T, 0.539, 0.918], [T, 0.697, 0.927], [T + 0.022, 0.827, 0.906], [T + 0.033, 0.911, 0.861]], 0.007, u);
        if (T < 0) {
          Ce(T + 0.167, 0.765, z * 0.918, 0.115, 0.031, 0.012, r);
          Ce(T + 0.165, 0.771, z * 0.93, 0.099, 0.022, 0.019, o);
        }
      }
      b([[-0.967, 0.28, 0.878], [-0.49, 0.267, 0.884], [0.716, 0.259, 0.871], [0.938, 0.282, 0.881]], 0.022, Q ? u : se);
      b([[-0.905, 0.34, 0.891], [-0.038, 0.366, 0.899], [0.923, 0.388, 0.902]], 0.007, Q ? o : se);
      b([[0.912, 0.967, 0.827], [0.852, 0.986, 0.907], [0.782, 1.013, 0.958]], 0.028, r);
      Ce(0.803, 1.039, z * 0.986, 0.093, 0.07, 0.13, se, 0.087 * z);
      Ce(0.745, 1.037, z * 0.999, 0.032, 0.058, 0.108, r, 0.13 * z);
      Ce(0.727, 1.04, z * 1.004, 0.021, 0.046, 0.092, o, 0.13 * z);
      b([[1.163, 0.966, 0.672], [1.485, 0.942, 0.64], [1.96, 0.853, 0.574], [2.215, 0.743, 0.464]], 0.007, Q ? a : se);
      Ce(2.244, 0.642, z * 0.602, 0.077, 0.109, 0.254, m, -0.42 * z);
      for (let T of [-1, 1]) {
        let V = 2.297 - T * 0.035;
        let Z = z * (0.607 + T * 0.076);
        Ce(V, 0.658, Z, 0.052, 0.065, 0.068, o, -0.39 * z);
        Ce(V + 0.021, 0.656, Z, 0.045, 0.048, 0.052, T > 0 ? h : y, -0.4 * z);
      }
      b([[2.346, 0.635, 0.43], [2.302, 0.604, 0.59], [2.245, 0.602, 0.736], [2.09, 0.658, 0.844]], 0.012, y);
      Ce(2.114, 0.666, 0.818 * z, 0.088, 0.026, 0.023, f, -0.54 * z);
      Ce(2.238, 0.394, 0.629 * z, 0.048, 0.053, 0.131, r, -0.42 * z);
      Ce(2.269, 0.397, 0.641 * z, 0.023, 0.029, 0.061, p, -0.42 * z);
      Ce(-2.253, 0.71, z * 0.64, 0.073, 0.127, 0.254, B, 0.46 * z);
      for (let T of [0.675, 0.755]) b([[-2.349, T, 0.455], [-2.323, T + 0.006, 0.622], [-2.232, T + 0.008, 0.776], [-2.106, T + 0.023, 0.865]], 0.025, me);
      b([[-2.343, 0.715, 0.461], [-2.304, 0.721, 0.624], [-2.269, 0.725, 0.718]], 0.012, o);
      Ce(-2.287, 0.405, 0.619 * z, 0.026, 0.031, 0.105, B, 0.35 * z);
      if (z < 0) {
        le.cyl(-2.248, 0.25, 0.58, 0.054, 0.054, 0.198, a, 12, 0, 0, PI / 2);
        le.cyl(-2.351, 0.25, 0.58, 0.043, 0.043, 0.012, r, 12, 0, 0, PI / 2);
      }
      if (re) {
        de(0.348, 0.6, 0.933 * z, 0.41, 0.41, E, 0, z < 0 ? PI : 0);
        de(-0.293, v + 0.236, 0.165 * z, 0.807, 0.221, G, 0, z < 0 ? PI : 0);
      }
      de(3.97, 0.022, z * 0.679, 3.58, 1.46, S, -PI / 2, 0, z * 0.06);
      de(-3.035, 0.023, z * 0.685, 1.716, 0.878, Fe, -PI / 2, 0, PI + z * 0.055);
    }
    let K = Le(-1.559, 1.119, 0, 0.047, 0.023, 0.396, me);
    if (Q) {
      K.position.set(-1.763, 1.319, 0);
    }
    k.root.traverse(z => {
      if (z.isMesh) {
        z.material.clippingPlanes = streetEdges;
      }
    });
    return {
      root: k.root,
      chassis: oe,
      tail: me,
      rays: Fe
    };
  };
}
export { makeContactShadow,wheelGeometry,makeCarFactory }
