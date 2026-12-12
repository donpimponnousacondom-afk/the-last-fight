// Tilework, signage, platform, tunnels and the two-car local train.
// Spring Street After Dark · See THIRD_PARTY.md.
import {BufferGeometry,CanvasTexture,Color,DoubleSide,Float32BufferAttribute,IcosahedronGeometry,Mesh,MeshBasicMaterial,PlaneGeometry,PointLight,RepeatWrapping,SRGBColorSpace,Shape,ShapeGeometry,SphereGeometry,SpotLight} from 'three'
import {carLength,couplerSpacing,trainWheelRadius} from './paths.js'

function buildStation(kit, separateFittings = false) {
  let {
    box: box,
    cyl: cyl,
    rod: rod,
    mat: mat,
    lit: lit
  } = kit;
  let {
    route: route,
    paint: paint,
    ink: ink,
    station: station,
    cross: cross,
    to: destination
  } = kit.signs;
  let [d, ...u] = station.split(" ");
  let PI = Math.PI;
  let B = 1052;
  let random = () => (B = B * 1664525 + 1013904223 >>> 0) / 4294967296;
  function signMap(L, w, j, fe = 1, Ne = 1) {
    let Ve = document.createElement("canvas");
    Ve.width = L;
    Ve.height = w;
    let I = Ve.getContext("2d");
    j(I, L, w);
    let X = new CanvasTexture(Ve);
    X.colorSpace = SRGBColorSpace;
    X.wrapS = RepeatWrapping;
    X.repeat.x = fe;
    X.anisotropy = 4;
    let ye = new MeshBasicMaterial({
      map: X
    });
    ye.color.setScalar(Ne);
    return ye;
  }
  function panel(L, w, j, fe, Ne, Ve, I, X = 0, ye = 0) {
    let ue = new Mesh(new PlaneGeometry(Ne, Ve), I);
    ue.rotation.set(ye, X, 0);
    ue.position.set(w, j, fe);
    L.root.add(ue);
    return ue;
  }
  function fill(L, w, j, fe, Ne, Ve) {
    L.fillStyle = w;
    L.fillRect(j, fe, Ne, Ve);
  }
  function outline(L, w, j, fe, Ne, Ve, I) {
    L.fillStyle = w;
    L.beginPath();
    L.roundRect(j, fe, Ne, Ve, I);
    L.fill();
  }
  function D(L, w, j, fe, Ne) {
    L.fillStyle = w;
    L.beginPath();
    L.arc(j, fe, Ne, 0, PI * 2);
    L.fill();
  }
  function text(L, w, j, fe, Ne, Ve, I = "center", X = "Arial") {
    L.textAlign = I;
    L.textBaseline = "middle";
    L.font = "bold " + Ne + "px " + X;
    L.fillStyle = Ve;
    L.fillText(w, j, fe);
  }
  function R(L, w, j, fe = 10) {
    let Ne = L.getImageData(0, 0, w, j);
    let Ve = Ne.data;
    for (let I = 0; I < Ve.length; I += 4) {
      let X = (random() - 0.5) * fe;
      Ve[I] += X;
      Ve[I + 1] += X;
      Ve[I + 2] += X;
    }
    L.putImageData(Ne, 0, 0);
  }
  function gradient(L, w, j, fe, Ne, Ve) {
    let I = L.createLinearGradient(w, j, fe, Ne);
    for (let [X, ye] of Ve) I.addColorStop(X, ye);
    return I;
  }
  function G(L, w, j, fe = 0, Ne = 0) {
    let Ve = L.map;
    return mat(16777215, {
      map: Ve,
      roughness: w,
      metalness: j,
      emissiveMap: fe ? Ve : null,
      emissive: 16777215,
      emissiveIntensity: fe,
      bumpMap: Ne ? Ve : null,
      bumpScale: Ne
    });
  }
  let P = mat(3159352, {
    roughness: 0.57,
    metalness: 0.34
  });
  let W = mat(1382684, {
    roughness: 0.8
  });
  let Q = mat(6906458, {
    roughness: 0.94
  });
  let re = new Color(kit.signs.trim);
  let k = mat(re, {
    roughness: 0.63,
    metalness: 0.11,
    emissive: re.clone().multiplyScalar(0.133)
  });
  let le = mat(re.clone().lerp(new Color(14276039), 0.116), {
    roughness: 0.6,
    emissive: re.clone().multiplyScalar(0.12)
  });
  let oe = mat(10198169, {
    roughness: 0.39,
    metalness: 0.33,
    emissive: 1052686
  });
  let me = mat(9544843, {
    roughness: 0.43,
    metalness: 0.38
  });
  let Fe = mat(7820087, {
    roughness: 0.72
  });
  let se = mat(11760441, {
    roughness: 0.56,
    emissive: 2167817
  });
  let ae = lit(16774103, 2.6);
  let Me = lit(14332280, 0.65);
  let Ce = signMap(1024, 640, (L, w, j) => {
    fill(L, "#464d48", 0, 0, w, j);
    for (let fe = 0; fe < 25; fe++) {
      let Ne = 56.888888888888886;
      let Ve = 640 / 25;
      for (let I = -1; I < 19; I++) {
        let X = (I + fe % 2 * 0.5) * Ne;
        let ye = fe * Ve;
        let ue = 165 + random() * 26;
        let he = fe > 22 ? "#273c34" : fe === 5 || fe === 6 ? kit.signs.trim : "rgb(" + ue + "," + (ue - 3) + "," + (ue - 20) + ")";
        fill(L, he, X + 1, ye + 1, Ne - 1.8, Ve - 1.8);
        fill(L, "rgba(255,255,235,.28)", X + 1, ye + 1, Ne - 2, 1.2);
        if (fe === 5) {
          fill(L, "#c9a969", X + 1, ye + 5, Ne - 1, 3);
        }
        if (fe === 6) {
          fill(L, "#d0ba74", X + 1, ye + 16, Ne - 1, 3);
        }
      }
    }
    fill(L, gradient(L, 0, 0, 0, j, [[0, "#0a1316ed"], [0.15, "#1b232130"], [0.23, "#1e252000"], [0.5, "#4733180d"], [0.85, "#322e2745"], [1, "#0f1719a6"]]), 0, 0, w, j);
    for (let fe of [w * 0.23, w * 0.72]) {
      let Ne = L.createRadialGradient(fe, 145, 15, fe, 145, 377);
      Ne.addColorStop(0, "#fff9d855");
      Ne.addColorStop(0.47, "#fff1cb24");
      Ne.addColorStop(1, "#fff7dd00");
      fill(L, Ne, 0, 0, w, j);
    }
    fill(L, gradient(L, 0, 0, w, 0, [[0, "#131a1c2d"], [0.2, "#1e222106"], [0.8, "#fff4d40b"], [1, "#131a1c2d"]]), 0, 0, w, j);
    for (let fe = 0; fe < 60; fe++) fill(L, "rgba(51,40,27,.04)", w * random(), j - 130 * random(), 1 + 3 * random(), 120);
    R(L, w, j, 14);
  }, 6.5, 0.95);
  let be = signMap(768, 704, (L, w, j) => {
    let fe = w / 14;
    let Ne = j / 13;
    fill(L, "#716a5a", 0, 0, w, j);
    for (let Ve = 0; Ve < 14; Ve++) for (let I = 0; I < 13; I++) {
      let X = 134 + random() * 17;
      fill(L, "rgb(" + X + "," + (X - 7) + "," + (X - 22) + ")", Ve * fe + 1, I * Ne + 1, fe - 1.4, Ne - 1.5);
      fill(L, "#eba65912", Ve * fe + 1, I * Ne + 1, fe - 1.4, 2);
    }
    fill(L, gradient(L, 0, 0, 0, j, [[0, "#13140fe8"], [0.15, "#24242742"], [0.5, "#fff5d25c"], [0.93, "#e7e0cb33"], [1, "#15171f4d"]]), 0, 0, w, j);
    fill(L, gradient(L, 0, 0, w, 0, [[0, "#25282657"], [0.25, "#15181913"], [0.55, "#fcecbb29"], [0.8, "#24282612"], [1, "#25282657"]]), 0, 0, w, j);
    R(L, w, j, 22);
  }, 7);
  let de = signMap(512, 96, (L, w, j) => {
    fill(L, "#edb628", 0, 0, w, j);
    fill(L, "#9d6c20", 0, 0, 3, j);
    for (let fe = 0; fe < 32; fe++) for (let Ne = 0; Ne < 6; Ne++) {
      D(L, "#aa7414", fe * 16 + 8, Ne * 16 + 9, 5);
      D(L, "#ffcd44", fe * 16 + 8, Ne * 16 + 7, 4.5);
      D(L, "#ffec97", fe * 16 + 7, Ne * 16 + 6, 2);
    }
    R(L, w, j, 24);
  }, 20, 1.12);
  let Le = signMap(512, 128, (L, w, j) => {
    fill(L, "#50493f", 0, 0, w, j);
    for (let fe = 0; fe < 5; fe++) {
      let Ne = fe * w / 5;
      fill(L, "#796f5f", Ne + 2, 0, w / 5 - 3, j);
      fill(L, "#948475", Ne + 2, 1, w / 5 - 4, 8);
      fill(L, "#332a24", Ne + 2, 42, w / 5 - 4, 3);
    }
    for (let fe = 0; fe < 120; fe++) fill(L, "#1617191f", w * random(), random() * j * 0.8, random() * 4, j * random());
    fill(L, gradient(L, 0, 0, 0, j, [[0, "#372d2814"], [0.25, "#171c207d"], [1, "#0b0d10e1"]]), 0, 0, w, j);
    R(L, w, j, 29);
  }, 10);
  let ve = signMap(768, 176, (L, w, j) => {
    fill(L, "#0f1012", 0, 0, w, j);
    fill(L, "#f8f8e9", 12, 12, w - 24, 5);
    text(L, station, 36, 99, Math.min(112, 966 / station.length), "#f6f3e9", "left");
    D(L, paint, 655, 96, 65);
    text(L, route, 655, 99, 98, ink);
  });
  let v = signMap(640, 184, (L, w, j) => {
    fill(L, "#233b33", 0, 0, w, j);
    fill(L, "#d5b16b", 9, 9, w - 18, j - 18);
    fill(L, "#153c32", 16, 16, w - 32, j - 32);
    fill(L, "#f7ddb4", 28, 28, w - 56, j - 56);
    fill(L, kit.signs.trim, 33, 33, w - 66, j - 66);
    text(L, station.toUpperCase(), 320, 96, Math.min(85, 734 / station.length), "#eee8c9", "center", "Georgia");
    for (let fe = 0; fe < w; fe += 11) fill(L, "#10171359", fe, 0, 1, j);
    for (let fe = 0; fe < j; fe += 11) fill(L, "#10171359", 0, fe, w, 1);
    R(L, w, j, 26);
  });
  let U = signMap(640, 152, (L, w, j) => {
    fill(L, "#08090a", 0, 0, w, j);
    fill(L, "#ce352a", 5, 5, 208, j - 10);
    text(L, "Exit", 110, 80, 89, "#fff");
    text(L, cross, 424, 80, Math.min(60, 637 / cross.length), "#f8f6e9");
  });
  box(0, -6.337, 8.265, 48, 1.838, 6.53, Q);
  panel(kit, 0, -5.397, 8.265, 48, 6.53, G(be, 0.59, 0, 0.26, 0.012), 0, -PI * 0.5);
  panel(kit, 0, -5.389, 11.254, 48, 0.525, G(de, 0.68, 0, 0.5, 0.026), 0, -PI * 0.5);
  panel(kit, 0, -6.325, 11.536, 48, 1.855, G(Le, 0.92, 0, 0.15, 0.038));
  box(0, -5.445, 11.535, 48, 0.084, 0.044, Me);
  box(-1.25, -3.3, 5.08, 45.5, 4.2, 0.16, Q);
  const glazed = panel(kit, -1.25, -3.3, 5.182, 45.5, 4.2, G(Ce, 0.36, 0.03, 0.54, 0.035));
  glazed.userData.noBatch = separateFittings;
  box(-1.25, -5.28, 5.215, 45.5, 0.23, 0.14, k);
  box(-1.25, -2.12, 5.212, 45.5, 0.067, 0.085, le);
  let ee = signMap(384, 512, (L, w, j) => {
    fill(L, "#eee9d9", 0, 0, w, j);
    fill(L, "#1a2223", 0, 0, w, 67);
    text(L, "Subway", 19, 37, 39, "#ffffff", "left");
    D(L, paint, 335, 34, 24);
    text(L, route, 335, 37, 34, ink);
    fill(L, "#a7cbd8", 0, 68, w, 444);
    for (let [fe, Ne, Ve] of [[208, 248, 0.42], [365, 406, -0.42], [5, 95, 0.38]]) {
      L.save();
      L.translate(fe, Ne);
      L.rotate(Ve);
      fill(L, "#e8e6dd", -54, -287, 108, 550);
      for (let I = -260; I < 272; I += 16) fill(L, "#c2c4bd", -53, I, 104, 1.8);
      for (let I = -40; I < 54; I += 19) fill(L, "#dad8d2", I, -287, 2, 550);
      fill(L, "#adc89e", -16, -136, 34, 76);
      for (let [I, X] of ["#10865b", "#d93c37", "#e69c30", "#21548d"].entries()) {
        let ye = -37 + I * 24;
        L.beginPath();
        for (let ue = 0; ue < 13; ue++) {
          let he = ye + (ue > 6 ? 19 : 0) + (ue < 3 ? -12 : 0);
          let ke = -212 + ue * 36;
          L.lineTo(he, ke);
        }
        L.lineWidth = 5;
        L.strokeStyle = X;
        L.stroke();
        for (let ue = 0; ue < 13; ue++) {
          let he = ye + (ue > 6 ? 19 : 0) + (ue < 3 ? -12 : 0);
          let ke = -212 + ue * 36;
          D(L, "#2d3232", he, ke, 4);
          D(L, "#fff", he, ke, 2);
        }
      }
      L.restore();
    }
    fill(L, "#121617", 0, 0, w, 65);
    text(L, "Subway", 19, 36, 37, "#fff", "left");
    D(L, paint, 335, 34, 24);
    text(L, route, 335, 37, 34, ink);
    fill(L, "#dadbd4", 0, 462, w, 50);
    for (let fe = 0; fe < 21; fe++) {
      D(L, ["#168358", "#c34532", "#e7ab32", "#19528b"][fe % 4], 19 + fe * 17, 474, 6);
      fill(L, "#757675", 16 + fe * 17, 485, 8, 10);
    }
    R(L, w, j, 10);
  }, 1, 0.78);
  for (let L of [-8.5, 5.5]) {
    box(L, -3.527, 5.244, 1.32, 1.751, 0.125, P);
    box(L, -3.527, 5.32, 1.267, 1.665, 0.041, oe);
    panel(kit, L, -3.527, 5.347, 1.2, 1.595, ee);
    box(L, -2.66, 5.36, 1.285, 0.036, 0.111, oe);
  }
  for (let L of [-21.11, 19.65]) {
    box(L, -4.064, 5.26, 1.32, 2.658, 0.17, P);
    box(L, -4.096, 5.36, 1.185, 2.596, 0.056, k);
    for (let w = 0; w < 8; w++) box(L, -3.08 - 0.053 * w, 5.397, 0.766, 0.026, 0.041, P);
    box(L + 0.411, -4.425, 5.452, 0.181, 0.045, 0.13, oe);
    box(L - 0.937, -3.614, 5.318, 0.298, 0.49, 0.218, oe);
    rod([L - 0.932, -3.31, 5.293], [L - 0.932, -1.312, 5.293], 0.029, oe, 8);
    box(L, -3.834, 5.4, 0.455, 0.146, 0.026, W);
  }
  let N = signMap(128, 128, (L, w, j) => {
    let fe = L.createRadialGradient(64, 64, 0, 64, 64, 64);
    fe.addColorStop(0, "rgba(15,12,10,.72)");
    fe.addColorStop(0.25, "rgba(19,16,13,.39)");
    fe.addColorStop(0.7, "rgba(13,12,10,.09)");
    fe.addColorStop(1, "rgba(9,8,6,0)");
    fill(L, fe, 0, 0, w, j);
  });
  N.transparent = true;
  N.depthWrite = false;
  for (let L of [-15.5, -1.5, 12.5]) {
    box(L, -3.42, 5.23, 3.43, 1, 0.11, k);
    panel(kit, L, -3.42, 5.29, 3.38, 0.97, v);
  }
  for (let L of [-19, -12, -5, 2, 9, 16]) {
    panel(kit, L, -5.386, 9.15, 2.46, 1.95, N, 0, -PI * 0.5);
    box(L, -3.33, 9.15, 0.135, 4.08, 0.32, k);
    for (let j of [-1, 1]) box(L, -3.34, 9.15 + j * 0.167, 0.31, 4.1, 0.04, le);
    for (let [j, fe, Ne] of [[-5.35, 0.55, 0.1], [-5.21, 0.44, 0.19], [-5.085, 0.46, 0.06], [-1.76, 0.46, 0.12], [-1.58, 0.72, 0.22]]) box(L, j, 9.15, fe, Ne, fe, k);
    for (let j of [-1, 1]) {
      rod([L, -2.1, 9.15], [L + j * 0.66, -1.62, 9.15], 0.062, k, 5);
      for (let fe of [-5.19, -5.03, -4.82, -4.25, -3.69, -3.06, -2.52, -2.025, -1.82]) cyl(L + j * 0.105, fe, 9.15 + 0.195, 0.021, 0.021, 0.022, me, 6, PI * 0.5);
    }
    box(L, -1.42, 8.2, 0.27, 0.41, 5.99, k);
    box(L, -1.64, 8.2, 0.39, 0.055, 5.99, le);
    box(L, -3.21, 9.15 + 0.198, 0.366, 0.74, 0.042, W);
    panel(kit, L, -3.21, 9.15 + 0.227, 0.363, 0.72, J());
  }
  function J() {
    return J.cache ??= signMap(160, 320, (L, w, j) => {
      fill(L, "#101314", 0, 0, w, j);
      fill(L, "#fff6df", 7, 8, w - 14, 2);
      text(L, d, 79, 52, Math.min(42, 238 / d.length), "#f4f3e6");
      text(L, u.join(" "), 79, 99, Math.min(43, 242 / Math.max(1, u.join(" ").length)), "#f4f3e6");
      D(L, paint, 80, 215, 58);
      text(L, route, 80, 218, 83, ink);
    });
  }
  for (let L of [-14.8, -0.9, 12.9, 19.22]) {
    for (let w of [-1, 1]) box(L + w * 1.15, -1.74, 9.3, 0.042, 0.94, 0.047, P);
    box(L, -2.235, 9.3, 3.28, 0.76, 0.103, W);
    panel(kit, L, -2.235, 9.36, 3.245, 0.742, L > 18 ? U : ve);
  }
  for (let L of [5.59, 9.16, 11.14]) {
    let w = L < 10.5 ? -1.25 : 0;
    let j = L < 10.5 ? 45.5 : 48;
    box(w, -1.383, L, j, 0.356, 0.168, P);
    box(w, -1.58, L, j, 0.06, 0.34, P);
  }
  // Keep the original static batch for the peaceful model. In the battle a
  // light can lose one hanger and swing, taking its glow and tubes with it.
  const fittings = [];
  function fitting(first, x, y, z, luminous, arm) {
    if (!separateFittings) return;
    const nodes = kit.root.children.slice(first);
    const pivot = kit.group().root;
    pivot.userData.dynamic = false;
    pivot.name = 'Station light ' + fittings.length;
    pivot.position.set(x - arm, y, z);
    const bulbs = luminous.clone();
    for (const mesh of nodes) {
      mesh.position.sub(pivot.position);
      if (mesh.material === luminous) mesh.material = bulbs;
      mesh.userData.noBatch = true;
      pivot.add(mesh);
    }
    fittings.push({ pivot, bulbs, x, z, arm, glow: nodes.find(n => n.isSprite) });
  }
  for (let L = 0; L < 13; L++) {
    let w = -22.48 + L * 3.5;
    let j = 8.14;
    const first = kit.root.children.length;
    box(w, -1.83, j, 2.88, 0.15, 0.42, oe);
    for (let fe of [-1, 1]) {
      box(w + fe * 1.078, -1.556, j, 0.042, 0.46, 0.049, W);
      cyl(w, -1.945, j + fe * 0.114, 0.052, 0.052, 2.74, ae, 8, 0, 0, PI / 2);
    }
    box(w, -1.89, j + 0.215, 2.77, 0.042, 0.028, ae);
    if (L % 2 === 0) {
      kit.glow(w, -1.939, j + 0.24, 16772540, 2.32, 0.085);
    }
    fitting(first, w, -1.326, j, ae, 1.078);
  }
  let O = lit(16768949, 2.85);
  for (let L = 0; L < 12; L++) {
    let w = -20.23 + L * 3.59;
    const first = kit.root.children.length;
    box(w, -1.711, 11.186, 2.79, 0.153, 0.281, P);
    box(w, -1.79, 11.264, 2.66, 0.074, 0.194, O);
    for (let j of [-1, 1]) {
      box(w + j * 1.358, -1.744, 11.246, 0.085, 0.171, 0.254, oe);
      box(w + j * 0.938, -1.625, 11.19, 0.069, 0.182, 0.175, P);
    }
    kit.glow(w, -1.84, 11.372, 16768419, 2.18, 0.138);
    fitting(first, w, -1.534, 11.186, O, 0.938);
  }
  for (let L of [-8.5, 5.5, 18.3]) {
    panel(kit, L, -5.386, 6.52, 4.54, 1.81, N, 0, -PI * 0.5);
    for (let w of [-1, 0, 1]) {
      box(L, -4.984, 6.55 + w * 0.176, 2.9, 0.074, 0.154, se);
      box(L, -4.65 + w * 0.134, 6.31 - w * 0.012, 2.9, 0.11, 0.08, se, -0.08);
    }
    for (let w of [-1, 0, 1]) {
      let j = L + 1.19 * w;
      box(j, -5.215, 6.53, 0.084, 0.376, 0.33, P);
      box(j, -5.362, 6.53, 0.18, 0.06, 0.51, W);
      rod([j, -5.03, 6.36], [j, -4.435, 6.3], 0.045, P);
      rod([j, -4.69, 6.306], [j, -4.69, 6.77], 0.025, oe);
      rod([j, -4.69, 6.77], [j, -4.99, 6.77], 0.025, oe);
    }
  }
  for (let L of [-12.6, 10.7]) {
    let w = new PointLight(16766627, 18.5, 11, 1.85);
    w.position.set(L, -2.15, 8.2);
    kit.root.add(w);
  }
  let K = [5127213, 4601389, 3748657].map(L => {
    let w = signMap(128, 768, (fe, Ne, Ve) => {
      fill(fe, "#d8c9b8", 0, 0, Ne, Ve);
      for (let I = 0; I < 275; I++) {
        let X = random() * Ne;
        let ye = random() * Ve;
        fe.beginPath();
        fe.moveTo(X, ye);
        fe.bezierCurveTo(X + 4, ye + 58, X - 5, ye + 123, X + random() * 5 - 2.5, ye + 70 + 365 * random());
        fe.strokeStyle = I % 4 === 0 ? "#16141265" : "#55443152";
        fe.lineWidth = 0.2 + random() * 1.8;
        fe.stroke();
      }
      for (let I of [0, Ve - 40]) fill(fe, "#19141136", 0, I, Ne, 40);
      R(fe, Ne, Ve, 43);
    });
    let j = G(w, 0.93, 0, 0.076, 0.031);
    j.color.setHex(L);
    j.emissive.setHex(L);
    return j;
  });
  let z = kit.images?.ballast ? signMap(1024, 1024, (L, w, j) => {
    L.drawImage(kit.images.ballast, 0, 0, w, j);
    fill(L, "rgba(19,14,12,.46)", 0, 0, w, j);
  }, 22) : signMap(1024, 512, (L, w, j) => {
    fill(L, "#171719", 0, 0, w, j);
    for (let fe = 0; fe < 13600; fe++) {
      let Ne = random() * w;
      let Ve = random() * j;
      let I = 1.1 + random() ** 2 * 9.4;
      let X = 32 + random() * 33;
      L.beginPath();
      for (let ye = 0; ye < 6; ye++) {
        let ue = ye * PI / 3;
        let he = I * (0.54 + random() * 0.7);
        L.lineTo(Ne + he * Math.cos(ue), Ve + he * Math.sin(ue) * 0.82);
      }
      L.closePath();
      L.fillStyle = "rgb(" + X + "," + (X - 3) + "," + (X - 5) + ")";
      L.fill();
      L.strokeStyle = "#14131493";
      L.lineWidth = 0.78;
      L.stroke();
      fill(L, "#e1bea12e", Ne - 0.3 * I, Ve - 0.41 * I, I * 0.8, 0.7);
    }
    fill(L, gradient(L, 0, 0, 0, j, [[0, "#010407c3"], [0.23, "#08070b44"], [0.54, "#150e0c26"], [1, "#22201c10"]]), 0, 0, w, j);
    R(L, w, j, 28);
  }, 7);
  if (kit.images?.ballast) {
    z.map.wrapT = RepeatWrapping;
    z.map.repeat.y = 1.65;
  }
  let F = G(z, 0.96, 0.02, 0.15, 0.059);
  panel(kit, 0, -6.859, 13.266, 48, 3.461, F, 0, -PI * 0.5);
  let b = new IcosahedronGeometry(1, 0);
  let T = [5457983, 3354411, 4275772, 6445136].map(L => mat(L, {
    roughness: 0.97
  }));
  for (let L = 0; L < 370; L++) {
    let w = new Mesh(b, T[L % 4]);
    w.position.set(random() * 47.86 - 23.93, -6.864, 11.59 + random() * 3.325);
    let j = 0.024 + random() * 0.047;
    w.scale.set(j * 1.29, j * 0.82, j);
    w.rotation.set(2 * random(), 6 * random(), random());
    kit.root.add(w);
  }
  let V = mat(7497559, {
    roughness: 0.55
  });
  let Z = mat(5255971, {
    metalness: 0.35,
    roughness: 0.82
  });
  let Ee = G(z, 0.95, 0, 0.066, 0.045);
  Ee.color.setHex(8550512);
  box(0, -7.075, 13.22, 48, 0.392, 3.56, Ee);
  for (let L = 0; L < 74; L++) {
    let w = -23.75 + L * 0.65;
    box(w, -6.805, 13, 0.224, 0.15, 3.05, K[Math.floor(random() * 3)]);
    for (let j of [-1.35, -0.36, 0.36, 1.35]) {
      if (random() < 0.63) {
        box(w + random() * 0.09 - 0.045, -6.728, 13 + j, 0.008, 0.007, 0.11 + random() * 0.2, W);
      }
    }
    for (let j of [12.2825, 13.7175]) {
      box(w, -6.697, j, 0.23, 0.069, 0.425, P);
      for (let fe of [-1, 1]) {
        box(w, -6.633, j + fe * 0.143, 0.108, 0.07, 0.083, Z);
        cyl(w, -6.582, j + fe * 0.143, 0.037, 0.037, 0.038, oe, 6);
      }
    }
  }
  let Ae = mat(13092799, {
    metalness: 0.77,
    roughness: 0.235,
    emissive: 1118224
  });
  for (let L of [12.2825, 13.7175]) {
    box(0, -6.639, L, 48, 0.052, 0.179, Fe);
    box(0, -6.58, L, 48, 0.1, 0.075, Fe);
    box(0, -6.5, L, 48, 0.06, 0.102, Z);
    box(0, -6.46, L, 48, 0.02, 0.101, Ae);
    for (let w = -18.9; w < 23; w += 10.4) {
      box(w, -6.558, L + 0.047, 0.57, 0.083, 0.056, P);
      for (let j = 0; j < 4; j++) cyl(w - 0.213 + 0.142 * j, -6.557, L + 0.086, 0.027, 0.027, 0.034, oe, 6, PI / 2);
    }
  }
  box(0, -6.438, 14.34, 48, 0.128, 0.157, Fe);
  box(0, -6.344, 14.34, 48, 0.042, 0.235, Q);
  for (let L = -23.6; L < 24; L += 1.85) {
    box(L, -6.62, 14.34, 0.113, 0.42, 0.128, P);
    for (let w = 0; w < 3; w++) cyl(L, -6.56 - 0.065 * w, 14.34, 0.111, 0.11, 0.037, V, 9);
  }
  for (let L of [14.71, 14.81]) for (let w = -24; w < 23.95; w += 2.4) {
    rod([w, -6.682, L], [w + 1.2, -6.746, L], 0.039, P, 6);
    rod([w + 1.2, -6.746, L], [Math.min(w + 2.4, 24), -6.682, L], 0.039, P, 6);
  }
  for (let L of [-1, 1]) box(-22.973, -5.487, 13 + L * 1.794, 2.052, 3.522, 0.293, P);
  for (let L = 0; L < 16; L++) {
    let w = (L + 0.5) * PI / 16;
    let j = Math.cos(w);
    let fe = Math.sin(w);
    box(-22.971, -3.749 + 1.8 * fe, 13 + 1.8 * j, 2.058, 0.297, 0.367, P, w - PI * 0.5);
    box(-21.884, -3.749 + 1.842 * fe, 13 + 1.842 * j, 0.16, 0.368, 0.362, Q, w - PI * 0.5);
  }
  box(-22.963, -1.595, 13, 2.07, 0.79, 3.95, P);
  let train = kit.group();
  let H = 13;
  let ie = 1.391;
  train.root.name = station + " local";
  let ne = carLength;
  let x = couplerSpacing;
  let M = signMap(512, 512, (L, w, j) => {
    fill(L, gradient(L, 0, 0, 0, j, [[0, "#989b9c"], [0.08, "#dbd9d1"], [0.5, "#aaa9a5"], [0.85, "#bbb9b3"], [1, "#737676"]]), 0, 0, w, j);
    for (let fe = 0; fe < 950; fe++) {
      let Ne = random() * w - 155;
      let Ve = random() * j;
      fill(L, fe % 2 ? "#ffffff1f" : "#25272a20", Ne, Ve, 85 + 406 * random(), 0.1 + 0.9 * random());
    }
    for (let fe = 0; fe < 34; fe++) {
      let Ne = random() * w;
      let Ve = random() * j;
      fill(L, "#544c3b0a", Ne, Ve, random() * 9, 20 + random() * 130);
    }
    R(L, w, j, 13);
  });
  let Y = G(M, 0.385, 0.66, 0.077, 0.0025);
  Y.color.setHex(11447982);
  let $ = mat(12500923, {
    metalness: 0.72,
    roughness: 0.265,
    emissive: 790031
  });
  let ze = mat(1316120, {
    roughness: 0.78
  });
  let Te = mat(1516331, {
    metalness: 0.24,
    roughness: 0.21,
    emissive: 725013
  });
  let He = signMap(256, 192, (L, w, j) => {
    fill(L, gradient(L, 0, 0, 0, j, [[0, "#201d1887"], [0.14, "#ddb37b46"], [0.39, "#c3915d30"], [0.96, "#8050344d"], [1, "#241b155f"]]), 0, 0, w, j);
    fill(L, "#ffdb9b40", 0, 9, w, 4);
    fill(L, "#ffdb9b22", 0, 16, w, 2);
    for (let fe = 0; fe < 90; fe++) fill(L, "#fdf4e30b", random() * w, random() * j, 0.5, 8 + random() * 26);
    L.translate(71, -25);
    L.rotate(0.24);
    fill(L, "#eee9d80d", 0, 0, 36, 285);
    fill(L, "#eee6cb0c", 47, 0, 9, 285);
  });
  He.transparent = true;
  He.side = DoubleSide;
  He.depthWrite = false;
  He.forceSinglePass = true;
  let Be = lit(16772036, 6.6);
  let xe = lit(16727585, 2.65);
  let Ke = lit(16759125, 1.57);
  let tt = mat(15391672, {
    emissive: 16757841,
    emissiveIntensity: 0.95,
    roughness: 0.66
  });
  let $e = mat(6458274, {
    emissive: 2374468,
    roughness: 0.42
  });
  let Se = mat(13288626, {
    emissive: 4799526,
    metalness: 0.58,
    roughness: 0.29
  });
  let Re = lit(16762752, 1.78);
  let we = mat(1644826, {
    roughness: 0.71
  });
  let it = [3684403, 4665380, 2567222, 6899003, 2438200, 7103048].map(L => mat(L, {
    emissive: 1116937,
    roughness: 0.96
  }));
  let ce = [13867888, 9987661, 11960668, 7882546].map(L => mat(L, {
    emissive: 2626823,
    roughness: 0.78
  }));
  let Oe = [2892059, 3154969, 1052175, 6574653].map(L => mat(L, {
    roughness: 0.92
  }));
  let Ge = signMap(480, 112, (L, w, j) => {
    fill(L, "#202426", 0, 0, w, j);
    fill(L, "#101819", 6, 6, w - 12, j - 12);
    text(L, route + "   " + destination.toUpperCase(), 240, 59, Math.min(41, 745 / (destination.length + 4)), "#ffae45", "center", "monospace");
    for (let fe = 0; fe < j; fe += 6) fill(L, "#18161255", 0, fe, w, 2);
    for (let fe = 0; fe < w; fe += 6) fill(L, "#18161233", fe, 0, 1, j);
  }, 1, 1.44);
  let Ue = [7431, 7432].map(L => signMap(140, 69, (w, j, fe) => {
    fill(w, "#1f2224", 0, 0, j, fe);
    text(w, String(L), 70, 37, 51, "#f7f4de");
  }));
  let qe = signMap(156, 90, (L, w, j) => {
    for (let fe = 0; fe < 13; fe++) fill(L, fe % 2 ? "#eee2ca" : "#a72f28", 0, fe * j / 13, w, j / 13 + 1);
    fill(L, "#233755", 0, 0, 66, 49);
    for (let fe = 0; fe < 5; fe++) for (let Ne = 0; Ne < 7; Ne++) D(L, "#d9e3d9", 5 + Ne * 9, 5 + fe * 9, 1.7);
  });
  let We = signMap(128, 128, (L, w, j) => {
    L.clearRect(0, 0, w, j);
    D(L, "#07599c", 64, 64, 60);
    text(L, "MTA", 64, 67, 44, "#fff");
  });
  We.alphaTest = 0.45;
  let rt = signMap(256, 92, (L, w, j) => {
    fill(L, "#333439", 0, 0, w, j);
    for (let fe = 4; fe < j; fe += 9) {
      fill(L, "#0b1215", 4, fe, w - 8, 6);
      fill(L, "#969c98", 5, fe + 6, w - 10, 2);
    }
  });
  let ft = mat(4277834, {
    roughness: 0.53,
    metalness: 0.5
  });
  let pe = mat(7436156, {
    roughness: 0.53,
    metalness: 0.5
  });
  let Ie = mat(8948097, {
    roughness: 0.53,
    metalness: 0.5
  });
  let wheels = [];
  let doors = [train.group(), train.group()];
  doors[0].root.name = "Platform doors left";
  doors[1].root.name = "Platform doors right";
  function Pe(L, w, j, fe, Ne, Ve, I, X) {
    let ye = new Mesh(ge, X);
    ye.scale.set(Ne, Ve, I);
    ye.position.set(w, j, fe);
    L.root.add(ye);
  }
  let ge = new SphereGeometry(1, 10, 7);
  function Ze(L, w, j, fe = false) {
    let Ne = it[Math.floor(random() * it.length)];
    let Ve = ce[Math.floor(random() * ce.length)];
    let I = fe ? -3.794 - random() * 0.145 : -4.238 - random() * 0.135;
    let X = w + j * 0.074;
    let ye = Oe[Math.floor(random() * Oe.length)];
    Pe(train, L, I - 0.457, w, 0.211, 0.345, 0.153, Ne);
    Pe(train, L, I - 0.286, w, 0.235, 0.122, 0.135, Ne);
    Pe(train, L, I, X, 0.099, 0.142, 0.115, Ve);
    Pe(train, L, I + 0.054, X - j * 0.033, 0.106, 0.117, 0.122, ye);
    Pe(train, L, I - 0.016, X + j * 0.107, 0.025, 0.022, 0.024, Ve);
    train.cyl(L, I - 0.143, w, 0.057, 0.066, 0.112, Ve, 8);
    for (let ue of [-1, 1]) {
      let he = L + ue * 0.201;
      train.rod([he, I - 0.247, w], [he + ue * 0.024, I - 0.531, w + 0.059 * j], 0.066, Ne, 7);
      train.rod([he + ue * 0.024, I - 0.531, w + 0.059 * j], [L + 0.097 * ue, I - 0.563, w + 0.233 * j], 0.055, Ne, 7);
      let ke = L + 0.104 * ue;
      let nt = I - 0.734;
      let Qe = w + j * (fe ? 0.05 : 0.37);
      let lt = fe ? -4.91 : nt - 0.038;
      train.rod([ke, nt, w], [ke, lt, Qe], 0.091, W, 8);
      train.rod([ke, lt, Qe], [ke, -5.335, Qe + 0.068 * j], 0.076, W, 8);
      Pe(train, ke, -5.335, Qe + 0.139 * j, 0.075, 0.056, 0.141, we);
    }
  }
  function _e(L) {
    let w = [];
    let j = [];
    let fe = [];
    let Ne = [[0, -2.86], [0.36, -2.863], [0.71, -2.88], [1.024, -2.92], [1.173, -2.963], [1.284, -3.012], [1.344, -3.079], [1.385, -3.153], [1.39, -3.194]];
    let Ve = Ne.slice(1).reverse().map(([X, ye]) => [-X, ye]).concat(Ne);
    for (let X = 0; X < Ve.length; X++) {
      let [ye, ue] = Ve[X];
      w.push(L - ne / 2, ue, 13 + ye, L + ne / 2, ue, 13 + ye);
      j.push(0, X / (Ve.length - 1), 1, X / (Ve.length - 1));
      let he = X * 2;
      if (X) {
        fe.push(he - 2, he, he - 1, he - 1, he, he + 1);
      }
    }
    let I = new BufferGeometry();
    I.setIndex(fe);
    I.setAttribute("position", new Float32BufferAttribute(w, 3));
    I.setAttribute("uv", new Float32BufferAttribute(j, 2));
    I.computeVertexNormals();
    train.root.add(new Mesh(I, Y));
    train.box(L, -3.159, 13, ne - 0.032, 0.106, 2.68, tt);
    for (let X of [-1.055, -0.88, -0.7, -0.52, -0.34, 0.34, 0.52, 0.7, 0.88, 1.055]) train.box(L, -2.845 - 0.075 * X * X, 13 + X, ne - 0.25, 0.027, 0.036, oe);
    for (let X of [-1, 1]) {
      train.box(L, -3.232, H + X * 0.961, ne - 0.61, 0.057, 0.17, Re);
      train.box(L, -3.224, H + X * 0.671, ne - 0.47, 0.038, 0.082, Se);
      train.rod([L - ne * 0.453, -3.426, 13 + X * 0.616], [L + ne * 0.453, -3.426, 13 + X * 0.616], 0.018, Se);
      for (let ye = -6; ye <= 6; ye += 1.5) train.rod([L + ye, -3.236, 13 + X * 0.683], [L + ye, -3.426, 13 + X * 0.616], 0.016, Se);
    }
  }
  let Ye = new Shape();
  Ye.moveTo(0, 0);
  Ye.lineTo(0.09, 0);
  Ye.absarc(0.09, 0.09, 0.09, -PI * 0.5, -PI, true);
  Ye.lineTo(0, 0);
  let et = new ShapeGeometry(Ye, 6);
  let je = mat(1448219, {
    side: DoubleSide,
    roughness: 0.64
  });
  function zt(L, w, j, fe, Ne, Ve, I, X) {
    let ye = Ne + Ve * 0.5;
    let ue = j + I * 0.012;
    for (let he of [-1, 1]) {
      L.box(w + he * (fe * 0.5 - 0.019), ye, ue, 0.043, Ve, 0.053, ze);
      L.box(w, Ne + Ve * 0.5 + he * (Ve * 0.5 - 0.021), ue, fe - 0.025, 0.043, 0.055, ze);
      L.box(w + he * (fe * 0.5 + 0.007), ye, ue + 0.006 * I, 0.016, Ve + 0.037, 0.029, $);
      L.box(w, ye + he * (Ve * 0.5 + 0.007), ue + 0.006 * I, fe + 0.028, 0.016, 0.029, $);
    }
    for (let he of [-1, 1]) for (let ke of [-1, 1]) {
      let nt = new Mesh(et, je);
      nt.position.set(w + he * (fe * 0.5 - 0.039), ye + ke * (Ve * 0.5 - 0.039), ue + 0.017 * I);
      nt.scale.set(-he, -ke, 1);
      L.root.add(nt);
    }
    if (X) {
      L.box(w, ye + 0.161, ue, fe, 0.039, 0.058, P);
    }
    panel(L, w, ye, j, fe - 0.048, Ve - 0.045, He, I < 0 ? PI : 0);
  }
  function at(L, w, j) {
    for (let fe of [-1, 1]) {
      let Ne = j < 0 ? doors[fe < 0 ? 0 : 1] : train;
      let Ve = L + fe * 0.377;
      let I = w - j * 0.066;
      Ne.box(Ve, -4.947, I, 0.75, 0.875, 0.048, Y);
      Ne.box(Ve, -3.404, I, 0.75, 0.183, 0.048, Y);
      for (let X of [-1, 1]) Ne.box(Ve + X * 0.326, -4.005, I, 0.096, 1.073, 0.048, Y);
      zt(Ne, Ve, I, 0.566, -4.522, 1.036, j, false);
      Ne.box(Ve - fe * 0.363, -4.348, I + j * 0.023, 0.025, 2.068, 0.027, ze);
      Ne.box(Ve, -4.742, I + j * 0.025, 0.186, 0.012, 0.012, P);
      Ne.cyl(Ve, -4.661, I + j * 0.033, 0.047, 0.047, 0.008, 11815466, 12, PI / 2);
      train.box(L + fe * 0.773, -4.34, w - 0.018 * j, 0.048, 2.106, 0.111, $);
      train.box(L + fe * 0.799, -4.34, w + 0.008 * j, 0.015, 2.13, 0.025, ze);
    }
    train.box(L, -5.392, w - 0.031 * j, 1.59, 0.039, 0.15, $);
    train.box(L, -3.249, w - 0.018 * j, 1.566, 0.159, 0.084, Y);
    train.box(L, -3.324, w + 0.029 * j, 1.564, 0.024, 0.028, ze);
    train.box(L, -3.249, w + 0.029 * j, 0.247, 0.061, 0.023, P);
    train.box(L, -3.246, w + 0.045 * j, 0.189, 0.028, 0.013, Ke);
  }
  function Ct(L, w, j) {
    let fe = H + w * ie;
    let Ne = w > 0 ? 0 : PI;
    let Ve = [0.125, 0.5, 0.875].map(I => ne * I);
    for (let I of Ve) at(L - I, fe, w);
    for (let I = 0; I < 4; I++) {
      let X = I === 0 ? 0 : Ve[I - 1] + 0.774;
      let ye = I === 3 ? ne : Ve[I] - 0.774;
      let ue = ye - X;
      let he = L - (X + ye) * 0.5;
      let ke = I === 1 || I === 2;
      let nt = ke ? [he - 0.848, he + 0.848] : [he];
      let Qe = ke ? 1.468 : 0.736;
      let lt = -4.521;
      let ct = -3.584;
      train.box(he, -5.055, fe, ue, 1.068, 0.044, Y);
      train.box(he, -3.377, fe, ue, 0.414, 0.044, Y);
      let dt = he - 0.5 * ue;
      for (let Bt of nt) {
        let ot = Bt - Qe * 0.5 - dt;
        train.box(dt + 0.5 * ot, (ct + lt) * 0.5, fe, ot, ct - lt, 0.044, Y);
        zt(train, Bt, fe, Qe, lt, ct - lt, w, ke);
        dt = Bt + Qe * 0.5;
      }
      train.box((dt + he + ue * 0.5) * 0.5, (ct + lt) * 0.5, fe, he + 0.5 * ue - dt, ct - lt, 0.044, Y);
      for (let Bt = 0; Bt < 6; Bt++) {
        let ot = -5.36 + 0.128 * Bt;
        train.box(he, ot, fe + w * 0.024, ue - 0.048, 0.054, 0.033, oe);
        train.box(he, ot + 0.029, fe + w * 0.045, ue - 0.052, 0.012, 0.018, $);
      }
      if (ke) {
        let Bt = I === 1 ? 1 : -1;
        if (I === 1) {
          panel(train, he + Bt * 1.857, -3.895, fe + 0.028 * w, 0.381, 0.185, Ue[j], Ne);
          panel(train, he + Bt * 1.855, -4.14, fe + 0.029 * w, 0.314, 0.191, qe, Ne);
        }
        if (I === 1) {
          panel(train, he, -3.389, fe + w * 0.026, 1.433, 0.262, Ge, Ne);
        } else {
          panel(train, he, -3.394, fe + w * 0.026, 1.62, 0.195, rt, Ne);
        }
        if (I === 2) {
          panel(train, he - Bt * 1.847, -3.955, fe + w * 0.026, 0.287, 0.287, We, Ne);
        }
        for (let ot of [-1, 1]) {
          train.box(he + ot * 1.657, -4.35, fe + 0.028 * w, 0.013, 2.352, 0.016, P);
          for (let Gt = 0; Gt < 4; Gt++) train.cyl(he + ot * 1.657, -3.505 - Gt * 0.328, fe + 0.043 * w, 0.014, 0.014, 0.015, $, 6, PI / 2);
        }
        train.box(he, -4.964, fe - w * 0.395, 3.82, 0.129, 0.481, $e);
        train.box(he, -4.734, fe - w * 0.165, 3.82, 0.451, 0.101, $e, -0.15 * w);
        train.box(he, -5.169, fe - w * 0.368, 3.745, 0.316, 0.29, P);
        train.box(he, -4.654, fe - w * 0.104, 3.81, 0.149, 0.068, tt);
        train.box(he, -4.521, fe - w * 0.091, 3.813, 0.033, 0.128, Se);
        train.box(he, -3.472, fe - w * 0.096, 3.85, 0.17, 0.198, tt);
        for (let ot = -3; ot <= 3; ot++) train.box(he + ot * 0.551, -4.891, fe - w * 0.383, 0.018, 0.017, 0.46, Se);
        for (let ot of [-1, 1]) {
          let Gt = he + ot * 1.854;
          train.rod([Gt, -5.389, fe - w * 0.783], [Gt, -3.255, fe - w * 0.783], 0.022, Se);
          train.rod([Gt, -4.58, fe - w * 0.783], [Gt, -4.58, fe - w * 0.151], 0.021, Se);
        }
        if (w < 0 || I === 2) {
          Ze(he + (I === 2 ? 0.516 : -0.44), fe - w * 0.39, -w);
        }
        if (w < 0 && I === 1) {
          Ze(he + 1.104, fe - w * 0.39, -w);
        }
      }
    }
    train.box(L - ne * 0.5, -5.543, fe, ne - 0.034, 0.064, 0.061, $);
    train.box(L - ne * 0.5, -3.188, fe, ne - 0.043, 0.058, 0.085, $);
  }
  let wt = signMap(256, 256, (L, w, j) => {
    fill(L, "#121b1b", 0, 0, w, j);
    D(L, paint, 128, 128, 120);
    text(L, route, 128, 140, 191, ink);
  }, 1, 1.74);
  let At = signMap(192, 264, (L, w, j) => {
    fill(L, gradient(L, 0, 0, w, j, [[0, "#080c11"], [0.53, "#1d3036"], [0.7, "#685948"], [0.75, "#353c3c"], [1, "#121b20"]]), 0, 0, w, j);
    fill(L, "#fff3d025", 0, 24, 154, 4);
    fill(L, "#fff8e63a", 0, 30, 145, 3);
    fill(L, "#0d111799", 0, j - 47, w, 47);
    fill(L, "#fff1c019", 0, j - 48, w, 2);
    L.translate(68, -52);
    L.rotate(0.28);
    fill(L, "#eecf8e15", 0, 0, 27, 320);
    fill(L, "#eecf8e0e", 40, 0, 16, 320);
  });
  let flares = [];
  for (let L = 0; L < 2; L++) {
    let w = -L * x;
    let j = w - ne / 2;
    _e(j);
    train.box(j, -5.496, H, ne, 0.198, 2.788, Y);
    train.box(j, -5.608, H, ne - 0.032, 0.123, 2.615, P);
    train.box(j, -5.805, H, ne - 1.1, 0.31, 1.79, W);
    train.box(j, -5.391, H, ne - 0.04, 0.026, 2.63, 5328196);
    for (let fe of [-1, 1]) {
      Ct(w, fe, L);
      let Ne = j + fe * (ne * 0.5 - 0.046);
      train.box(Ne, -4.212, 13, 0.094, 2.455, 2.634, Y);
      train.box(Ne, -3.051, 13, 0.074, 0.214, 2.38, oe);
      train.box(Ne, -2.949, 13, 0.074, 0.123, 1.912, oe);
      train.box(Ne - fe * 0.077, -4.289, 13, 0.042, 2.165, 0.801, tt);
      train.box(Ne - fe * 0.098, -3.966, 13, 0.044, 0.942, 0.507, Te);
      for (let Ve of [-1, 1]) train.box(Ne, -4.304, 13 + Ve * 1.331, 0.102, 2.399, 0.117, $);
    }
    Ze(w - 3.157, 13.211, -1, true);
    Ze(w - 11.907, 12.676, 1, true);
    for (let fe of [2.4, 12.8]) {
      let Ne = w - fe;
      train.box(Ne, -5.891, H, 2.45, 0.298, 1.516, P);
      train.box(Ne, -2.845, H, 1.956, 0.149, 1.508, P);
      for (let Ve = 0; Ve < 14; Ve++) train.box(Ne - 0.827 + Ve * 0.128, -2.751, H, 0.057, 0.065, 1.251, oe);
      for (let Ve of [-1, 1]) {
        train.box(Ne, -2.799, H + Ve * 0.708, 1.944, 0.117, 0.075, $);
        train.box(Ne, -5.848, H + Ve * 1.039, 2.266, 0.174, 0.127, P);
        for (let I of [-1, 1]) {
          train.cyl(Ne + I * 0.376, -5.948, H + Ve * 1.042, 0.124, 0.121, 0.283, W, 10);
          for (let X = 0; X < 4; X++) train.cyl(Ne + I * 0.376, -5.862 - X * 0.055, H + Ve * 1.042, 0.144, 0.144, 0.022, oe, 10);
        }
      }
      for (let Ve of [-0.771, 0.771]) {
        let I = Ne + Ve;
        let X = train.group();
        X.root.position.set(I, -6.45 + trainWheelRadius, H);
        X.root.name = "Rolling wheelset";
        wheels.push(X.root);
        X.cyl(0, 0, 0, 0.087, 0.087, 2.12, ft, 10, PI * 0.5);
        for (let ye of [-1, 1]) {
          let ue = ye * 0.7175;
          X.cyl(0, 0, ue, trainWheelRadius, trainWheelRadius, 0.133, pe, 28, PI * 0.5);
          X.cyl(0, 0, ue - ye * 0.074, trainWheelRadius + 0.024, trainWheelRadius + 0.024, 0.023, pe, 28, PI * 0.5);
          X.cyl(0, 0, ue + ye * 0.074, 0.311, 0.311, 0.062, ft, 24, PI * 0.5);
          X.cyl(0, 0, ue + ye * 0.146, 0.124, 0.124, 0.126, Ie, 12, PI * 0.5);
          for (let he = 0; he < 6; he++) {
            let ke = he * PI / 3;
            X.cyl(Math.cos(ke) * 0.206, Math.sin(ke) * 0.206, ue + ye * 0.116, 0.033, 0.033, 0.025, Ie, 6, PI * 0.5);
          }
          X.box(0.089, 0.164, ue + ye * 0.127, 0.027, 0.107, 0.008, Ie, 0, 0, -0.5);
        }
      }
    }
    for (let fe of [4.84, 6.4, 8.23, 10.18]) {
      train.box(w - fe, -5.937, H, 1.23, 0.45, 2.39, P);
      train.box(w - fe, -5.937, H + 1.204, 1.15, 0.36, 0.04, 5657419);
      panel(train, w - fe, -5.948, H + 1.232, 1.047, 0.249, rt);
      train.box(w - fe, -5.728, H + 1.206, 1.221, 0.038, 0.086, oe);
      train.box(w - fe, -6.14, H + 1.206, 1.221, 0.032, 0.086, P);
    }
    if (L === 0) {
      train.box(w - ne - 0.19, -4.433, H, 0.394, 2.2, 1.58, ze);
      for (let fe = 0; fe < 4; fe++) train.box(w - ne - 0.05 - 0.091 * fe, -4.432, H, 0.039, 2.23, 1.72, P);
    }
  }
  for (let L of [-1, 1]) {
    let w = L === 1 ? 0 : -x - ne;
    let j = Ne => w + L * Ne;
    let fe = L * PI / 2;
    train.box(j(0.018), -4.315, 13, 0.116, 2.47, 2.546, Y);
    for (let Ne of [-1, 1]) {
      train.box(j(0.073), -4.301, 13 + Ne * 1.24, 0.121, 2.41, 0.129, oe, 0, Ne * L * 0.44);
      train.rod([j(0.118), -4.571, 13 + Ne * 1.174], [j(0.118), -5.333, 13 + Ne * 1.174], 0.021, $);
      for (let Ve = 0; Ve < 4; Ve++) train.cyl(j(0.15), -4.76 - 0.181 * Ve, 13 + Ne * 1.161, 0.015, 0.015, 0.023, $, 7, 0, 0, PI / 2);
      train.box(j(0.162), -3.557, 13 + Ne * 0.813, 0.055, 0.051, 0.671, oe);
      train.box(j(0.156), -3.415, 13 + Ne * 0.813, 0.061, 0.094, 0.476, ze);
      train.cyl(j(0.199), -3.413, 13 + Ne * 0.855, 0.037, 0.037, 0.039, L > 0 ? ze : xe, 10, 0, 0, PI / 2);
    }
    train.box(j(0.162), -5.519, 13, 0.131, 0.076, 2.206, $);
    train.box(j(0.105), -3.078, 13, 0.126, 0.071, 2.32, P);
    train.box(j(0.103), -3.018, 13, 0.119, 0.044, 2.15, oe);
    train.box(j(0.08), -3.914, 13, 0.045, 1.639, 2.453, Te);
    train.box(j(0.126), -4.318, 13, 0.075, 2.249, 0.783, oe);
    train.box(j(0.17), -4.286, 13, 0.036, 2.146, 0.676, P);
    train.box(j(0.193), -4.393, 13, 0.039, 1.864, 0.601, Y);
    train.box(j(0.221), -4.03, 13, 0.028, 1.056, 0.482, ze);
    panel(train, j(0.24), -4.03, 13, 0.403, 0.984, At, fe);
    train.box(j(0.229), -4.71, 13.163, 0.048, 0.043, 0.139, $);
    for (let Ne of [-1, 1]) {
      let Ve = 13 + Ne * 0.815;
      train.box(j(0.12), -4.052, Ve, 0.063, 1.16, 0.692, ze);
      panel(train, j(0.157), -4.051, Ve, 0.603, 1.051, At, fe);
      train.rod([j(0.179), -4.52, Ve - 0.238], [j(0.179), -3.952, Ve + 0.151], 0.014, P, 6);
      train.box(j(0.116), -4.965, Ve, 0.103, 0.394, 0.588, P);
      for (let I of [-1, 1]) {
        let X = Ve + Ne * I * 0.139;
        train.cyl(j(0.183), -4.966, X, 0.122, 0.122, 0.057, oe, 16, 0, 0, PI / 2);
        train.cyl(j(0.223), -4.966, X, 0.089, 0.089, 0.042, I === L ? L > 0 ? Be : xe : ze, 16, 0, 0, PI / 2);
      }
      train.box(j(0.116), -5.337, Ve, 0.12, 0.071, 0.71, P);
      train.rod([j(0.2), -4.753, 13 + Ne * 0.444], [j(0.2), -5.316, 13 + Ne * 0.444], 0.022, $, 8);
      if (L === 1) {
        flares.push(train.glow(j(0.301), -4.966, Ve + Ne * 0.139, 16767381, 2.05, 0.65));
      }
    }
    for (let Ne = 0; Ne < 4; Ne++) train.box(j(0.146), -5.401 - Ne * 0.042, 13, 0.15, 0.013, 2.172, oe);
    train.box(j(0.115), -5.622, 13, 0.158, 0.239, 2.326, W);
    train.box(j(0.269), -5.779, 13, 0.458, 0.211, 0.34, P);
    train.box(j(0.5), -5.759, 13, 0.05, 0.259, 0.461, ze);
    train.box(j(0.2), -3.21, 13, 0.111, 0.532, 0.543, ze);
    panel(train, j(0.263), -3.21, 13, 0.479, 0.479, wt, fe);
    panel(train, j(0.155), -3.239, 13.806, 0.425, 0.153, Ue[L > 0 ? 0 : 1], fe);
  }
  let headlamp = new SpotLight(16768932, 32, 12, 0.61, 0.74, 1.83);
  headlamp.position.set(0.347, -4.96, 13);
  headlamp.target.position.set(6.25, -6.435, 13);
  kit.root.add(headlamp, headlamp.target);
  return {
    exitSign: U,
    glazed,
    fittings,
    train: train.root,
    doors: doors.map(side => side.root),
    wheels: wheels,
    flares: flares,
    headlamp: headlamp
  };
}
export { buildStation }
