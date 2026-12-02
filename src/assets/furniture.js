import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { getFurniture, furnitureAsset } from '../room/furniture.js';

// Procedural assets need no downloads, image files, or external model licenses.
// Every call returns an independently owned group; dispose its meshes on removal.
//
// The pieces follow modern Scandinavian furniture: light oak, slim tapered legs, soft
// upholstered cushions and little ornament. Proportions use common retail dimensions:
// sofa seats about 45 cm high and arms about 62 cm; dining tables 75 cm with a 46 cm
// chair seat and roughly 28 cm of knee clearance; a bed frame near 35 cm with a 25 cm
// mattress and a headboard at the catalog height (sources: Castlery, Wayfair and IKEA
// BJÖRKSNÄS product dimensions). Each model is scaled to its exact catalog footprint so
// fit checks and the 3D view always agree.

const OAK = '#d4b28a';
const OAK_DARK = '#b48b62';
const LINEN = '#f3efe6';
const OAT = '#e3d8c4';
const PAINTED = '#f1eee6';

// Seeded random numbers, so every copy of a model is identical.
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Wood grain and fabric weave are drawn once on a canvas in the browser. Node tests
// have no canvas, so they get plain colors.
const textures = new Map();
function texture(kind) {
  if (typeof document === 'undefined') return null;
  if (textures.has(kind)) return textures.get(kind);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return null;
  const random = seeded(kind.length * 977);
  if (kind.startsWith('oak')) {
    canvas.width = canvas.height = 512;
    context.fillStyle = OAK;
    context.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 150; i++) {
      const y = random() * 512;
      const wave = 2 + random() * 6;
      const length = 0.004 + random() * 0.01;
      context.strokeStyle = `rgba(${120 + random() * 30}, ${82 + random() * 20}, ${48 + random() * 15}, ${0.05 + random() * 0.16})`;
      context.lineWidth = 0.6 + random() * 2.2;
      context.beginPath();
      for (let x = 0; x <= 512; x += 8) {
        const offset = Math.sin(x * length + i) * wave + Math.sin(x * length * 3.1 + i * 2) * wave * 0.3;
        if (x === 0) context.moveTo(x, y + offset); else context.lineTo(x, y + offset);
      }
      context.stroke();
    }
  } else {
    canvas.width = canvas.height = 256;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9000; i++) {
      const shade = 226 + Math.floor(random() * 29);
      context.fillStyle = `rgb(${shade}, ${shade}, ${shade})`;
      context.fillRect(Math.floor(random() * 256), Math.floor(random() * 256), 1, 1);
    }
    context.strokeStyle = 'rgba(0, 0, 0, 0.05)';
    context.lineWidth = 1;
    for (let i = 0; i < 256; i += 3) {
      context.beginPath(); context.moveTo(i, 0); context.lineTo(i, 256); context.stroke();
      context.beginPath(); context.moveTo(0, i + 1); context.lineTo(256, i + 1); context.stroke();
    }
  }
  const result = new THREE.CanvasTexture(canvas);
  result.colorSpace = THREE.SRGBColorSpace;
  result.wrapS = result.wrapT = THREE.RepeatWrapping;
  result.anisotropy = 4;
  if (kind === 'oak-vertical') { result.center.set(0.5, 0.5); result.rotation = Math.PI / 2; }
  if (kind === 'fabric') result.repeat.set(3, 3);
  textures.set(kind, result);
  return result;
}

const materials = {
  oak: (vertical = false) => {
    const map = texture(vertical ? 'oak-vertical' : 'oak');
    return new THREE.MeshStandardMaterial({ color: map ? '#ffffff' : OAK, map, roughness: 0.62 });
  },
  fabric: color => new THREE.MeshStandardMaterial({ color, map: texture('fabric'), roughness: 0.96 }),
  paint: color => new THREE.MeshStandardMaterial({ color, roughness: 0.7 }),
  ceramic: color => new THREE.MeshStandardMaterial({ color, roughness: 0.45 }),
  metal: color => new THREE.MeshStandardMaterial({ color, metalness: 0.7, roughness: 0.35 }),
  leaf: color => new THREE.MeshStandardMaterial({ color, roughness: 0.65, side: THREE.DoubleSide }),
};

