import * as THREE from 'three';
import { createFurnitureModel } from '../assets/furniture.js';
import { furnitureTransform } from '../room/schema.js';
import { buildRoomShell } from './roomShell';

// Still 3D pictures of saved rooms for the My Spaces cards. One hidden renderer draws each room
// in turn and keeps the picture, so a long list of spaces needs only one 3D view.
const WIDTH = 720;
const HEIGHT = 600;
// Plan walls facing the camera drop to this share of their height, as in the editor.
const CUTAWAY = 0.12;

let renderer = null;
let queue = Promise.resolve();
const pending = new Map();
const done = new Map();

const keyOf = room => `${room.id}|${room.updatedAt ?? ''}|${room.furniture.length}`;

function sharedRenderer() {
  if (renderer === false) return null;
  if (!renderer) {
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    } catch {
      renderer = false;
      return null;
    }
    renderer.setPixelRatio(1);
    renderer.setSize(WIDTH, HEIGHT, false);
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
  }
  return renderer;
}

async function draw(room) {
  const gl = sharedRenderer();
  if (!gl) return null;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#d1cbbf', 2.2));
  const sun = new THREE.DirectionalLight('#ffffff', 2.4);
  sun.position.set(6, 12, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const reach = Math.max(room.width, room.depth) / 2 + 1;
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: 60 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);

  const shell = buildRoomShell(scene, room);
  for (const item of room.furniture) {
    const model = createFurnitureModel(item.type, item);
    if (!model) continue;
    const transform = furnitureTransform(room, item);
    model.position.set(transform.x, transform.y, transform.z);
    model.rotation.y = transform.rotationY;
    model.traverse(object => { if (object.isMesh) { object.castShadow = true; object.receiveShadow = true; } });
    scene.add(model);
  }
  await shell.ready;

  // The landing page's three-quarter view, moved back until the whole room fits the picture.
  const camera = new THREE.PerspectiveCamera(30, WIDTH / HEIGHT, 0.1, 400);
  const target = new THREE.Vector3(0, room.height * 0.12, 0);
  const direction = new THREE.Vector3(1, 0.95, 1.1).normalize();
  const corners = [];
  for (const x of [-room.width / 2, room.width / 2]) for (const y of [0, room.height]) for (const z of [-room.depth / 2, room.depth / 2]) corners.push(new THREE.Vector3(x, y, z));
  let distance = Math.max(room.width, room.depth, room.height) * 3;
  for (let step = 0; step < 6; step++) {
    camera.position.copy(target).addScaledVector(direction, distance);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    const extent = Math.max(...corners.map(corner => { const point = corner.clone().project(camera); return Math.max(Math.abs(point.x), Math.abs(point.y)); }));
    distance *= extent / 0.86;
  }
  camera.position.copy(target).addScaledVector(direction, distance);
  camera.lookAt(target);
  camera.updateMatrixWorld();

  // Plan walls between the camera and the room drop to a low ledge, as in the editor.
  const halfDiagonal = Math.hypot(room.width, room.depth) / 2;
  const toward = new THREE.Vector2(camera.position.x - target.x, camera.position.z - target.z).normalize();
  for (const wall of shell.cutaway) {
    if (((wall.x - target.x) * toward.x + (wall.z - target.z) * toward.y) / halfDiagonal > 0.12) wall.apply(CUTAWAY);
  }

  gl.render(scene, camera);
  const url = gl.domElement.toDataURL('image/png');
  shell.dispose();
  const materials = new Set();
  scene.traverse(object => { object.geometry?.dispose(); [object.material].flat().forEach(material => material && materials.add(material)); });
  materials.forEach(material => { material.map?.dispose(); material.dispose(); });
  return url;
}

/** The picture already drawn for this version of the room, or null. */
export const drawnPicture = room => done.get(keyOf(room)) ?? null;

/** A data URL of the room in 3D, or null when 3D isn't available in this browser. */
export function roomPicture(room) {
  const key = keyOf(room);
  if (done.has(key)) return Promise.resolve(done.get(key));
  if (!pending.has(key)) {
    const job = queue.then(() => draw(room)).catch(() => null).then(url => {
      pending.delete(key);
      if (url) done.set(key, url);
      return url;
    });
    queue = job;
    pending.set(key, job);
  }
  return pending.get(key);
}
