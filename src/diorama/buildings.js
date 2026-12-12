// The six Spring Street buildings. Window atlases, storefronts, fire escapes and rooftop details.
// Spring Street After Dark · See THIRD_PARTY.md.
import {BufferGeometry,CanvasTexture,Color,DoubleSide,Float32BufferAttribute,Mesh,MeshBasicMaterial,MeshStandardMaterial,NoColorSpace,PlaneGeometry,RepeatWrapping,SRGBColorSpace,Texture,Vector2} from 'three'

function buildBuildings(kit) {
  let {
    box: box,
    cyl: cyl,
    rod: rod,
    mat: mat,
    root: root,
    images = {}
  } = kit;
  let PI = Math.PI;
  let TAU = 2 * PI;
  let seed = 961385;
  let random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  let randomInt = pe => Math.floor(random() * pe);
  let choose = pe => pe[randomInt(pe.length)];
  let byte = pe => Math.max(0, Math.min(255, Math.round(pe)));
  let rgb = (pe, Ie = 0) => "rgb(" + pe.map(te => byte(te + Ie)).join(",") + ")";
  function context(pe, Ie) {
    let te = document.createElement("canvas");
    te.width = pe;
    te.height = Ie;
    return te.getContext("2d");
  }
  function texture(pe) {
    let Ie = new CanvasTexture(pe.canvas);
    Ie.colorSpace = SRGBColorSpace;
    Ie.anisotropy = 4;
    return Ie;
  }
  function flat(pe, Ie = 1) {
    return new MeshBasicMaterial({
      map: texture(pe),
      color: new Color().setScalar(Ie)
    });
  }
  function vignette(pe, Ie, te, De, Pe, ge) {
    pe.save();
    pe.translate(Ie, te);
    pe.scale(De, Pe);
    let Ze = pe.createRadialGradient(0, 0, 0, 0, 0, 1);
    Ze.addColorStop(0, ge);
    Ze.addColorStop(1, "rgba(0,0,0,0)");
    pe.fillStyle = Ze;
    pe.fillRect(-1, -1, 2, 2);
    pe.restore();
  }
  function grain(pe, Ie = 10) {
    let {
      width: te,
      height: De
    } = pe.canvas;
    let Pe = pe.getImageData(0, 0, te, De);
    let ge = Pe.data;
    for (let Ze = 0; Ze < ge.length; Ze += 4) {
      let _e = (random() - 0.5) * Ie;
      ge[Ze] += _e;
      ge[Ze + 1] += _e;
      ge[Ze + 2] += _e;
    }
    pe.putImageData(Pe, 0, 0);
  }
  function gradient(pe, Ie, te, De, Pe, ...ge) {
    let Ze = pe.createLinearGradient(Ie, te, De, Pe);
    ge.forEach((_e, Ye) => Ze.addColorStop(Ye / (ge.length - 1), _e));
    return Ze;
  }
  let D = mat(2368294, {
    metalness: 0.52,
    roughness: 0.55
  });
  let S = mat(5718326, {
    metalness: 0.5,
    roughness: 0.55
  });
  let R = mat(6648186, {
    metalness: 0.48,
    roughness: 0.51
  });
  let E = mat(8947843, {
    metalness: 0.36,
    roughness: 0.63
  });
  let G = mat(1579293, {
    roughness: 0.82
  });
  let P = mat(3553600, {
    roughness: 0.49
  });
  let W = mat(9667961, {
    roughness: 0.84
  });
  let Q = mat(11838613, {
    roughness: 0.85
  });
  let re = mat(9067850, {
    roughness: 0.8
  });
  let k = mat(6566690, {
    roughness: 0.8
  });
  let le = mat(7819321, {
    roughness: 0.85
  });
  let oe = mat(2506040, {
    roughness: 0.68
  });
  let me = mat(7876137, {
    roughness: 0.73
  });
  let Fe = mat(11963221, {
    roughness: 0.8
  });
  let se = kit.lit(16761717, 2.9);
  let ae = mat(6043953);
  let Me = [re, W, Q, k, W, re];
  let Ce = [W, re, Q, W, re, W];
  let be = [[142, 76, 56], [111, 63, 48], [159, 125, 87], [110, 63, 48], [135, 74, 55], [144, 69, 49]];
  let de = [5.75, 6.1, 4.85, 5.7, 5.5, 6.8];
  let heights = [14.56, 15.54, 13.82, 15.12, 13.92, 15.9];
  let floors = [4, 4, 3, 4, 3, 4];
  let v = [3.48, 3.78, 3.28, 3.57, 3.38, 3.8];
  let U = [oe, S, me, oe, S, me];
  let ee = mat(3816506, {
    roughness: 0.56,
    metalness: 0.4
  });
  let N = mat(6771271, {
    roughness: 0.74
  });
  let J = mat(5660246, {
    metalness: 0.35,
    roughness: 0.54
  });
  let O = mat(2301467, {
    roughness: 0.62,
    metalness: 0.25
  });
  let K = mat(9662798, {
    roughness: 0.42,
    metalness: 0.54
  });
  let z = mat(4999235, {
    roughness: 0.68,
    metalness: 0.34
  });
  let F = mat(1578005);
  let b = kit.lit(16758885, 2.12);
  let T = mat(9415862, {
    metalness: 0.35,
    roughness: 0.17,
    transparent: true,
    opacity: 0.078,
    depthWrite: false
  });
  let V = mat(5719094, {
    emissive: 9784869,
    emissiveIntensity: 0.48,
    roughness: 0.31
  });
  let Z = [ee, N, W, k, N, J];
  function windowAtlas() {
    let pe = images.windows ? 176 : 128;
    let Ie = images.windows ? 264 : 192;
    let te = context(pe * 8, Ie * 4);
    for (let De = 0; De < 32; De++) {
      te.save();
      te.translate(De % 8 * pe, Math.floor(De / 8) * Ie);
      te.beginPath();
      te.rect(0, 0, pe, Ie);
      te.clip();
      let Pe = De < 16;
      if (images.windows) {
        let _e = images.windows.width / 4;
        let Ye = images.windows.height / 4;
        let et = 0.038 * _e;
        let je = 0.029 * Ye;
        if (De % 16 >= 8 && (te.translate(pe, 0), te.scale(-1, 1)), te.drawImage(images.windows, De % 4 * _e + et, (Math.floor(De % 8 / 4) + (Pe ? 0 : 2)) * Ye + je, _e - 2 * et, Ye - 2 * je, 0, 0, pe, Ie), !Pe) {
          te.fillStyle = "rgba(2,7,13,.14)";
          te.fillRect(0, 0, pe, Ie);
          te.fillStyle = gradient(te, 0, 0, pe * 0.21, Ie, "rgba(74,96,117,.18)", "rgba(39,56,74,.047)", "rgba(2,4,9,.46)");
        } else {
          let zt = De % 5 * 0.052;
          te.fillStyle = gradient(te, 0, 0, 0, Ie, "rgba(11,6,1,.24)", "rgba(103,39,5," + zt + ")", "rgba(24,12,4,.23)");
        }
        if (te.fillRect(0, 0, pe, Ie), De % 4 === 0 || De % 7 === 0) {
          let zt = 32 + randomInt(90);
          te.fillStyle = Pe ? "rgba(57,32,23,.46)" : "rgba(6,9,11,.4)";
          te.fillRect(0, 0, pe, zt);
          te.fillStyle = Pe ? "rgba(246,196,123,.18)" : "rgba(57,67,77,.27)";
          for (let at = 4; at < zt; at += 5) te.fillRect(0, at, pe, 1.5);
        }
        te.restore();
        continue;
      }
      te.scale(pe / 128, Ie / 192);
      let ge = choose(Pe ? [[232, 145, 72], [245, 183, 108], [213, 131, 72], [202, 145, 97], [242, 164, 85], [255, 207, 146]] : [[25, 35, 43], [20, 24, 35], [34, 41, 55], [28, 35, 42]]);
      if (te.fillStyle = gradient(te, 0, 0, pe, Ie, rgb(ge, -16), rgb(ge, Pe ? 9 : -5), rgb(ge, Pe ? -64 : -13)), te.fillRect(0, 0, pe, Ie), Pe) {
        if (vignette(te, 24 + randomInt(80), 30 + randomInt(65), 85, 123, "rgba(255,222,156,.9)"), te.fillStyle = "rgba(120,56,20,.38)", te.fillRect(0, randomInt(25) + 5, pe, 4), te.fillRect(20 + randomInt(80), 0, 3, Ie), random() < 0.48) {
          let _e = randomInt(88) + 10;
          te.fillStyle = "#573225";
          te.fillRect(_e, 105, 3, 72);
          te.fillStyle = "#fff0c9";
          te.beginPath();
          te.moveTo(_e - 9, 85);
          te.lineTo(_e + 10, 85);
          te.lineTo(_e + 17, 110);
          te.lineTo(_e - 15, 110);
          te.fill();
          vignette(te, _e, 104, 34, 44, "rgba(255,234,158,.9)");
        }
        te.fillStyle = "rgba(52,31,27,.74)";
        for (let _e = 0; _e < 7; _e++) te.fillRect(randomInt(pe) - 20, Ie - 6 - randomInt(45), randomInt(40) + 8, 59);
        if (random() < 0.5) {
          let _e = randomInt(2) * 65 + 17;
          let Ye = 89 + randomInt(37);
          te.fillStyle = "rgba(34,26,24,.8)";
          te.beginPath();
          te.ellipse(_e, Ye, 10, 13, 0, 0, TAU);
          te.fill();
          te.beginPath();
          te.ellipse(_e, Ye + 44, 19, 31, 0, 0, TAU);
          te.fill();
        }
      } else {
        for (let _e = 0; _e < 10; _e++) {
          let Ye = randomInt(145);
          let et = randomInt(Ie);
          te.fillStyle = "rgba(196,155,110,.15)";
          te.fillRect(Ye, et, 2 + randomInt(7), 3 + randomInt(12));
        }
        te.fillStyle = gradient(te, 0, 0, 0, Ie, "rgba(108,143,174,.35)", "rgba(34,50,71,.16)", "rgba(2,2,5,.5)");
        te.fillRect(0, 0, pe, Ie);
      }
      for (let _e of [-1, 1]) {
        let Ye = _e === -1 ? 0 : pe;
        let et = randomInt(34) + 5;
        for (let je = 0; je < et; je += 4) {
          te.fillStyle = Pe ? "rgba(80,37,26," + (0.17 + random() * 0.49) + ")" : "rgba(3,7,13,.39)";
          te.fillRect(Ye + _e * je, 0, _e * 4, Ie);
        }
      }
      let Ze = randomInt(5) === 0 ? 145 : randomInt(84);
      te.fillStyle = Pe ? "rgba(96,62,38,.54)" : "rgba(7,12,17,.59)";
      te.fillRect(0, 0, pe, Ze);
      for (let _e = 2; _e < Ze; _e += 5) {
        te.fillStyle = "rgba(23,19,16,.23)";
        te.fillRect(0, _e, pe, 2);
      }
      te.fillStyle = "#201e1f";
      te.fillRect(0, 91, pe, 7);
      if (De % 3 === 0) {
        te.fillRect(pe * 0.5, 0, 4, Ie);
      }
      te.fillStyle = "rgba(1,2,7,.52)";
      te.fillRect(0, 0, 7, Ie);
      te.fillRect(0, 0, pe, 6);
      te.fillRect(pe - 6, 0, 6, Ie);
      te.restore();
    }
    grain(te, 9);
    return flat(te, images.windows ? 3.15 : 1.1);
  }
  let windows = windowAtlas();
  let _ = [];
  function quad(pe, Ie, te, De, Pe, ge, Ze, _e = -1) {
    let Ye = _[_e + 1];
    if (!Ye) {
      if (Ye = new PlaneGeometry(1, 1), _e >= 0) {
        let je = Ye.attributes.uv;
        for (let zt = 0; zt < je.count; zt++) je.setXY(zt, (_e % 8 + 0.02 + 0.96 * je.getX(zt)) / 8, (3 - Math.floor(_e / 8) + 0.014 + 0.972 * je.getY(zt)) / 4);
      }
      _[_e + 1] = Ye;
    }
    let et = new Mesh(Ye, Ze);
    et.position.set(pe, Ie, te);
    et.scale.set(De, Pe, 1);
    et.rotation.y = ge;
    root.add(et);
  }
  function facade(pe, Ie, te) {
    let De = Math.cos(te);
    let Pe = Math.sin(te);
    let ge = (et, je, zt) => [pe + De * et + Pe * zt, je, Ie + De * zt - Pe * et];
    return {
      xyz: ge,
      box: (et, je, zt, at, Ct, wt, At) => box(...ge(et, je, zt), at, Ct, wt, At, 0, te),
      quad: (et, je, zt, at, Ct, wt, At) => quad(...ge(et, je, zt), at, Ct, te, wt, At),
      line: (et, je, zt, at = D) => rod(ge(...et), ge(...je), zt, at, 6),
      yaw: te
    };
  }
  let textures = {};
  function tile(pe, Ie, te, De = 0, Pe = 0, ge = false) {
    if (!images[pe]) return null;
    if (!textures[pe]) {
      let _e = new Texture(images[pe]);
      if (ge) {
        _e.colorSpace = SRGBColorSpace;
      }
      _e.wrapS = _e.wrapT = RepeatWrapping;
      _e.anisotropy = 4;
      _e.needsUpdate = true;
      textures[pe] = _e;
    }
    let Ze = textures[pe].clone();
    Ze.repeat.set(Ie, te);
    Ze.offset.set(De, Pe);
    return Ze;
  }
  function brickwork(pe, Ie, te, De, Pe, ge, Ze) {
    let _e = Ze ? 46 : 102;
    let Ye = Math.ceil(pe * _e);
    let et = Math.ceil(Ie * _e);
    let je = context(Ye, et);
    let zt = be[te];
    let at = et / Math.round(Ie / 0.086);
    let Ct = Ye / Math.round(pe / 0.243);
    je.fillStyle = rgb(zt, 29);
    je.fillRect(0, 0, Ye, et);
    for (let Xe = 0; Xe <= et / at; Xe++) {
      let L = Xe * at;
      let w = randomInt(9) - 5;
      for (let j = Xe % 2 * Ct / 2 - Ct; j < Ye; j += Ct) {
        let fe = w + (random() - 0.5) * 35 + (random() < 0.03 ? -27 : 0);
        je.fillStyle = rgb(zt, fe);
        je.fillRect(j, L, Ct - 0.75, at - 0.75);
        je.fillStyle = "rgba(36,13,9,.28)";
        je.fillRect(j, L + at - 1.22, Ct, 0.9);
      }
    }
    let wt = null;
    if (images.brick) {
      let Xe = images.brick2 && (te === 0 || te === 3 || te === 5);
      let L = Xe ? images.brick2 : images.brick;
      let w = _e * (Xe ? 1.346 : 1.276);
      je.globalCompositeOperation = "source-over";
      je.globalAlpha = 0.947;
      let j = -randomInt(Math.round(0.94 * w));
      wt = tile(Xe ? "brick2N" : "brickN", Ye / w, et / w, -j / w, 0.37 - et / w);
      for (let fe = -w * 0.63; fe < et; fe += w) for (let Ne = j; Ne < Ye; Ne += w) je.drawImage(L, Ne, fe, w + 0.4, w + 0.4);
      je.globalAlpha = 1;
      je.globalCompositeOperation = "multiply";
      je.fillStyle = ["#dfd3cb", "#b39488", "#d1c9bb", "#bcb1b3", "#b48975", "#efc4b8"][te];
      je.fillRect(0, 0, Ye, et);
      je.globalCompositeOperation = "source-over";
      if (te === 2) {
        je.fillStyle = "rgba(134,115,90,.45)";
        je.fillRect(0, 0, Ye, et);
      }
    }
    for (let Xe = 0; Xe < 145; Xe++) {
      let L = randomInt(Ye);
      let w = randomInt(et);
      vignette(je, L, w, randomInt(62) + 10, randomInt(168) + 8, random() > 0.3 ? "rgba(16,11,10,.12)" : "rgba(217,172,123,.14)");
    }
    let At = Ye / pe;
    let St = et / Ie;
    for (let Xe = 0; Xe < 185; Xe++) {
      let L = randomInt(Ye);
      let w = randomInt(et);
      let j = 0.14 * St + random() * 1.91 * St;
      je.fillStyle = gradient(je, 0, w, 0, w + j, "rgba(19,13,10,.19)", "rgba(21,14,8,0)");
      je.fillRect(L, w, 1 + randomInt(7), j);
    }
    for (let Xe = 0; Xe < De; Xe++) {
      let L = et - (3.6 + (Xe + 0.5) * Pe) * St;
      for (let w of ge) {
        let j = (w + pe / 2) * At;
        je.fillStyle = gradient(je, 0, L + 0.86 * St, 0, L + 1.32 * St, "rgba(28,13,10,.79)", "rgba(19,12,13,0)");
        je.fillRect(j - 0.67 * At, L + 0.86 * St, At * 1.34, 0.46 * St);
        je.fillStyle = "rgba(12,8,7,.68)";
        je.fillRect(j - 0.59 * At, L - 0.98 * St, 1.18 * At, 1.97 * St);
        for (let fe of [-0.5, -0.38, 0.35, 0.52]) {
          let Ne = L + 1.02 * St;
          let Ve = (0.25 + random() * 0.5) * St;
          je.fillStyle = gradient(je, 0, Ne, 0, Ne + Ve, "rgba(15,10,8,.31)", "rgba(15,10,8,0)");
          je.fillRect(j + At * fe, Ne, 0.036 * At, Ve);
        }
      }
    }
    for (let Xe of [0, Ye]) {
      je.fillStyle = gradient(je, Xe, 0, Xe + (Xe ? -1 : 1) * 0.52 * At, 0, "rgba(24,13,10,.54)", "rgba(14,13,13,0)");
      je.fillRect(Xe, 0, (Xe ? -1 : 1) * 0.52 * At, et);
    }
    je.fillStyle = gradient(je, 0, 0, 0, 0.79 * St, "rgba(3,2,3,.85)", "rgba(3,3,4,0)");
    je.fillRect(0, 0, Ye, 0.79 * St);
    je.fillStyle = gradient(je, 0, et, 0, et - 4.5 * St, "rgba(12,10,10,.67)", "rgba(21,16,14,0)");
    je.fillRect(0, et - 4.5 * St, Ye, 4.5 * St);
    grain(je, 10);
    let bt = texture(je);
    return new MeshStandardMaterial({
      map: bt,
      roughness: 0.78,
      normalMap: wt,
      normalScale: new Vector2(0.78, 0.78),
      emissive: 16777215,
      emissiveMap: bt,
      emissiveIntensity: 0.134
    });
  }
  function upperFloors(pe, Ie, te, De, Pe = false) {
    let {
      box: ge,
      quad: Ze,
      line: _e,
      xyz: Ye
    } = pe;
    let et = heights[te];
    let je = floors[te];
    let zt = (et - 3.6) / je;
    let at = Z[te];
    let Ct = pe.yaw === PI / 2;
    let wt = [];
    let At = [];
    let St = [];
    function bt(I, X, ye, ue) {
      if (X - I < 0.001 || ue - ye < 0.001) return;
      let he = wt.length / 3;
      for (let [ke, nt] of [[I, ye], [X, ye], [X, ue], [I, ue]]) {
        wt.push(...Ye(ke, nt, 0.012));
        At.push(0.5 + ke / Ie, nt / et);
      }
      St.push(he, he + 1, he + 2, he, he + 2, he + 3);
    }
    let Xe = -Ie / 2;
    let L = Ie / 2;
    if (Pe) {
      bt(Xe, L, 0, 3.6);
    }
    if (Ct) {
      bt(Xe + 6.59, L, 0, 3.6);
    }
    let w = [0.93, 1.045, 0.954, 0.91, 1.031, 1.072][te];
    let j = De.length * je;
    let fe = Array.from({
      length: j
    }, (I, X) => X < Math.round(j * (Pe ? 0.245 : Ct ? 0.361 : 0.393)));
    for (let I = j - 1; I > 0; I--) {
      let X = randomInt(I + 1);
      let ye = fe[I];
      fe[I] = fe[X];
      fe[X] = ye;
    }
    for (let I = 0; I < je; I++) {
      let X = 3.6 + (I + 0.5) * zt;
      let ye = Math.min(zt - 0.73, (I === 0 ? 1.95 : 1.79) + (te === 2 || te === 4 ? 0.17 : 0) - (I === je - 1 ? 0.119 : 0));
      let ue = X - ye / 2;
      let he = X + ye / 2;
      bt(Xe, L, X - zt / 2, ue);
      bt(Xe, L, he, X + zt / 2);
      let ke = Xe;
      for (let nt = 0; nt < De.length; nt++) {
        let Qe = De[nt];
        let lt = fe[I * De.length + nt];
        bt(ke, Qe - w / 2, ue, he);
        ke = Qe + w / 2;
        let ct = Pe ? 0.093 : 0.192;
        Ze(Qe, X, -ct, w + 0.009, ye + 0.009, windows, (lt ? 0 : 16) + randomInt(16));
        for (let dt of [-1, 1]) {
          ge(Qe + dt * (w / 2 - 0.018), X, -ct / 2, 0.054, ye + 0.026, ct + 0.06, O);
          ge(Qe, X + dt * (ye / 2 - 0.018), -ct / 2, w + 0.03, 0.055, ct + 0.046, D);
        }
        if (ge(Qe, X + 0.04, -ct + 0.026, w, 0.047, 0.046, O), !Pe && (te === 0 || te === 3 || te === 5 && I === 0) && ge(Qe, X, -ct + 0.022, 0.029, ye, 0.035, O), ge(Qe, ue - 0.06, 0.034, w + 0.304, 0.119, 0.324, at), ge(Qe, he + 0.081, 0.036, w + 0.264, 0.167, 0.202, at), !Pe) {
          if (te === 2 || te === 5 || te === 0) {
            ge(Qe, he + 0.197, 0.092, w + 0.365, 0.053, 0.233, at);
            ge(Qe, he + 0.079, 0.159, 0.149, 0.2, 0.091, te === 2 ? Q : N);
          } else if (te === 4 || te === 3) for (let dt = -3; dt <= 3; dt++) ge(Qe + dt * 0.171, he + 0.085, 0.144, 0.147, 0.166 - 0.013 * Math.abs(dt), 0.035, dt % 3 ? k : N);
          if (!lt && random() < 0.15) {
            ge(Qe + 0.06, ue + 0.165, 0.161, 0.694, 0.343, 0.5, E);
            ge(Qe + 0.109, ue + 0.167, 0.415, 0.49, 0.251, 0.02, G);
            for (let dt = 0; dt < 4; dt++) ge(Qe + 0.109, ue + 0.092 + dt * 0.05, 0.432, 0.49, 0.012, 0.022, R);
            for (let dt of [-1, 1]) _e([Qe + 0.06 + dt * 0.21, ue - 0.463, 0.03], [Qe + 0.06 + dt * 0.21, ue - 0.014, 0.345], 0.022, D);
          }
          if (I === 0 && te % 2 === 1 || I === 1 && te === 2 && nt === 1) {
            for (let dt of [0.14, 0.29, 0.44]) ge(Qe, ue + dt, 0.091, w + 0.058, 0.016, 0.022, D);
            for (let dt of [-0.36, -0.19, 0, 0.19, 0.36]) ge(Qe + dt, ue + 0.242, 0.092, 0.018, 0.413, 0.019, D);
          }
        }
      }
      bt(ke, L, ue, he);
    }
    let Ne = new BufferGeometry();
    Ne.setAttribute("position", new Float32BufferAttribute(wt, 3));
    Ne.setAttribute("uv", new Float32BufferAttribute(At, 2));
    Ne.setIndex(St);
    Ne.computeVertexNormals();
    root.add(new Mesh(Ne, brickwork(Ie, et, te, je, zt, De, Pe)));
    ge(0, 3.456, 0.018, Ie + 0.025, 0.305, 0.412, at);
    ge(0, 3.619, 0.081, Ie + 0.055, 0.067, 0.34, Me[te]);
    ge(0, et - 0.202, 0.007, Ie + 0.021, 0.315, 0.246, at);
    let Ve = [0.338, 0.224, 0.439, 0.176, 0.286, 0.412][te];
    if (ge(0, et - 0.071, 0.094, Ie + 0.135, 0.124, 0.312, D), ge(0, et + 0.094, Ve * 0.47, Ie + 0.137, 0.264, Ve + 0.038, at), ge(0, et + 0.262, Ve * 0.5, Ie + 0.183, 0.076, Ve + 0.108, te === 2 ? W : ee), Pe) for (let I of De) {
      ge(I, 1.71, 0.04, 0.86, 2.25, 0.085, D);
      Ze(I, 1.75, 0.104, 0.74, 1.95, windows, 16 + randomInt(16));
    } else {
      if (te !== 3) {
        let I = Math.round(Ie / [0.45, 0.69, 0.35, 0.4, 0.83, 0.4][te]);
        for (let X = 0; X < I; X++) {
          let ye = -Ie / 2 + (X + 0.5) * Ie / I;
          ge(ye, et - 0.079, Ve * 0.51, 0.14, 0.389, Ve + 0.046, X % 5 ? at : ee);
          if (te === 5 || te === 2) {
            ge(ye, et - 0.231, 0.13, 0.096, 0.188, 0.234, at);
            ge(ye, et + 0.043, Ve - 0.002, 0.211, 0.072, 0.126, at);
          }
        }
      }
      if (te === 0 || te === 2 || te === 4 || te === 5) {
        ge(0, et - 0.383, 0.054, Ie - 0.037, 0.081, 0.175, at);
        ge(0, et - 0.451, 0.067, Ie - 0.054, 0.045, 0.171, D);
      }
      for (let I of [-1, 1]) {
        let X = I * (Ie / 2 - 0.101);
        if (te === 2 || te === 4) {
          ge(X, (et + 3.62) / 2, 0.031, 0.161, et - 3.62, 0.081, at);
        }
        ge(X, 1.733, -0.122, 0.284, 3.281, 0.514, at);
        ge(X, 0.43, 0.039, 0.338, 0.586, 0.293, at);
      }
      if (Ct || te === 1 || te === 3 || te === 4) {
        let I = L - 0.224;
        _e([I, 3.64, 0.095], [I, et - 0.467, 0.095], 0.066, z);
        for (let X = 4.01; X < et - 0.497; X += 1.648) ge(I, X, 0.089, 0.194, 0.062, 0.217, ee);
      }
    }
  }
  function fireEscape(pe, Ie, te, De) {
    let {
      box: Pe,
      line: ge
    } = pe;
    let Ze = heights[De];
    let _e = floors[De];
    let Ye = (Ze - 3.6) / _e;
    let et = Ie - te / 2;
    let je = Ie + te / 2;
    for (let at = 0; at < _e; at++) {
      let Ct = 3.6 + at * Ye + 0.355;
      for (let At = 0; At < 9; At++) Pe(Ie, Ct, 0.127 + At * 0.124, te, 0.045, 0.087, D);
      Pe(Ie, Ct - 0.071, 0.115, te, 0.135, 0.081, D);
      Pe(Ie, Ct - 0.07, 1.159, te, 0.13, 0.063, D);
      for (let At of [0.178, 0.92]) Pe(Ie, Ct + At, 1.157, te, 0.04, 0.039, D);
      let wt = Math.round(te / 0.19);
      for (let At = 0; At <= wt; At++) Pe(et + te * At / wt, Ct + 0.475, 1.157, 0.019, 0.888, 0.024, D);
      for (let At of [et, je]) {
        Pe(At, Ct + 0.92, 0.59, 0.044, 0.043, 1.12, D);
        for (let St = 1; St <= 5; St++) Pe(At, Ct + 0.455, St * 0.196, 0.026, 0.921, 0.023, D);
        ge([At, Ct - 0.86, 0.055], [At, Ct - 0.115, 1.07], 0.044);
      }
      if (at > 0) {
        let At = De === 1 || De === 5 && at % 2 === 0;
        let St = At ? je - 0.23 : et + 0.23;
        let bt = At ? et + 0.23 : je - 0.23;
        let Xe = 13;
        for (let L = 0; L < Xe; L++) {
          let w = (L + 0.5) / Xe;
          Pe(St + w * (bt - St), Ct - (1 - w) * Ye, 0.75, Math.abs(bt - St) / Xe + 0.046, 0.042, 0.606, D);
          if (L % 2 === 0) {
            Pe(St + w * (bt - St), Ct - (1 - w) * Ye + 0.354, 1.05, 0.025, 0.79, 0.025, D);
          }
        }
        for (let L of [0.446, 1.05]) {
          ge([St, Ct - Ye, L], [bt, Ct, L], 0.047);
          ge([St, Ct - Ye + 0.776, L], [bt, Ct + 0.776, L], 0.023);
        }
      }
    }
    let zt = 3.6 + (_e - 1) * Ye + 0.355;
    for (let at of [et + 0.12, et + 0.66]) Pe(at, (zt + Ze + 0.89) / 2, 0.41, 0.039, Ze + 0.89 - zt, 0.048, D);
    for (let at = zt + 0.19; at < Ze + 0.88; at += 0.32) Pe(et + 0.39, at, 0.41, 0.56, 0.032, 0.044, D);
    for (let at of [je - 0.13, je - 0.68]) Pe(at, 3.24, 1.275, 0.042, 2.7, 0.05, D);
    for (let at = 2; at < 4.58; at += 0.32) Pe(je - 0.405, at, 1.275, 0.577, 0.035, 0.047, D);
  }
  function ze(pe) {
    let De = context(768, 320);
    if (pe === 1 || pe === 3) {
      De.fillStyle = gradient(De, 0, 0, 0, 320, "#6d4829", "#281c19", "#181820");
      De.fillRect(0, 0, 768, 320);
      for (let Pe = 0; Pe < 768; Pe += 130) {
        De.fillStyle = "#352923";
        De.fillRect(Pe, 0, 12, 320);
        De.fillStyle = gradient(De, 0, 0, 0, 320, "#d5995b", "#724d33", "#291d1a");
        De.fillRect(Pe + 22, 18, 90, 125);
        vignette(De, Pe + 71, 50, 70, 76, "rgba(255,200,98,.6)");
        for (let ge = 1; ge < 4; ge++) {
          De.fillStyle = "#201819";
          De.fillRect(Pe + 13 + ge * 24, 0, 6, 195);
        }
      }
    } else {
      let Pe = pe === 4;
      De.fillStyle = gradient(De, 0, 0, 0, 320, "#f3bc74", "#9c623b", "#69472c", "#433124");
      De.fillRect(0, 0, 768, 320);
      for (let Ze = 27; Ze < 768; Ze += 138) {
        De.fillStyle = "#fff2d2";
        De.fillRect(Ze, 24, 108, 5);
        vignette(De, Ze + 56, 34, 115, 64, "rgba(255,235,175,.81)");
      }
      let ge = Pe ? ["#d99c55", "#f6b651", "#783920", "#fcd899", "#cb652e"] : ["#af4433", "#d78034", "#74683b", "#fbcf77", "#3c534c", "#bf6c32", "#fbad36", "#e9cb99", "#c03622", "#9c9271"];
      for (let Ze = -9; Ze < 768; Ze += 157) {
        De.fillStyle = "rgba(60,32,14,.73)";
        De.fillRect(Ze, 72, 141, 225);
        De.fillStyle = "#3b2b1c";
        De.fillRect(Ze, 62, 5, 244);
        for (let _e = 98; _e < 300; _e += 39) {
          De.fillStyle = "#e4b374";
          De.fillRect(Ze, _e, 145, 5);
          De.fillStyle = "#47322a";
          De.fillRect(Ze, _e + 5, 145, 4);
          let Ye = Ze + 7;
          for (; Ye < Ze + 138;) {
            let et = randomInt(20) + 9;
            let je = randomInt(10) + 5;
            De.fillStyle = choose(ge);
            De.fillRect(Ye, _e - et, je, et);
            De.fillStyle = "rgba(255,241,189,.68)";
            De.fillRect(Ye + 1, _e - et + 4, je - 2, 4);
            De.fillStyle = "rgba(25,12,9,.56)";
            De.fillRect(Ye + je - 2, _e - et, 2, et);
            Ye += je + 2;
          }
        }
      }
      for (let Ze = 0; Ze < 4; Ze++) {
        let _e = randomInt(768);
        De.fillStyle = "rgba(46,32,25,.87)";
        De.beginPath();
        De.ellipse(_e, 166, 14, 18, 0, 0, TAU);
        De.fill();
        De.beginPath();
        De.ellipse(_e, 233, 28, 52, 0, 0, TAU);
        De.fill();
      }
      for (let Ze = 0; Ze < 7; Ze++) {
        let _e = Ze * 137 + 21;
        vignette(De, _e, 38, 104, 204, "rgba(255,167,54,.48)");
        De.fillStyle = "rgba(251,220,186,.12)";
        De.beginPath();
        De.moveTo(_e + 13, 0);
        De.lineTo(_e + 51, 0);
        De.lineTo(_e - 35, 320);
        De.lineTo(_e - 54, 320);
        De.fill();
      }
      De.fillStyle = gradient(De, 0, 0, 0, 320, "rgba(30,15,12,.18)", "rgba(252,182,89,.05)", "rgba(27,15,10,.52)");
      De.fillRect(0, 0, 768, 320);
    }
    grain(De, 15);
    return flat(De, pe === 5 ? 2.2 : pe === 1 || pe === 3 ? 0.84 : 1.42);
  }
  function Te(pe, Ie = 1, te = 0, De = false) {
    if (!images.shop) return ze(pe);
    let Pe = images.shop.width / 4;
    let ge = images.shop.height;
    let Ze = context(496, 660);
    let _e = (Pe - 34) / Ie;
    let Ye = (ge - 35) / Ie;
    if (De) {
      Ze.translate(496, 0);
      Ze.scale(-1, 1);
    }
    Ze.drawImage(images.shop, [0, 0, 1, 1, 2, 3][pe] * Pe + 17 + (Pe - 34 - _e) * te, 17 + (ge - 35 - Ye) * 0.45, _e, Ye, 0, 0, 496, 660);
    return flat(Ze, [1.95, 1.5, 1.98, 0.94, 1.85, 2.29][pe]);
  }
  let He = [0, 1, 2, 3, 4, 5].map(pe => pe === 1 || pe === 3 ? null : Te(pe));
  let Be = [0, 1, 2, 3, 4, 5].map(pe => pe === 1 || pe === 3 ? null : Te(pe, 1.59, pe === 4 ? 0.04 : 0.93, true));
  let xe = Te(5, 1.79, 0.06, true);
  let Ke = Te(5, 1.82, 0.26);
  let tt = ["#203832", "#34251c", "#342b22", "#17342f", "#39251b", "#512320"];
  function $e(pe, Ie) {
    let te = context(768, 80);
    te.fillStyle = Ie;
    te.fillRect(0, 0, 768, 80);
    te.strokeStyle = "#c19b65";
    te.lineWidth = 2;
    te.strokeRect(4, 5, 760, 70);
    te.fillStyle = "#f0d5a7";
    te.font = "bold 50px Georgia, serif";
    te.textAlign = "center";
    te.textBaseline = "middle";
    te.fillText(pe, 384, 44, 718);
    grain(te, 7);
    return flat(te, 0.95);
  }
  let Se = ["C O F F E E", "1 4 7", "B O O K S", "1 4 1", "B A K E R Y", "S P R I N G   D E L I"].map((pe, Ie) => $e(pe, tt[Ie]));
  let Re = [mat(10760475), mat(15503144), mat(6717496)];
  function we(pe, Ie) {
    let te = context(1024, 224);
    let De = pe === 5 ? [122, 45, 36] : pe === 0 ? [34, 62, 51] : [81, 54, 42];
    te.fillStyle = rgb(De);
    te.fillRect(0, 0, 1024, 224);
    for (let ge = 0; ge < Ie; ge++) {
      let Ze = 1024 * ge / Ie;
      let _e = 1024 / Ie;
      te.fillStyle = gradient(te, Ze, 0, Ze + _e, 0, rgb(De, -16), rgb(De, 5), rgb(De, -7), rgb(De, 3), rgb(De, -10));
      te.fillRect(Ze, 0, _e + 0.5, 224);
      for (let Ye = 0; Ye < 33; Ye++) {
        te.fillStyle = Ye % 5 ? "rgba(10,6,5,.095)" : "rgba(243,191,139,.104)";
        te.fillRect(Ze + random() * _e, randomInt(98), random() * 2.83, 41 + randomInt(177));
      }
      te.fillStyle = "rgba(241,212,161,.37)";
      te.fillRect(Ze + 1.5, 0, 2.657, 224);
    }
    te.fillStyle = gradient(te, 0, 0, 0, 224, "rgba(10,7,6,.51)", "rgba(45,13,7,.12)", "rgba(154,133,103,.11)", "rgba(15,5,5,.12)");
    te.fillRect(0, 0, 1024, 224);
    for (let ge = 0; ge < 447; ge++) vignette(te, randomInt(1024), randomInt(224), 0.7 + random() * 2, 1 + randomInt(15), "rgba(214,192,148,.18)");
    grain(te, 16);
    let Pe = texture(te);
    return new MeshStandardMaterial({
      map: Pe,
      roughness: 0.417,
      bumpMap: Pe,
      bumpScale: 0.017,
      side: DoubleSide
    });
  }
  function storefront(pe, Ie, te, De = 0, Pe = false) {
    let {
      box: ge,
      quad: Ze,
      line: _e,
      xyz: Ye,
      yaw: et
    } = pe;
    let je = pt => pt === 1 ? N : W;
    let zt = U[te];
    let at = !Pe && (te === 1 || te === 3);
    let Ct = te === 5;
    let wt = De - Ie / 2;
    let At = De + Ie / 2;
    let St = Ct ? 1.29 : 0.86;
    let bt = Pe ? wt + St : wt + 0.105;
    let Xe = Ct && !Pe ? At - St : At - 0.105;
    if (ge(De, 3.128, -0.689, Ie, 0.457, 1.871, O), ge(De, 0.172, -0.671, Ie, 0.069, 1.79, V), Pe || ge(wt + 0.093, 1.749, -0.79, 0.194, 3.192, 1.925, O), (!Ct || Pe) && ge(At - 0.093, 1.749, -0.79, 0.194, 3.192, 1.925, O), at) {
      let pt = De + (te === 1 ? -0.492 : 0.389);
      let Et = te === 1 ? 0.65 : 0.49;
      ge(De, 1.65, -0.791, Ie - 0.283, 3.101, 0.165, F);
      ge(pt, 1.806, -0.612, 1.74, 2.691, 0.233, S);
      ge(pt, 2.724, -0.458, 1.593, 0.38, 0.083, D);
      Ze(pt, 2.714, -0.407, 1.496, 0.297, windows, te === 1 ? 2 : 4);
      for (let Jt of [-1, 1]) {
        let Tt = pt + Jt * 0.377;
        ge(Tt, 1.552, -0.466, 0.714, 1.951, 0.077, O);
        Ze(Tt, 1.892, -0.407, 0.556, 1.048, windows, te === 1 ? 1 : 5);
        for (let Vn = 0; Vn < 3; Vn++) ge(Tt + (Vn - 1) * 0.182, 1.904, -0.376, 0.023, 1.131, 0.034, S);
        ge(Tt, 1.037, -0.398, 0.491, 0.506, 0.079, le);
        ge(pt + Jt * 0.092, 1.353, -0.305, 0.043, 0.322, 0.048, K);
        let Nt = pt + Jt * 1.091;
        ge(Nt, 1.77, -0.229, 0.345, 2.775, 0.709, N);
        ge(Nt, 0.559, 0.05, 0.476, 0.69, 0.352, je(te));
        ge(Nt, 2.847, 0.012, 0.457, 0.196, 0.386, W);
        ge(Nt, 2.177, 0.158, 0.19, 0.446, 0.211, S);
        ge(Nt, 2.156, 0.276, 0.134, 0.271, 0.105, se);
        _e([Nt, 1.334, 0.215], [Nt, 1.01, 0.96], 0.028, D);
        _e([Nt, 1.009, 0.96], [Nt, 0.191, 0.96], 0.029, D);
      }
      let Ht = te === 1 ? At - 0.989 : wt + 0.874;
      ge(Ht, 1.686, -0.209, 1.047, 2.55, 0.777, O);
      Ze(Ht, 1.677, 0.19, 0.912, 1.88, windows, 16 + randomInt(16));
      for (let Jt = 0; Jt < 6; Jt++) ge(Ht + (Jt - 2.5) * 0.159, 1.646, 0.23, 0.026, 1.884, 0.037, D);
      for (let Jt = 0; Jt < 3; Jt++) {
        let Tt = 0.161 + (Et - 0.142) * (Jt + 1) / 3;
        ge(pt, Tt / 2, 0.848 - Jt * 0.314, 1.965, Tt, 0.362, te === 1 ? N : W);
      }
      ge(pt, Et / 2, -0.121, 1.987, Et, 0.629, W);
      ge(pt, 3.055, 0.111, 2.762, 0.251, 0.836, je(te));
      Ze(pt, 3.046, 0.547, 1.01, 0.186, Se[te]);
      return;
    }
    let L = De + (te === 0 ? -0.288 * Ie : te === 2 ? 0.29 * Ie : te === 4 ? -0.294 * Ie : 0.232 * Ie);
    let w = Xe - bt;
    let j = [0.547, 0.5, 0.58, 0.5, 0.381, 0.434][te];
    let fe = bt + w * j;
    Ze((bt + fe) / 2, 1.593, -St, fe - bt + 0.013, 2.845, Pe ? xe : He[te]);
    Ze((fe + Xe) / 2, 1.593, -St, Xe - fe + 0.013, 2.845, Pe ? Ke : Be[te]);
    ge(fe, 1.51, -St + 0.052, 0.084, 2.786, 0.121, S);
    ge(De, 2.972, -0.456, Ie - 0.15, 0.134, 1.309, V);
    let Ne = Ct ? 4 : te === 0 ? 3 : 2;
    let Ve = wt + 0.172;
    let I = At - 0.172;
    let X = [Ve, I];
    if (!Pe) {
      X.push(L - 0.57, L + 0.57);
    }
    for (let pt = 1; pt < Ne; pt++) {
      let Et = Ve + (I - Ve) * pt / Ne;
      if (Pe || Math.abs(Et - L) > 0.91) {
        X.push(Et);
      }
    }
    X.sort((pt, Et) => pt - Et);
    for (let pt of X) {
      ge(pt, 1.55, 0.006, 0.09, 2.789, 0.163, O);
      ge(pt, 1.57, 0.094, 0.026, 2.572, 0.03, K);
    }
    for (let pt = 1; pt < X.length; pt++) {
      let Et = (X[pt] + X[pt - 1]) / 2;
      let Ht = X[pt] - X[pt - 1];
      if (!Pe && Math.abs(Et - L) < 0.034) {
        for (let Tt of [-1, 1]) ge(Et + Tt * 0.543, 1.39, -0.19, 0.07, 2.443, 0.429, S);
        ge(Et, 0.348, -0.345, 1.056, 0.292, 0.073, K);
        ge(Et, 1.177, -0.306, 1.053, 0.069, 0.066, K);
        ge(Et + 0.382, 1.136, -0.246, 0.044, 0.489, 0.058, E);
        ge(Et, 0.211, -0.021, 1.118, 0.053, 0.736, W);
        Ze(Et, 1.458, -0.34, 0.989, 1.956, T);
      } else if (ge(Et, 0.345, 0.005, Ht, 0.374, 0.201, zt), ge(Et, 0.54, 0.05, Ht, 0.062, 0.214, K), Ze(Et, 1.484, 0.043, Ht, 1.902, T), Ct && pt % 2) {
        ge(Et, 0.662, -0.412, Ht - 0.056, 0.612, 0.534, le);
        ge(Et, 0.962, -0.395, Ht - 0.039, 0.066, 0.624, K);
        for (let Tt = 0; Tt < 9; Tt++) {
          let Nt = 0.067 + random() * 0.036;
          let Vn = Et + (random() - 0.5) * (Ht - 0.177);
          let Yt = 0.082 + 0.183 * random();
          cyl(...Ye(Vn, 1.012 + Yt / 2, -0.251 - random() * 0.267), Nt * 0.89, Nt, Yt, choose([oe, Fe, k, me, le]), 7);
        }
      }
    }
    if (ge(De, 2.464, 0.004, Ie - 0.24, 0.084, 0.16, zt), ge(De, 2.811, 0.026, Ie - 0.247, 0.114, 0.221, zt), te === 2 && (ge(De, 3.023, 0.123, Ie - 0.265, 0.577, 0.286, O), Ze(De, 3.014, 0.29, 3.752, 0.383, Se[te]), ge(De, 3.334, 0.176, Ie - 0.077, 0.077, 0.317, K)), Ct && !Pe) {
      let pt = At - 0.743;
      ge(pt, 1.548, -0.624, 1.063, 2.523, 0.405, D);
      Ze(pt, 1.542, -0.402, 0.944, 2.223, Ke);
      for (let Et = 0; Et < 4; Et++) ge(pt, 0.713 + Et * 0.451, -0.376, 0.968, 0.028, 0.084, K);
      ge(pt, 2.629, -0.361, 0.913, 0.047, 0.067, b);
      for (let Et of [-1, 1]) ge(pt + Et * 0.485, 1.537, -0.376, 0.036, 2.368, 0.082, R);
    }
    let ye = Ct ? 4 : 3;
    for (let pt = 0; pt < ye; pt++) {
      let Et = De + (pt - (ye - 1) / 2) * (Ie - 0.751) / ye;
      if (Ct) {
        ge(Et, 2.774, -0.413, 0.89, 0.067, 0.23, K);
        ge(Et, 2.729, -0.413, 0.807, 0.031, 0.169, se);
      } else {
        _e([Et, 2.957, -0.337], [Et, 2.341, -0.337], 0.013, S);
        cyl(...Ye(Et, 2.306, -0.337), 0.065, 0.207, 0.161, K, 15);
        cyl(...Ye(Et, 2.216, -0.337), 0.171, 0.093, 0.052, b, 13);
      }
    }
    if (te === 2) return;
    let ue = Ct ? 1.195 : te === 0 ? 0.944 : 0.648;
    let he = Ct ? 0.689 : te === 0 ? 0.522 : 0.293;
    let ke = 3.349;
    let nt = Ie - 0.19;
    let Qe = new BufferGeometry();
    let lt = De - nt / 2;
    let ct = De + nt / 2;
    let dt = Ct && Pe;
    let Bt = Ct && !Pe;
    let ot = lt - (dt ? 0.275 : 0);
    let Gt = ct + (Bt ? 0.275 : 0);
    let nn = lt - (dt ? ue + 0.095 : 0);
    let Xt = ct + (Bt ? ue + 0.095 : 0);
    let Kt = Math.round(nt / 0.646);
    let mn = Kt * 4;
    let ut = [];
    let Dn = [];
    let Pt = [];
    for (let pt = 0; pt <= mn; pt++) {
      let Et = pt / mn;
      for (let Ht = 0; Ht < 3; Ht++) {
        let Jt = Ht / 2;
        let Tt = (0.009 + 0.029 * Jt) * (0.5 - 0.5 * Math.cos(2 * PI * Et * Kt)) + 0.039 * Math.sin(Jt * PI);
        let Nt = (ot + (Gt - ot) * Et) * (1 - Jt) + (nn + (Xt - nn) * Et) * Jt;
        ut.push(...Ye(Nt, ke - he * Jt - Tt, 0.18 + (ue - 0.18) * Jt));
        Dn.push(Et, 1 - Jt);
      }
      if (pt < mn) for (let Ht = 0; Ht < 2; Ht++) {
        let Jt = pt * 3 + Ht;
        Pt.push(Jt, Jt + 1, Jt + 3, Jt + 1, Jt + 4, Jt + 3);
      }
    }
    Qe.setAttribute("position", new Float32BufferAttribute(ut, 3));
    Qe.setAttribute("uv", new Float32BufferAttribute(Dn, 2));
    Qe.setIndex(Pt);
    Qe.computeVertexNormals();
    root.add(new Mesh(Qe, we(te, Kt)));
    for (let pt of [nn + 0.102, Xt - 0.102]) _e([pt, 2.245, 0.11], [pt, ke - he - 0.041, ue - 0.05], 0.019, S);
    if (ge((nn + Xt) / 2, ke - he - 0.124, ue, Xt - nn, 0.258, 0.053, zt), Ze(De, ke - he - 0.124, ue + 0.05, Math.min(3.82, nt * 0.87), 0.254, Se[te]), ge(De, ke - he - 0.126, 0.548, nt * 0.864, 0.037, 0.061, se), Ct && !Pe) for (let pt = 0; pt < 3; pt++) {
      let Et = De - Ie * 0.395 + pt * 0.89;
      ge(Et, 0.438, 0.694, 0.813, 0.58, 0.653, le);
      ge(Et, 0.712, 0.716, 0.74, 0.133, 0.585, Re[pt]);
      for (let Ht = 0; Ht < 11; Ht++) cyl(...Ye(Et + (Ht % 4 - 1.5) * 0.159, 0.786 + 0.012 * random(), 0.53 + Math.floor(Ht / 4) * 0.16), 0.058, 0.093, 0.119, Re[pt], 6);
      for (let Ht = 0; Ht < 3; Ht++) ge(Et, 0.35 + Ht * 0.166, 1.027, 0.824, 0.093, 0.032, Fe);
      ge(Et, 0.74, 1.061, 0.254, 0.132, 0.018, Q);
    }
  }
  function roofMap() {
    let pe = context(384, 896);
    pe.fillStyle = "#505258";
    pe.fillRect(0, 0, 384, 896);
    for (let te = 0; te < 384; te += 64) {
      pe.fillStyle = rgb([74, 75, 79], randomInt(17) - 8);
      pe.fillRect(te, 0, 63, 896);
      pe.fillStyle = "#24262c";
      pe.fillRect(te, 0, 2, 896);
      pe.fillStyle = "#686b70";
      pe.fillRect(te + 2, 0, 1, 896);
      for (let De = -randomInt(223); De < 896; De += 241) {
        pe.fillStyle = "rgba(10,12,15,.44)";
        pe.fillRect(te, De, 64, 3);
      }
    }
    for (let te = 0; te < 100; te++) vignette(pe, randomInt(384), randomInt(896), randomInt(58) + 12, randomInt(96) + 20, te % 4 ? "rgba(6,11,15,.21)" : "rgba(164,180,192,.2)");
    for (let te = 0; te < 8; te++) {
      pe.strokeStyle = "rgba(30,32,34,.72)";
      pe.lineWidth = 4;
      pe.strokeRect(randomInt(365), randomInt(896), randomInt(72) + 3, randomInt(100) + 3);
    }
    grain(pe, 22);
    let Ie = texture(pe);
    return new MeshStandardMaterial({
      map: Ie,
      roughness: 0.43,
      metalness: 0.11
    });
  }
  let Oe = roofMap();
  function ventilator(pe, Ie, te, De) {
    box(pe, Ie + 0.081, te, De + 0.11, 0.14, De + 0.11, G);
    box(pe, Ie + 0.477, te, De, 0.683, De, E);
    for (let Pe = 0; Pe < 2; Pe++) {
      box(pe + (Pe ? De / 2 : 0), Ie + 0.48, te + (Pe ? 0 : De / 2), Pe ? 0.015 : De * 0.76, 0.468, Pe ? De * 0.76 : 0.015, D);
      for (let ge = 0; ge < 5; ge++) box(pe + (Pe ? De / 2 + 0.012 : 0), Ie + 0.3 + ge * 0.09, te + (Pe ? 0 : De / 2 + 0.012), Pe ? 0.018 : De * 0.78, 0.016, Pe ? De * 0.78 : 0.018, R);
    }
    cyl(pe, Ie + 0.83, te, De * 0.392, De * 0.392, 0.046, R, 16);
    cyl(pe, Ie + 0.858, te, De * 0.342, De * 0.342, 0.021, G, 16);
    cyl(pe, Ie + 0.879, te, 0.113, 0.113, 0.032, R, 12);
    for (let Pe = 0; Pe < 6; Pe++) box(pe, Ie + 0.881, te, De * 0.697, 0.019, 0.017, R, 0, Pe * PI / 6);
    for (let Pe of [-1, 1]) for (let ge of [-1, 1]) {
      box(pe + Pe * De * 0.476, Ie + 0.467, te + ge * De * 0.477, 0.081, 0.764, 0.089, R);
      cyl(pe + Pe * De * 0.436, Ie + 0.846, te + ge * De * 0.441, 0.044, 0.047, 0.054, D, 6);
    }
    box(pe, Ie + 0.823, te, De + 0.024, 0.026, De + 0.018, ee);
  }
  function waterTower(pe, Ie, te) {
    let De = context(768, 256);
    for (let Ye = 0; Ye < 64; Ye++) {
      De.fillStyle = rgb([131, 90, 58], randomInt(46) - 22);
      De.fillRect(Ye * 12, 0, 12, 256);
      De.fillStyle = "rgba(32,20,10,.8)";
      De.fillRect(Ye * 12, 0, 1.18, 256);
      for (let et = 0; et < 6; et++) {
        De.fillStyle = "rgba(32,23,11,.18)";
        De.fillRect(12 * Ye + randomInt(12), randomInt(243), 1, randomInt(130));
      }
    }
    De.fillStyle = gradient(De, 0, 0, 0, 256, "rgba(10,7,6,.61)", "rgba(10,7,6,.03)", "rgba(10,7,6,.12)", "rgba(10,7,6,.54)");
    De.fillRect(0, 0, 768, 256);
    grain(De, 17);
    let Pe = texture(De);
    let ge = new MeshStandardMaterial({
      map: Pe,
      bumpMap: Pe,
      bumpScale: 0.034,
      roughness: 0.68
    });
    let Ze = Ie + 3.23;
    let _e = Ze + 3.49;
    for (let Ye = 0; Ye < 4; Ye++) {
      let et = PI * 0.25 + Ye * PI / 2;
      let je = et + PI / 2;
      let zt = pe + 1.339 * Math.cos(et);
      let at = te + 1.339 * Math.sin(et);
      box(zt, Ie + 1.617, at, 0.172, 3.23, 0.17, D);
      box(zt, Ie + 2.955, at, 0.216, 0.336, 0.21, ee);
      box(zt, Ie + 0.134, at, 0.461, 0.264, 0.461, W);
      rod([zt, Ie + 0.194, at], [pe + 1.339 * Math.cos(je), Ze - 0.09, te + 1.339 * Math.sin(je)], 0.043, D);
      rod([zt, Ze - 0.09, at], [pe + 1.339 * Math.cos(je), Ie + 0.194, te + 1.339 * Math.sin(je)], 0.036, D);
    }
    cyl(pe, Ze - 0.095, te, 1.583, 1.616, 0.244, D, 32);
    cyl(pe, (_e + Ze) / 2, te, 1.516, 1.516, _e - Ze, ge, 40);
    for (let Ye of [0.078, 0.243, 0.464, 0.839, 1.323, 1.926, 2.629, 3.036, 3.415]) cyl(pe, Ze + Ye, te, 1.542, 1.542, 0.044, D, 40);
    cyl(pe, _e + 0.367, te, 0.055, 1.715, 0.742, R, 24);
    cyl(pe, _e, te, 1.707, 1.707, 0.091, D, 24);
    for (let Ye = 0; Ye < 12; Ye++) {
      let et = Ye * PI / 6;
      rod([pe + 0.065 * Math.cos(et), _e + 0.742, te + 0.065 * Math.sin(et)], [pe + 1.727 * Math.cos(et), _e + 0.018, te + 1.727 * Math.sin(et)], 0.018, E);
    }
    for (let Ye of [-0.228, 0.228]) box(pe + 1.599, (Ie + _e) / 2, te + Ye, 0.04, _e - Ie + 0.32, 0.042, D);
    for (let Ye = Ie + 0.22; Ye < _e + 0.13; Ye += 0.32) box(pe + 1.599, Ye, te, 0.036, 0.028, 0.49, D);
    cyl(pe, _e + 0.792, te, 0.062, 0.07, 0.16, D);
    for (let Ye of [-1.01, 1.01]) {
      box(pe + Ye, Ze - 0.204, te, 0.161, 0.243, 2.937, D);
      box(pe, Ze - 0.206, te + Ye, 2.937, 0.22, 0.161, D);
    }
    cyl(pe + 0.453, Ie + 1.622, te - 0.534, 0.093, 0.093, 3.26, z);
    for (let Ye = 0; Ye < 7; Ye++) cyl(pe + 0.453, Ie + 0.291 + Ye * 0.421, te - 0.534, 0.122, 0.122, 0.052, D);
  }
  let qe = images.brick2 ? mat(13545642, {
    map: tile("brick2", 0.56, 1.12, 0, 0, true),
    normalMap: tile("brick2N", 0.56, 1.12),
    roughness: 0.78
  }) : k;
  let We = images.brick ? mat(11571585, {
    map: tile("brick", 1.6, 1.2, 0, 0, true),
    normalMap: tile("brickN", 1.6, 1.2),
    roughness: 0.73
  }) : N;
  function rooftop(pe, Ie, te, De, Pe) {
    let ge = heights[Pe];
    let Ze = (Ie + te) / 2;
    let _e = te - Ie;
    let Ye = De / 4.48;
    let et = _e / 4.48;
    let je = random();
    let zt = random();
    let at = context(320, 816);
    at.fillStyle = "#e1e1e1";
    at.fillRect(0, 0, 320, 816);
    for (let Xe = 0; Xe < 190; Xe++) {
      let L = randomInt(320);
      let w = randomInt(816);
      let j = 9 + random() * 43;
      vignette(at, L, w, j, j * (0.3 + random()), Xe % 3 ? "rgba(1,1,1,.27)" : "rgba(255,255,255,.49)");
    }
    for (let Xe = 0; Xe < 335; Xe++) {
      let L = randomInt(320);
      let w = randomInt(816);
      let j = 1 + randomInt(5);
      at.fillStyle = "rgba(22,22,22,.21)";
      at.fillRect(L, w, j, randomInt(44));
    }
    for (let Xe = 0; Xe < 9; Xe++) {
      at.lineWidth = 3.5;
      at.strokeStyle = "rgba(8,8,8,.34)";
      at.strokeRect(randomInt(265), randomInt(812), randomInt(64), randomInt(71));
    }
    grain(at, 31);
    let Ct = texture(at);
    Ct.colorSpace = NoColorSpace;
    let wt = images.roof ? new MeshStandardMaterial({
      map: tile("roof", Ye, et, je, zt, true),
      normalMap: tile("roofN", Ye, et, je, zt),
      normalScale: new Vector2(0.83, 0.83),
      roughness: 0.424 + Pe * 0.013,
      roughnessMap: Ct,
      aoMap: Ct,
      aoMapIntensity: 0.31,
      metalness: 0.19,
      envMapIntensity: 2.9,
      color: [12303052, 16052976, 16116703, 12829899, 15789542, 15395299][Pe]
    }) : Oe;
    if (images.roof) {
      wt.onBeforeCompile = Xe => {
        Xe.fragmentShader = Xe.fragmentShader.replace("#include <opaque_fragment>", `
        vec3 skyNormal = inverseTransformDirection(normal, viewMatrix);
        vec3 reflection = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
        float facing = max(dot(normal,normalize(vViewPosition)),0.);
        float wet = 1.-smoothstep(.18,.47,roughnessFactor);
        float fresnelRoof = .055+.945*pow(1.-facing,4.);
        float haze = .29+.47*pow(max(0.,dot(reflection,normalize(vec3(-.58,.48,-.81)))),11.);
        outgoingLight += vec3(.254,.287,.35)*haze*(.13+wet)*fresnelRoof*smoothstep(.5,.93,skyNormal.y);
        #include <opaque_fragment>
      `);
      };
    }
    box(pe, ge - 0.091, Ze, De - 0.07, 0.183, _e - 0.061, wt);
    for (let Xe = 0; Xe < 4; Xe++) {
      let L = pe + (random() - 0.5) * (De - 1.7);
      let w = Ie + 1 + random() * (_e - 2);
      box(L, ge + 0.008, w, 0.293 + random() * 0.927, 0.012, 0.191 + random() * 0.877, Xe % 2 ? P : G, 0, (random() - 0.5) * 0.106);
    }
    for (let Xe = 0; Xe < (Pe % 2 ? 3 : 2); Xe++) {
      let L = pe - De * 0.5 + 0.317 + Xe * 0.067;
      let w = _e * (0.6 + random() * 0.31);
      rod([L, ge + 0.098, Ie + 0.521], [L, ge + 0.098, Ie + w], 0.024, Xe ? D : R);
      rod([L, ge + 0.098, Ie + w], [L + 0.543 + randomInt(2), ge + 0.098, Ie + w], 0.024, Xe ? D : R);
    }
    for (let Xe = 0; Xe < 5; Xe++) box(pe - De * 0.5 + 0.399, ge + 0.083, Ie + 1.286 + Xe * 2.057, 0.298, 0.144, 0.076, D);
    for (let Xe of [-1, 1]) {
      box(pe + Xe * (De / 2 - 0.1), ge + 0.174, Ze, 0.201, 0.403, _e, Me[Pe]);
      box(pe + Xe * (De / 2 - 0.1), ge + 0.392, Ze, 0.244, 0.058, _e + 0.067, W);
      box(pe, ge + 0.172, Ze + Xe * (_e / 2 - 0.078), De - 0.3, 0.37, 0.186, Me[Pe]);
      box(pe, ge + 0.383, Ze + Xe * (_e / 2 - 0.084), De - 0.28, 0.067, 0.23, R);
    }
    let At = pe - De / 2 + 0.627 + (0.05 + random() * 0.312);
    for (let Xe = 0; Xe < (Pe % 2 === 0 ? 2 : 1); Xe++) {
      let L = Ie + 1.283 + random() * 2.341 + Xe * 7.388;
      let w = 0.805 + 0.876 * random();
      box(At, ge + w / 2, L, 0.676, w, 0.87, qe);
      box(At, ge + 0.127, L, 0.78, 0.258, 0.946, ee);
      box(At, ge + w - 0.082, L, 0.726, 0.067, 0.931, N);
      box(At, ge + w, L, 0.82, 0.105, 1.01, W);
      for (let j of [-0.191, 0.191]) cyl(At, ge + w + 0.149, L + j, 0.131, 0.151, 0.234, S, 8);
    }
    if (Pe === 2 && waterTower(pe + 0.144, ge, Ze + 0.569), Pe === 0 || Pe === 4) {
      let Xe = pe + 0.112;
      let L = Ie + (Pe === 0 ? 9.92 : 3.741);
      let w = Pe === 0 ? 0.56 : 0.72;
      cyl(Xe, ge + 0.167, L, w + 0.104, w + 0.116, 0.292, D, 16);
      cyl(Xe, ge + 0.912, L, w, w, 1.274, z, 20);
      for (let j of [0.332, 0.762, 1.328, 1.572]) cyl(Xe, ge + j, L, w + 0.028, w + 0.028, 0.05, R, 20);
      cyl(Xe, ge + 1.691, L, 0.201, w + 0.03, 0.213, ee, 20);
      cyl(Xe, ge + 1.841, L, 0.121, 0.127, 0.176, D, 12);
      rod([Xe + w + 0.026, ge + 1.52, L], [Xe + w + 0.026, ge + 0.078, L], 0.033, K, 7);
    }
    if (Pe !== 2 && Pe !== 4 && Pe !== 0) {
      let Xe = 1.814 + 0.619 * random();
      let L = pe + 0.172 + 0.519 * random();
      let w = Ie + 2.158 + 1.462 * random();
      box(L, ge + 0.802, w, Xe, 1.612, 2.305, We);
      box(L, ge + 0.088, w, Xe + 0.126, 0.156, 2.416, ee);
      box(L, ge + 1.594, w, Xe + 0.172, 0.044, 2.476, R);
      for (let j of [-1, 1]) box(L + j * 0.467, ge + 0.826, w + 1.159, 0.06, 1.614, 0.084, ee);
      if (Pe === 1 || Pe === 5) {
        box(L + 0.662, ge + 1.391, w + 1.196, 0.202, 0.183, 0.116, S);
        box(L + 0.662, ge + 1.392, w + 1.264, 0.161, 0.116, 0.039, b);
        kit.glow(L + 0.662, ge + 1.384, w + 1.332, 16759929, 0.994, 0.31);
      }
      box(L, ge + 1.649, w, Xe + 0.177, 0.107, 2.475, P);
      box(L, ge + 0.814, w + 1.164, 0.887, 1.55, 0.048, D);
      box(L + 0.293, ge + 0.722, w + 1.208, 0.14, 0.061, 0.083, E);
      box(L, ge + 0.752, w + 1.191, 0.766, 0.065, 0.062, R);
    }
    if (Pe === 1 || Pe === 4 || Pe === 5) {
      let Xe = pe + 0.124 - random() * 1.171;
      let L = te - 1.881 - random() * 1.754;
      box(Xe, ge + 0.153, L, 1.676, 0.254, 2.13, D);
      let w = Pe === 1 || Pe === 4 ? kit.lit(14128719, 1.027) : R;
      for (let j of [-1, 1]) {
        box(Xe + j * 0.378, ge + 0.489, L, 0.856, 0.067, 1.992, w, 0, 0, -j * 0.484);
        for (let fe = -2; fe <= 2; fe++) box(Xe + j * 0.378, ge + 0.537, L + fe * 0.495, 0.911, 0.044, 0.046, D, 0, 0, -j * 0.484);
      }
      box(Xe, ge + 0.724, L, 0.094, 0.066, 2.104, D);
    } else ventilator(pe + 0.727 - random() * 0.967, ge, te - 1.771 - random() * 1.471, 0.913 + random() * 0.568);
    let St = pe + De * (Pe === 3 ? -0.141 : 0.219);
    let bt = Ze - 0.814 + random() * 0.717;
    if (Pe !== 2 && Pe !== 0) if (ventilator(St, ge, bt, 0.913 + random() * 0.517), Pe === 1 || Pe === 5) {
      box(St, ge + 0.257, bt + 1.411, 0.46, 0.53, 1.795, R);
      box(St - 0.65, ge + 0.263, bt + 2.204, 1.766, 0.536, 0.499, R);
      for (let Xe = 0; Xe < 3; Xe++) box(St, ge + 0.272, bt + 0.86 + Xe * 0.557, 0.469, 0.55, 0.064, D);
    } else for (let Xe = 0; Xe < 3; Xe++) {
      let L = St - 0.33 + Xe * 0.116;
      rod([L, ge + 0.463, bt + 0.386], [L, ge + 0.112, bt + 0.941], 0.034, Xe ? D : K);
      rod([L, ge + 0.112, bt + 0.941], [L, ge + 0.122, bt + 2.577], 0.032, Xe ? D : K);
      rod([L, ge + 0.122, bt + 2.577], [pe - De * 0.5 + 0.411, ge + 0.094, bt + 2.591 + Xe * 0.085], 0.032, Xe ? D : K);
    }
    for (let Xe = 0; Xe < 3; Xe++) {
      let L = pe + De * 0.376 - random() * 0.58;
      let w = Ie + 0.975 + Xe * 4.91 + random() * 1.839;
      let j = 0.49 + random() * 0.929;
      cyl(L, ge + 0.062, w, 0.265, 0.319, 0.123, D, 10);
      cyl(L, ge + j * 0.5, w, 0.153, 0.153, j, R);
      cyl(L, ge + j + 0.014, w, 0.212, 0.212, 0.097, D);
      cyl(L, ge + j + 0.112, w, 0.112, 0.266, 0.104, E);
    }
    if (Pe === 0 || Pe === 3) {
      let Xe = pe - 1.427;
      let L = Ie + (Pe === 0 ? 4.664 : 7.003);
      cyl(Xe, ge + 1.223, L, 0.027, 0.042, 2.463, D, 8);
      for (let w = 0; w < 4; w++) box(Xe, ge + 2.335 - w * 0.293, L, 1.987 - w * 0.319, 0.027, 0.026, R, 0, 0.26 + w * 0.618);
    }
  }
  let left = -22.7;
  for (let pe = 0; pe < de.length; pe++) {
    const start = root.children.length;
    let Ie = de[pe];
    let te = left + Ie / 2;
    let De = heights[pe];
    let Pe = -12.8;
    let ge = v[pe];
    let Ze = pe === 5 ? [-2.393, -0.903, 0.903, 2.393] : [-0.309 * Ie, 0, 0.309 * Ie];
    box(te, (De + 3.24) / 2, (ge + Pe) / 2, Ie - 0.574, De - 3.27, ge - Pe - 0.579, ae);
    let _e = box(te, 1.725, (ge + Pe - 1.7) / 2, Ie - 0.107, 3.399, ge - Pe - 1.858, F);
    if (pe === 5) {
      _e.position.x -= 0.88;
      _e.scale.x -= 1.76;
    }
    for (let je of [-1, 1]) {
      if (!(pe === 0 && je < 0 || pe === 5 && je > 0)) {
        box(te + je * (Ie / 2 - 0.116), (De + 3.41) / 2, (ge + Pe) / 2, 0.226, De - 3.4, ge - Pe - 0.14, ae);
      }
    }
    let Ye = facade(te, ge, 0);
    let et = facade(te, Pe, PI);
    if (upperFloors(Ye, Ie, pe, Ze), upperFloors(et, Ie, pe, Ze, true), (pe === 1 || pe === 3 || pe === 4) && fireEscape(Ye, pe === 1 ? -0.62 : pe === 4 ? 0.738 : 0.194, Ie * (pe === 3 ? 0.762 : 0.578), pe), storefront(Ye, Ie, pe), pe === 0 || pe === 5) {
      let je = pe === 5;
      let zt = ge - Pe;
      let at = facade(je ? left + Ie : left, (Pe + ge) / 2, je ? PI / 2 : -PI / 2);
      let Ct = Array.from({
        length: 9
      }, (wt, At) => (At - 4) * zt / 9);
      if (upperFloors(at, zt, pe, Ct, !je), je) {
        storefront(at, 6.59, pe, -(zt - 6.59) / 2, true);
        fireEscape(at, 1.433, 3.763, pe);
        for (let wt = 0; wt < 5; wt++) {
          let At = Ct[wt + 4];
          at.box(At, 1.69, 0.034, 0.992, 2.242, 0.076, D);
          at.quad(At, 1.745, 0.102, 0.857, 1.976, windows, 16 + randomInt(16));
          at.box(At, 0.628, 0.095, 1.2, 0.142, 0.247, W);
        }
      }
    }
    rooftop(te, Pe, ge, Ie, pe);
    // Give the storyboard director access to the individual model pieces
    // before the default scene batches all six buildings together.
    kit.onBuilding?.({index:pe,x:te,width:Ie,height:De,front:ge,back:Pe,root,start});
    left += Ie;
  }
}
export { buildBuildings }