function builder(group) {
  function add(geometry, material, x, y, z, rotation = [0, 0, 0]) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(...rotation);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  return {
    add,
    // A box with softly rounded edges; radius 0 gives a crisp box.
    box(width, height, depth, x, y, z, material, radius = 0.006, rotation) {
      const r = Math.min(radius, width / 2, height / 2, depth / 2) * 0.999;
      const geometry = r > 0.0005 ? new RoundedBoxGeometry(width, height, depth, 3, r) : new THREE.BoxGeometry(width, height, depth);
      return add(geometry, material, x, y, z, rotation);
    },
    // A round leg that narrows toward the floor, standing on y = bottom.
    leg(x, z, height, top, foot, material, bottom = 0) {
      return add(new THREE.CylinderGeometry(top, foot, height, 14), material, x, bottom + height / 2, z);
    },
    // A horizontal round rail between two points at the same height.
    rail(from, to, y, radius, material) {
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const mesh = add(new THREE.CylinderGeometry(radius, radius, length, 10), material, (from[0] + to[0]) / 2, y, (from[1] + to[1]) / 2);
      mesh.rotation.set(0, -Math.atan2(to[1] - from[1], to[0] - from[0]), Math.PI / 2, 'YXZ');
      return mesh;
    },
  };
}

function buildSofa(group, asset) {
  const { box, leg } = builder(group);
  const oak = materials.oak(true);
  const upholstery = materials.fabric(asset.color);
  const accent = materials.fabric('#c98f6e');
  const oat = materials.fabric(OAT);
  for (const x of [-0.88, 0.88]) for (const z of [-0.34, 0.34]) leg(x, z, 0.14, 0.022, 0.014, oak);
  box(1.68, 0.2, 0.9, 0, 0.24, 0, upholstery, 0.03);
  for (const side of [-1, 1]) box(0.16, 0.48, 0.9, side * 0.92, 0.38, 0, upholstery, 0.06);
  box(1.68, 0.51, 0.16, 0, 0.595, -0.37, upholstery, 0.05);
  for (const side of [-1, 1]) {
    box(0.82, 0.13, 0.62, side * 0.42, 0.405, 0.07, upholstery, 0.05);
    box(0.8, 0.4, 0.17, side * 0.42, 0.56, -0.23, upholstery, 0.07, [-0.12, 0, 0]);
  }
  box(0.4, 0.4, 0.12, -0.58, 0.6, -0.1, accent, 0.06, [-0.28, 0.12, 0.16]);
  box(0.38, 0.38, 0.12, 0.6, 0.6, -0.1, oat, 0.06, [-0.28, -0.1, -0.14]);
}

function buildBed(group, asset) {
  const { box, leg } = builder(group);
  const oak = materials.oak();
  const oakUp = materials.oak(true);
  const linen = materials.fabric(LINEN);
  const duvet = materials.fabric(asset.color);
  const throwBlanket = materials.fabric(OAT);
  const headboardPad = materials.fabric('#d7dccd');
  for (const x of [-0.74, 0.74]) for (const z of [-0.98, 0.98]) leg(x, z, 0.18, 0.03, 0.022, oakUp);
  box(1.6, 0.16, 2.04, 0, 0.26, 0.03, oak, 0.012);
  box(1.6, 1.05, 0.06, 0, 0.525, -1.02, oakUp, 0.012);
  box(1.42, 0.56, 0.05, 0, 0.74, -0.97, headboardPad, 0.03);
  box(1.5, 0.25, 1.96, 0, 0.465, 0.04, linen, 0.05);
  box(1.56, 0.06, 1.44, 0, 0.62, 0.31, duvet, 0.03);
  box(1.56, 0.04, 0.2, 0, 0.665, -0.36, materials.fabric('#eef0e8'), 0.02);
  box(1.58, 0.03, 0.42, 0, 0.665, 0.74, throwBlanket, 0.015);
  for (const x of [-0.36, 0.36]) box(0.62, 0.14, 0.4, x, 0.68, -0.76, linen, 0.065, [-0.22, 0, 0]);
}

function buildTable(group) {
  const { box, leg } = builder(group);
  const oak = materials.oak();
  const oakUp = materials.oak(true);
  box(1.2, 0.03, 0.75, 0, 0.735, 0, oak, 0.008);
  for (const z of [-0.29, 0.29]) box(1.0, 0.07, 0.022, 0, 0.685, z, oak, 0.004);
  for (const x of [-0.51, 0.51]) box(0.022, 0.07, 0.56, x, 0.685, 0, oak, 0.004);
  for (const x of [-0.51, 0.51]) for (const z of [-0.29, 0.29]) leg(x, z, 0.72, 0.026, 0.017, oakUp);
}

