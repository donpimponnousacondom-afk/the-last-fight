// Rooftop chimney plume.
// Spring Street After Dark · See THIRD_PARTY.md.
import {AdditiveBlending,Sprite,SpriteMaterial} from 'three'
import {paintMap,seededRandom} from './construction.js'

function buildChimney(kit) {
  let random = seededRandom(751);
  let root = kit.root;
  let updates = [];
  let r = paintMap(192, 192, a => {
    for (let l = 0; l < 165; l++) {
      let c = 96 + (random() - 0.5) * 103;
      let h = 96 + (random() - 0.5) * 103;
      let f = a.createRadialGradient(c, h, 0, c, h, 9 + 27 * random());
      f.addColorStop(0, "#fff2");
      f.addColorStop(1, "#fff0");
      a.fillStyle = f;
      a.fillRect(0, 0, 192, 192);
    }
  });
  let o = [9.9, 16.78, -11.23];
  kit.cyl(o[0], 16.4, o[2], 0.118, 0.145, 1.02, 6510154, 12);
  kit.cyl(o[0], 16.85, o[2], 0.176, 0.176, 0.091, 6576724, 12);
  for (let a = 0; a < 14; a++) {
    let l = new Sprite(new SpriteMaterial({
      map: r,
      color: 12504801,
      opacity: 0.055,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending
    }));
    root.add(l);
    updates.push(c => {
      let h = (a / 14 + c * 0.134) % 1;
      let f = c * 0.61 + a * 0.773;
      let d = 1.05 + h * 2.6;
      l.position.set(o[0] + h * (1.99 + 0.44 * Math.sin(f)), o[1] + h * 4.56, o[2] + h * 0.45 * Math.cos(f));
      l.scale.set(d, d * 1.19, 1);
      l.material.rotation = 0.25 * Math.sin(c * 0.44 + a) + a * 1.741;
      l.material.opacity = 0.049 * Math.pow(Math.sin(h * Math.PI), 1.52);
    });
  }
  return time => updates.forEach(update => update(time));
}
export { buildChimney }
