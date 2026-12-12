// Geometry primitives, shared materials, cutaway planes and static mesh batching.
// Spring Street After Dark · See THIRD_PARTY.md.
import {AdditiveBlending,BoxGeometry,BufferAttribute,BufferGeometry,CanvasTexture,Color,CylinderGeometry,DynamicDrawUsage,Group,InstancedMesh,Material,Matrix3,Mesh,MeshBasicMaterial,MeshStandardMaterial,NoColorSpace,Plane,RepeatWrapping,SRGBColorSpace,Sprite,SpriteMaterial,Texture,Vector3} from 'three'

function tileMap(image, repeatX = 1, repeatY = 1, srgb = true) {
  const map = new Texture(image);
  map.anisotropy = 6;
  map.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.needsUpdate = true;
  return map;
}
function enableShadows(group) {
  group.traverse(node => {
    if (!node.isMesh || node.isReflector || Array.isArray(node.material)) return;
    const material = node.material;
    if (!(material.transparent || material.isMeshBasicMaterial || material.isShaderMaterial)) {
      node.castShadow = true;
      node.receiveShadow = true;
      if (material.clippingPlanes?.length) {
        material.clipShadows = true;
      }
    }
  });
}
function seededRandom(seed = 21) {
  return () => {
    seed=(Math.imul(1664525, seed) + 1013904223) | 0
    return (seed >>> 0) / 4294967296
  }
}
function paintMap(width, height, paint, srgb = true) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d"), width, height);
  const texture = new CanvasTexture(canvas);
  if (srgb) {
    texture.colorSpace = SRGBColorSpace;
  }
  texture.anisotropy = 4;
  return texture;
}
const unitBox = new BoxGeometry(1, 1, 1);
const yAxis = new Vector3(0, 1, 0);
const materials = new Map();
const cylinders = new Map();
const edges = [new Plane(new Vector3(1, 0, 0), 23.99), new Plane(new Vector3(-1, 0, 0), 23.99), new Plane(new Vector3(0, 0, 1), 14.99), new Plane(new Vector3(0, 0, -1), 14.99)];
function standard(color, options = {}) {
  return new MeshStandardMaterial({
    color,
    roughness: 0.77,
    ...options
  });
}
function unlit(color, intensity = 1) {
  return new MeshBasicMaterial({
    color: new Color(color).multiplyScalar(intensity)
  });
}
function materialFor(value){
  if(value?.isMaterial||Array.isArray(value))return value
  if(!materials.has(value))materials.set(value,standard(value))
  return materials.get(value)
}
function cylinder(top, bottom, segments) {
  const id = [top, bottom, segments].join(",");
  if (!cylinders.has(id)) {
    cylinders.set(id, new CylinderGeometry(top, bottom, 1, segments, 1));
  }
  return cylinders.get(id);
}
let haloMap;
// Local coordinates are metres. The optional Euler angles on box and cyl are radians.
// Nested dynamic groups keep their transforms when the static scenery is batched.
function createKit(parent, dynamic = false) {
  const root = new Group();
  parent.add(root);
  root.userData.dynamic = dynamic;
  function addMesh(geometry, material, x, y, z, width, height, depth, rx = 0, ry = 0, rz = 0) {
    const mesh = new Mesh(geometry, materialFor(material));
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.scale.set(width, height, depth);
    root.add(mesh);
    return mesh;
  }
  function box(x, y, z, width, height, depth, material, ...rotation) {
    return addMesh(unitBox, material, x, y, z, width, height, depth, ...rotation);
  }
  function cyl(x, y, z, top, bottom, height, material, segments = 12, ...rotation) {
    const radius = Math.max(top, bottom) || 0.001;
    return addMesh(cylinder(top / radius, bottom / radius, segments), material, x, y, z, radius, height, radius, ...rotation);
  }
  function rod(from, to, radius, material, segments = 6) {
    const axis = new Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const mesh = cyl((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2, radius, radius, axis.length(), material, segments);
    mesh.quaternion.setFromUnitVectors(yAxis, axis.normalize());
    return mesh;
  }
  function glow(x, y, z, color, size, opacity = 0.26) {
    haloMap ??= paintMap(128, 128, ctx => {
      const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      for (const [offset, alpha] of [[0, 1], [0.055, 0.83], [0.13, 0.51], [0.25, 0.22], [0.47, 0.065], [0.75, 0.016], [1, 0]]) gradient.addColorStop(offset, "rgba(255,255,255," + alpha + ")");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 128, 128);
    }, false);
    const sprite = new Sprite(new SpriteMaterial({
      map: haloMap,
      color,
      opacity,
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false
    }));
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(size);
    root.add(sprite);
    return sprite;
  }
  return {
    root,
    box,
    cyl,
    rod,
    mat: standard,
    lit: unlit,
    glow,
    group: () => createKit(root, true)
  };
}
const clipped = new WeakMap();
function clipMaterial(material) {
  if (!material || material.clippingPlanes?.length) return material;
  if (!clipped.has(material)) {
    const copy = material.clone();
    copy.clippingPlanes = edges;
    clipped.set(material, copy);
  }
  return clipped.get(material);
}
function batchKey(material, mesh) {
  return material.map || material.emissiveMap || material.alphaMap || material.bumpMap || material.normalMap || material.roughnessMap || material.metalnessMap || material.transparent || material.vertexColors || material.isShaderMaterial || material.wireframe || material.polygonOffset || !material.color || !material.isMeshBasicMaterial && !material.isMeshStandardMaterial || material.onBeforeCompile !== Material.prototype.onBeforeCompile ? material : [material.type, material.toneMapped, material.depthWrite, material.side, material.roughness, material.metalness, material.flatShading, material.emissive?.getHex(), material.emissiveIntensity, material.opacity, material.fog, mesh.renderOrder].join("/");
}
function combineMeshes(meshes, withColor) {
  let vertices = 0;
  let indices = 0;
  for (const mesh of meshes) {
    vertices += mesh.geometry.attributes.position.count;
    indices += mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count;
  }
  const positions = new Float32Array(vertices * 3);
  const normals = new Float32Array(vertices * 3);
  const uvs = new Float32Array(vertices * 2);
  const colors = withColor ? new Float32Array(vertices * 3) : null;
  const index = vertices > 65534 ? new Uint32Array(indices) : new Uint16Array(indices);
  const normalMatrix = new Matrix3();
  const point = new Vector3();
  let vertexOffset = 0;
  let indexOffset = 0;
  for (const mesh of meshes) {
    const source = mesh.geometry;
    const {
      position,
      normal,
      uv,
      color
    } = source.attributes;
    const tint = mesh.material.color;
    mesh.updateMatrix();
    normalMatrix.getNormalMatrix(mesh.matrix);
    for (let i = 0; i < position.count; i++) {
      const offset = (vertexOffset + i) * 3;
      point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrix).toArray(positions, offset);
      if (normal) {
        point.fromBufferAttribute(normal, i).applyNormalMatrix(normalMatrix).toArray(normals, offset);
      }
      if (uv) {
        uvs[(vertexOffset + i) * 2] = uv.getX(i);
        uvs[(vertexOffset + i) * 2 + 1] = uv.getY(i);
      }
      if (colors) {
        if (color && mesh.material.vertexColors) {
          colors[offset] = color.getX(i);
          colors[offset + 1] = color.getY(i);
          colors[offset + 2] = color.getZ(i);
        } else {
          colors[offset] = tint.r;
          colors[offset + 1] = tint.g;
          colors[offset + 2] = tint.b;
        }
      }
    }
    const count = source.index?.count ?? position.count;
    for (let i = 0; i < count; i++) index[indexOffset++] = vertexOffset + (source.index ? source.index.getX(i) : i);
    vertexOffset += position.count;
  }
  const combined = new BufferGeometry();
  combined.setIndex(new BufferAttribute(index, 1));
  combined.setAttribute("position", new BufferAttribute(positions, 3));
  combined.setAttribute("normal", new BufferAttribute(normals, 3));
  combined.setAttribute("uv", new BufferAttribute(uvs, 2));
  if (withColor) {
    combined.setAttribute("color", new BufferAttribute(colors, 3));
  }
  combined.computeBoundingSphere();
  return combined;
}
function batchMeshes(group, dynamic = false) {
  dynamic ||= !!group.userData.dynamic;
  const batches = new Map();
  for (const mesh of [...group.children]) {
    if (mesh.isGroup) {
      batchMeshes(mesh, dynamic);
      continue;
    }
    if (dynamic && mesh.material && !Array.isArray(mesh.material) && !mesh.isSprite && !mesh.material.isShaderMaterial && !mesh.material.clippingPlanes?.length )mesh.material = clipMaterial(mesh.material)
    if(!mesh.isMesh || mesh.isInstancedMesh || mesh.isSkinnedMesh || mesh.isReflector || mesh.userData.noBatch || mesh.children.length || !mesh.visible || Array.isArray(mesh.material) || mesh.material.isShaderMaterial || mesh.geometry.attributes.color?.itemSize === 4) continue;
    const key = batchKey(mesh.material, mesh);
    if (!batches.has(key)) {
      batches.set(key, []);
    }
    batches.get(key).push(mesh);
  }
  const merged = new Set();
  for (const [key, meshes] of batches) {
    if (meshes.length === 1) continue;
    const first = meshes[0];
    const useTint = typeof key == "string";
    let material = first.material;
    if (useTint) {
      material = material.clone();
      material.color.setRGB(1, 1, 1);
      material.vertexColors = true;
    }
    const mesh = new Mesh(combineMeshes(meshes, useTint || material.vertexColors), material);
    mesh.renderOrder = first.renderOrder;
    group.add(mesh);
    for (const part of meshes) {
      merged.add(part);
      part.parent = null;
    }
  }
  group.children = group.children.filter(child => !merged.has(child));
}
const PI = Math.PI;
const TAU = 2 * PI;
const wrap = (n, period) => (n % period + period) % period;
const clamp = (n, low, high) => Math.max(low, Math.min(n, high));
const streetEdges = [new Plane(new Vector3(1, 0, 0), 23.99), new Plane(new Vector3(-1, 0, 0), 23.99), new Plane(new Vector3(0, 0, 1), 14.99), new Plane(new Vector3(0, 0, -1), 13.595)];
function createInstances(kit, geometry, material, capacity) {
  const instances = new InstancedMesh(geometry, material, capacity);
  instances.frustumCulled = false;
  instances.userData.noBatch = true;
  instances.instanceMatrix.setUsage(DynamicDrawUsage);
  instances.count = 0;
  kit.root.add(instances);
  return instances;
}
function updateInstances(instances) {
  instances.instanceMatrix.needsUpdate = true;
  if (instances.instanceColor) {
    instances.instanceColor.needsUpdate = true;
  }
}
export { tileMap,enableShadows,seededRandom,paintMap,createKit,batchMeshes,PI,TAU,wrap,clamp,streetEdges,createInstances,updateInstances }