function buildChair(group, asset) {
  const { box, leg, rail } = builder(group);
  const oak = materials.oak();
  const oakUp = materials.oak(true);
  const pad = materials.fabric(asset.color === '#ba9874' ? OAT : asset.color);
  for (const x of [-0.2, 0.2]) {
    leg(x, 0.19, 0.43, 0.018, 0.013, oakUp);
    leg(x, -0.2, 0.9, 0.017, 0.014, oakUp);
  }
  rail([-0.2, 0.19], [-0.2, -0.2], 0.16, 0.008, oak);
  rail([0.2, 0.19], [0.2, -0.2], 0.16, 0.008, oak);
  rail([-0.2, 0], [0.2, 0], 0.16, 0.008, oak);
  box(0.5, 0.035, 0.5, 0, 0.4325, 0, oak, 0.008);
  box(0.44, 0.04, 0.42, 0, 0.47, 0.015, pad, 0.018);
  box(0.5, 0.09, 0.03, 0, 0.855, -0.205, oak, 0.012);
  for (const x of [-0.08, 0, 0.08]) box(0.026, 0.34, 0.016, x, 0.64, -0.205, oakUp, 0.005);
}

function buildDresser(group) {
  const { box, leg, add } = builder(group);
  const oak = materials.oak();
  const oakUp = materials.oak(true);
  const body = materials.paint(PAINTED);
  for (const x of [-0.54, 0.54]) for (const z of [-0.19, 0.17]) leg(x, z, 0.14, 0.02, 0.014, oakUp);
  box(1.2, 0.72, 0.46, 0, 0.5, -0.02, body, 0.01);
  box(1.2, 0.04, 0.47, 0, 0.88, -0.015, oak, 0.006);
  const knob = materials.oak(true);
  for (const y of [0.27, 0.5, 0.73]) {
    box(1.13, 0.215, 0.02, 0, y, 0.22, oak, 0.004);
    for (const x of [-0.28, 0.28]) add(new THREE.CylinderGeometry(0.014, 0.012, 0.02, 14), knob, x, y + 0.04, 0.24, [Math.PI / 2, 0, 0]);
  }
}

function buildBookshelf(group) {
  const { box } = builder(group);
  const oak = materials.oak();
  const oakUp = materials.oak(true);
  for (const side of [-1, 1]) box(0.025, 1.8, 0.35, side * 0.4375, 0.9, 0, oakUp, 0.004);
  box(0.85, 1.74, 0.01, 0, 0.9, -0.17, materials.paint('#e8e2d6'), 0);
  box(0.85, 0.06, 0.02, 0, 0.03, 0.155, oak, 0.003);
  const shelves = [0.0725, 0.5, 0.925, 1.35, 1.7875];
  for (const y of shelves) box(0.85, 0.025, 0.33, 0, y, 0, oak, 0.003);
  const random = seeded(11);
  const spines = ['#8b9a7c', '#d9cfbb', '#c98f6e', '#56636b', '#efe9dc', '#a7b5a0', '#7a6a58', '#c2b59b'].map(materials.paint);
  // Books on the lower three shelves, leaving space for a vase and a stack on top.
  [0.0725, 0.5, 0.925].forEach((shelf, row) => {
    let x = -0.4 + random() * 0.05;
    const end = row === 1 ? 0.12 : 0.38;
    while (x < end) {
      const thickness = 0.022 + random() * 0.025;
      const height = 0.2 + random() * 0.11;
      const depth = 0.15 + random() * 0.07;
      box(thickness, height, depth, x + thickness / 2, shelf + 0.0125 + height / 2, 0.02, spines[Math.floor(random() * spines.length)], 0.002);
      x += thickness + 0.002 + (random() < 0.12 ? 0.03 : 0);
    }
  });
  // A leaning book, a short stack and a small vase on the higher shelves.
  box(0.03, 0.24, 0.17, 0.3, 0.5 + 0.0125 + 0.12, 0.02, spines[3], 0.002, [0, 0, -0.28]);
  for (const [index, color] of [spines[1], spines[0], spines[2]].entries()) box(0.24 - index * 0.02, 0.03, 0.17, -0.22, 1.35 + 0.0125 + 0.015 + index * 0.03, 0.02, color, 0.003);
  const vase = new THREE.LatheGeometry([[0, 0], [0.045, 0], [0.055, 0.04], [0.05, 0.1], [0.028, 0.15], [0.03, 0.17], [0, 0.17]].map(([r, y]) => new THREE.Vector2(r, y)), 24);
  builder(group).add(vase, materials.ceramic('#ede6d8'), 0.2, 1.3625, 0.02);
}

function buildPlant(group, asset) {
  const { add } = builder(group);
  const random = seeded(29);
  // A ceramic pot with a rim and soil, then a fiddle-leaf fig rising out of it.
  const pot = new THREE.LatheGeometry([[0, 0], [0.13, 0], [0.145, 0.03], [0.17, 0.3], [0.18, 0.31], [0.18, 0.34], [0.16, 0.34], [0.15, 0.32], [0, 0.32]].map(([r, y]) => new THREE.Vector2(r, y)), 40);
  add(pot, materials.ceramic('#e9e3d8'), 0, 0, 0);
  add(new THREE.CylinderGeometry(0.15, 0.15, 0.01, 32), materials.paint('#4a3b2e'), 0, 0.325, 0);
  const stem = materials.paint('#6b5a43');
  const greens = ['#4f7038', '#5d7f43', asset.color].map(materials.leaf);
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.bezierCurveTo(0.075, 0.03, 0.07, 0.13, 0, 0.17);
  leafShape.bezierCurveTo(-0.07, 0.13, -0.075, 0.03, 0, 0);
  const leafGeometry = new THREE.ShapeGeometry(leafShape, 8);
  const stems = [[0.02, 0.0, 0.08, 0.04], [-0.03, 0.02, -0.07, 0.06], [0.0, -0.03, 0.03, -0.08]];
  stems.forEach(([x, z, leanX, leanZ], index) => {
    const height = 0.62 - index * 0.08;
    const trunk = add(new THREE.CylinderGeometry(0.008, 0.011, height, 8), stem, x + leanX / 2, 0.33 + height / 2, z + leanZ / 2);
    trunk.rotation.set(leanZ / height, 0, -leanX / height);
    const leaves = 9 - index * 2;
    for (let i = 0; i < leaves; i++) {
      const share = (i + 1) / (leaves + 1);
      const pivot = new THREE.Group();
      pivot.position.set(x + leanX * share, 0.33 + height * (0.35 + share * 0.65), z + leanZ * share);
      pivot.rotation.y = i * 2.4 + index + random() * 0.5;
      const leaf = new THREE.Mesh(leafGeometry, greens[Math.floor(random() * greens.length)]);
      const size = 0.8 + random() * 0.5;
      leaf.scale.set(size, size, size);
      leaf.rotation.set(0.9 + random() * 0.4 - share * 0.4, 0, (random() - 0.5) * 0.5);
      leaf.castShadow = true;
      pivot.add(leaf);
      group.add(pivot);
    }
  });
}

// An L-shaped sectional: a three-seat sofa with a chaise on the right.
function buildSectional(group, asset) {
  const { box, leg } = builder(group);
  const oak = materials.oak(true);
  const upholstery = materials.fabric(asset.color);
  const oat = materials.fabric(OAT);
  for (const [x, z] of [[-1.24, -0.88], [-1.24, -0.1], [1.24, -0.88], [1.24, 0.88], [0.5, 0.88]]) leg(x, z, 0.14, 0.022, 0.014, oak);
  box(2.64, 0.2, 0.95, 0, 0.24, -0.49, upholstery, 0.03);
  box(0.9, 0.2, 0.98, 0.87, 0.24, 0.475, upholstery, 0.03);
  box(2.64, 0.5, 0.16, 0, 0.6, -0.885, upholstery, 0.05);
  box(0.16, 0.48, 0.95, -1.24, 0.38, -0.49, upholstery, 0.06);
  box(0.16, 0.48, 1.93, 1.24, 0.38, 0, upholstery, 0.06);
  for (const x of [-0.8, -0.1]) box(0.68, 0.13, 0.7, x, 0.405, -0.43, upholstery, 0.05);
  box(0.74, 0.13, 1.68, 0.8, 0.405, 0.07, upholstery, 0.05);
  for (const x of [-0.8, -0.1, 0.8]) box(0.66, 0.4, 0.17, x, 0.56, -0.74, upholstery, 0.07, [-0.12, 0, 0]);
  box(0.4, 0.38, 0.12, -1.0, 0.6, -0.6, oat, 0.06, [-0.28, 0.12, 0.16]);
}

function buildArmchair(group, asset) {
  const { box, leg } = builder(group);
  const oak = materials.oak(true);
  const upholstery = materials.fabric(asset.color);
  for (const x of [-0.36, 0.36]) for (const z of [-0.36, 0.36]) leg(x, z, 0.14, 0.02, 0.013, oak);
  box(0.84, 0.2, 0.89, 0, 0.24, 0, upholstery, 0.03);
  for (const side of [-1, 1]) box(0.15, 0.46, 0.89, side * 0.345, 0.37, 0, upholstery, 0.06);
  box(0.84, 0.5, 0.15, 0, 0.59, -0.37, upholstery, 0.05);
  box(0.54, 0.13, 0.64, 0, 0.405, 0.08, upholstery, 0.05);
  box(0.52, 0.38, 0.16, 0, 0.56, -0.24, upholstery, 0.07, [-0.12, 0, 0]);
}

function buildCoffeeTable(group) {
  const { box, leg } = builder(group);
  const oak = materials.oak();
  const oakUp = materials.oak(true);
  box(1.22, 0.04, 0.61, 0, 0.44, 0, oak, 0.01);
  box(1.1, 0.02, 0.49, 0, 0.12, 0, oak, 0.004);
  for (const x of [-0.56, 0.56]) for (const z of [-0.25, 0.25]) leg(x, z, 0.42, 0.022, 0.016, oakUp);
  // A short stack of books and a small bowl on top.
  for (const [index, color] of ['#56636b', '#d9cfbb', '#c98f6e'].entries()) box(0.26 - index * 0.02, 0.03, 0.19, -0.3, 0.475 + index * 0.03, 0.02, materials.paint(color), 0.003);
  const bowl = new THREE.LatheGeometry([[0, 0], [0.05, 0], [0.09, 0.03], [0.1, 0.06], [0.092, 0.06], [0.08, 0.035], [0, 0.012]].map(([r, y]) => new THREE.Vector2(r, y)), 28);
  builder(group).add(bowl, materials.ceramic('#ede6d8'), 0.28, 0.46, 0);
}

function buildSideTable(group) {
  const { box, leg, add } = builder(group);
  const oak = materials.oak();
  const oakUp = materials.oak(true);
  box(0.51, 0.03, 0.51, 0, 0.595, 0, oak, 0.008);
  box(0.45, 0.02, 0.45, 0, 0.18, 0, oak, 0.004);
  for (const x of [-0.22, 0.22]) for (const z of [-0.22, 0.22]) leg(x, z, 0.58, 0.016, 0.012, oakUp);
  const vase = new THREE.LatheGeometry([[0, 0], [0.04, 0], [0.05, 0.05], [0.03, 0.12], [0.032, 0.14], [0, 0.14]].map(([r, y]) => new THREE.Vector2(r, y)), 24);
  add(vase, materials.ceramic('#c98f6e'), 0.08, 0.61, 0.05);
}

function buildTvStand(group) {
  const { box, leg, add } = builder(group);
  const oak = materials.oak();
  const oakUp = materials.oak(true);
  const screen = new THREE.MeshStandardMaterial({ color: '#15181b', roughness: 0.25, metalness: 0.3 });
  for (const x of [-0.7, 0.7]) for (const z of [-0.16, 0.16]) leg(x, z, 0.1, 0.018, 0.013, oakUp);
  box(1.52, 0.46, 0.41, 0, 0.33, 0, oak, 0.008);
  for (const x of [-0.38, 0.38]) {
    box(0.72, 0.4, 0.015, x, 0.33, 0.207, materials.paint('#e8e2d6'), 0.004);
    add(new THREE.CylinderGeometry(0.01, 0.01, 0.12, 10), oakUp, x + (x < 0 ? 0.3 : -0.3), 0.33, 0.22);
  }
  // A 55 in TV on its stand.
  box(0.34, 0.015, 0.2, 0, 0.567, -0.04, screen, 0.004);
  box(0.06, 0.06, 0.04, 0, 0.6, -0.06, screen, 0.004);
  box(1.23, 0.71, 0.035, 0, 0.955, -0.06, screen, 0.006);
}

function buildRug(group, asset) {
  const { box } = builder(group);
  box(2.44, 0.008, 3.05, 0, 0.004, 0, materials.fabric(asset.color), 0);
  box(2.2, 0.009, 2.81, 0, 0.0045, 0, materials.fabric('#ece3d3'), 0);
  box(1.96, 0.01, 2.57, 0, 0.005, 0, materials.fabric(asset.color), 0);
}

function buildFloorLamp(group, asset) {
  const { add } = builder(group);
  const metal = materials.metal('#3b3b3b');
  add(new THREE.CylinderGeometry(0.14, 0.15, 0.03, 32), metal, 0, 0.015, 0);
  add(new THREE.CylinderGeometry(0.011, 0.011, 1.34, 12), metal, 0, 0.7, 0);
  const shade = new THREE.MeshStandardMaterial({ color: asset.color, roughness: 0.9, side: THREE.DoubleSide, emissive: '#fff4dd', emissiveIntensity: 0.25 });
  add(new THREE.CylinderGeometry(0.165, 0.205, 0.3, 40, 1, true), shade, 0, 1.48, 0);
}

function buildNightstand(group) {
  const { box, leg, add } = builder(group);
  const oak = materials.oak();
  const oakUp = materials.oak(true);
  const body = materials.paint(PAINTED);
  for (const x of [-0.24, 0.24]) for (const z of [-0.17, 0.17]) leg(x, z, 0.16, 0.016, 0.012, oakUp);
  box(0.56, 0.45, 0.41, 0, 0.385, -0.01, body, 0.01);
  box(0.56, 0.03, 0.43, 0, 0.625, 0, oak, 0.006);
  box(0.5, 0.17, 0.015, 0, 0.5, 0.2, oak, 0.004);
  add(new THREE.CylinderGeometry(0.014, 0.012, 0.02, 14), oakUp, 0, 0.52, 0.215, [Math.PI / 2, 0, 0]);
}

function buildWardrobe(group) {
  const { box, add } = builder(group);
  const oak = materials.oak(true);
  const body = materials.paint(PAINTED);
  box(1.0, 0.06, 0.57, 0, 0.03, -0.01, oak, 0.004);
  box(1.02, 1.9, 0.6, 0, 1.01, 0, body, 0.01);
  box(1.02, 0.04, 0.61, 0, 1.98, 0, oak, 0.006);
  for (const x of [-0.252, 0.252]) {
    box(0.49, 1.84, 0.015, x, 1.01, 0.305, body, 0.004);
    add(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 10), oak, x + (x < 0 ? 0.21 : -0.21), 1.1, 0.325);
  }
}

function buildRoundTable(group) {
  const { add } = builder(group);
  const oak = materials.oak();
  const oakUp = materials.oak(true);
  add(new THREE.CylinderGeometry(0.535, 0.535, 0.035, 56), oak, 0, 0.7425, 0);
  add(new THREE.CylinderGeometry(0.05, 0.07, 0.68, 20), oakUp, 0, 0.385, 0);
  add(new THREE.CylinderGeometry(0.26, 0.28, 0.045, 40), oak, 0, 0.0225, 0);
}

function buildBarStool(group) {
  const { leg, add, rail } = builder(group);
  const oak = materials.oak();
  const oakUp = materials.oak(true);
  add(new THREE.CylinderGeometry(0.19, 0.18, 0.05, 36), oak, 0, 0.635, 0);
  for (const [x, z] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]]) leg(x, z, 0.61, 0.016, 0.013, oakUp);
  for (const [from, to] of [[[-0.15, -0.15], [0.15, -0.15]], [[0.15, -0.15], [0.15, 0.15]], [[0.15, 0.15], [-0.15, 0.15]], [[-0.15, 0.15], [-0.15, -0.15]]]) rail(from, to, 0.24, 0.009, oak);
}

function buildKitchenIsland(group, asset) {
  const { box, leg, add } = builder(group);
  const oak = materials.oak();
  const oakUp = materials.oak(true);
  const body = materials.paint(asset.color);
  for (const x of [-0.56, 0.56]) for (const z of [-0.25, 0.25]) leg(x, z, 0.08, 0.025, 0.025, materials.metal('#3b3b3b'));
  box(1.14, 0.78, 0.55, 0, 0.47, 0, body, 0.008);
  box(1.22, 0.05, 0.61, 0, 0.885, 0, oak, 0.008);
  for (const x of [-0.29, 0.29]) {
    box(0.54, 0.72, 0.015, x, 0.47, 0.28, body, 0.004);
    add(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 10), oakUp, x + (x < 0 ? 0.22 : -0.22), 0.72, 0.3);
  }
}

function buildFridge(group, asset) {
  const { box, add } = builder(group);
  const steel = materials.metal(asset.color);
  const dark = materials.metal('#4a4d50');
  box(0.76, 1.69, 0.72, 0, 0.865, -0.035, steel, 0.02);
  box(0.74, 1.08, 0.04, 0, 1.18, 0.345, steel, 0.015);
  box(0.74, 0.55, 0.04, 0, 0.335, 0.345, steel, 0.015);
  box(0.76, 0.04, 0.7, 0, 0.02, -0.03, dark, 0.004);
  // A long bar on the fridge door and a crosswise one on the freezer drawer.
  add(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 12), dark, -0.3, 1.2, 0.385);
  add(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 12), dark, 0, 0.5, 0.385, [0, 0, Math.PI / 2]);
}

function buildPainting(group, asset) {
  const { box, add, leg } = builder(group);
  const frame = materials.paint('#3c4a3e');
  const canvas = materials.paint('#f7f3e8');
  const oak = materials.oak();
  // A leaning framed canvas resting on a small oak easel.
  leg(-0.32, -0.08, 0.76, 0.015, 0.012, oak);
  leg(0.32, -0.08, 0.76, 0.015, 0.012, oak);
  box(0.64, 0.02, 0.02, 0, 0.25, -0.08, oak, 0.002);
  box(0.4, 0.025, 0.08, 0, 0.1, 0.08, oak, 0.003);
  const lean = [-0.08, 0, 0];
  box(0.9, 0.7, 0.04, 0, 0.44, 0.02, frame, 0.008, lean);
  box(0.8, 0.6, 0.012, 0, 0.44, 0.043, canvas, 0.002, lean);
  box(0.22, 0.3, 0.006, -0.2, 0.42, 0.051, materials.paint(asset.color), 0.001, lean);
  add(new THREE.CylinderGeometry(0.11, 0.11, 0.006, 32), materials.paint('#c98f6e'), 0.06, 0.43, 0.051, [Math.PI / 2 - 0.08, 0, 0]);
  box(0.14, 0.28, 0.006, 0.25, 0.46, 0.051, materials.paint('#d9cbb4'), 0.001, lean);
}

const builders = {
  sofa: buildSofa, loveseat: buildSofa, sectional: buildSectional, armchair: buildArmchair, coffeeTable: buildCoffeeTable, sideTable: buildSideTable, tvStand: buildTvStand,
  bed: buildBed, twinBed: buildBed, fullBed: buildBed, kingBed: buildBed, nightstand: buildNightstand, dresser: buildDresser, wardrobe: buildWardrobe, bookshelf: buildBookshelf,
  table: buildTable, diningTable6: buildTable, roundTable: buildRoundTable, chair: buildChair, barStool: buildBarStool, kitchenIsland: buildKitchenIsland, fridge: buildFridge,
  rug: buildRug, floorLamp: buildFloorLamp, plant: buildPlant, painting: buildPainting,
};

export function createFurnitureModel(type, dimensions = {}) {
  const asset = furnitureAsset({ ...dimensions, type });
  const build = builders[type];
  if (!asset || !build) return null;
  const group = new THREE.Group();
  group.name = asset.name;
  // The details are built inside a holder, then fitted to the exact catalog size and
  // centered on the floor, so placement and fit checks match what people see.
  const holder = new THREE.Group();
  build(holder, asset);
  group.add(holder);
  const bounds = new THREE.Box3().setFromObject(holder);
  const size = bounds.getSize(new THREE.Vector3());
  holder.scale.set(asset.width / size.x, asset.height / size.y, asset.depth / size.z);
  const center = bounds.getCenter(new THREE.Vector3());
  holder.position.set(-center.x * holder.scale.x, -bounds.min.y * holder.scale.y, -center.z * holder.scale.z);
  return group;
}
