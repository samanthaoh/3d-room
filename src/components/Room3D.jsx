import { floorPolygon, signedArea } from '../room/outline.js';
import { moveFurniture, rotateFurniture } from '../room/manipulation.js';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { createFurnitureModel } from '../assets/furniture.js';
import { furnitureTransform } from '../room/schema.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { carriesFurniture, draggedFurniture } from './furnitureDrag';
import { floorPlanTexture } from './floorPlanTexture';
import { DOOR_HEIGHT, SILL_HEIGHT, openingsInRoom, wallsInRoom } from '../room/plan.js';

// Plan walls facing the camera drop to this share of their height, so the room stays visible.
const CUTAWAY = 0.12;

export default function Room3D({ room, selectedId, onSelect, tool = 'move', onTransform, onDropFurniture }) {
  const host = useRef(null);
  const actions = useRef({});
  const cameraState = useRef(null);
  const callbacks = useRef({ onSelect, onTransform, onDropFurniture });
  callbacks.current = { onSelect, onTransform, onDropFurniture };
  const editable = Boolean(onTransform);
  const selectable = Boolean(onSelect);
  const [error, setError] = useState('');
  const planKey = JSON.stringify([room.plan ?? null, room.planOpacity ?? null, room.planWalls ?? null]);

  useEffect(() => {
    const container = host.current;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      setError('3D is unavailable in this browser. Enable hardware acceleration or use the 2D view.');
      return;
    }
    setError('');
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#edf0e6');
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 300);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);
    renderer.domElement.setAttribute('aria-label', 'Interactive 3D room. Drag to orbit, scroll to zoom, right-drag to pan.');
    renderer.domElement.tabIndex = 0;
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.minDistance = 1;
    controls.maxDistance = 100;
    const size = Math.max(room.width, room.depth, room.height, 3);
    function render() { renderer.render(scene, camera); }
    function reset() {
      controls.target.set(0, room.height / 3, 0);
      // Close enough that the room fills most of the view, backing off on narrow screens.
      const distance = size * Math.max(1.05, 0.8 / camera.aspect);
      camera.position.set(distance, distance * 0.8, distance);
      controls.update();
      applyCutaway(true);
      render();
    }
    actions.current = {
      reset,
      zoom: factor => { camera.position.sub(controls.target).multiplyScalar(factor).clampLength(1, 100).add(controls.target); controls.update(); render(); },
    };
    scene.add(new THREE.HemisphereLight(0xffffff, 0x899377, 2.5));
    const light = new THREE.DirectionalLight(0xffffff, 3);
    light.position.set(4, 8, 6);
    // Soft shadows ground the furniture on the floor.
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    light.castShadow = true;
    light.shadow.mapSize.set(2048, 2048);
    const reach = Math.max(room.width, room.depth) / 2 + 1;
    Object.assign(light.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: 40 });
    light.shadow.bias = -0.0004;
    light.shadow.normalBias = 0.02;
    scene.add(light);
    function box(width, height, depth, x, y, z, color) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
      mesh.position.set(x, y, z);
      scene.add(mesh);
      return mesh;
    }
    const planWalls = wallsInRoom(room);
    // Rooms built from a floor plan take their shape from its walls; typed rooms can be L or U shaped.
    const shaped = Boolean(room.outline) && !planWalls.length;
    const polygon = floorPolygon(room);
    if (signedArea(polygon) < 0) polygon.reverse();
    let disposed = false;
    // The top face of the floor, which carries the plan picture once it loads.
    let floorTop = null;
    if (shaped) {
      const shape = new THREE.Shape(polygon.map(p => new THREE.Vector2(p.x - room.width / 2, room.depth / 2 - p.y)));
      const floorMesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: room.floorColor, roughness: 0.85, side: THREE.DoubleSide }));
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.receiveShadow = true;
      scene.add(floorMesh);
    } else {
      const floor3d = box(room.width, 0.12, room.depth, 0, -0.06, 0, room.floorColor);
      floor3d.receiveShadow = true;
      // The floor plan is drawn onto the top of the floor once its image has loaded.
      floorTop = floor3d.material.clone();
      floor3d.material = [floor3d.material, floor3d.material, floorTop, floor3d.material, floor3d.material, floor3d.material];
      floorPlanTexture(room).then(texture => {
        if (!texture) return;
        if (disposed) { texture.dispose(); return; }
        floorTop.map = texture;
        floorTop.color.set('#ffffff');
        floorTop.needsUpdate = true;
        render();
      }).catch(() => {});
    }
    const height = room.height;
    // Plan walls that drop to a low ledge while they stand between the camera and the room.
    const cutaway = [];
    if (planWalls.length) {
      // Solid walls built exactly on the plan's wall lines, at their drawn thickness.
      const solidWall = new THREE.MeshStandardMaterial({ color: room.wallColor, roughness: 0.9 });
      for (const wall of planWalls) {
        const dx = wall.b[0] - wall.a[0];
        const dy = wall.b[1] - wall.a[1];
        const length = Math.hypot(dx, dy);
        if (length < 0.05) continue;
        const geometry = new THREE.BoxGeometry(length, height, wall.thickness);
        geometry.translate(0, height / 2, 0);
        const mesh = new THREE.Mesh(geometry, solidWall);
        const x = (wall.a[0] + wall.b[0]) / 2 - room.width / 2;
        const z = (wall.a[1] + wall.b[1]) / 2 - room.depth / 2;
        mesh.position.set(x, 0, z);
        mesh.rotation.y = -Math.atan2(dy, dx);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.isWall = true;
        scene.add(mesh);
        cutaway.push({ x, z, cut: 1, target: 1, apply: cut => { mesh.scale.y = cut; } });
      }
      // Doorways keep the wall above the door; windows add a sill below and glass between.
      const glass = new THREE.MeshStandardMaterial({ color: '#cfe2ea', roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.32, depthWrite: false });
      const frame = new THREE.MeshStandardMaterial({ color: '#f4f2ec', roughness: 0.6 });
      const doorTop = Math.min(DOOR_HEIGHT, height - 0.1);
      for (const opening of openingsInRoom(room)) {
        const dx = opening.b[0] - opening.a[0];
        const dy = opening.b[1] - opening.a[1];
        const length = Math.hypot(dx, dy);
        const group = new THREE.Group();
        const x = (opening.a[0] + opening.b[0]) / 2 - room.width / 2;
        const z = (opening.a[1] + opening.b[1]) / 2 - room.depth / 2;
        group.position.set(x, 0, z);
        group.rotation.y = -Math.atan2(dy, dx);
        const part = (partHeight, base, depth, material, castShadow = true) => {
          const geometry = new THREE.BoxGeometry(length, partHeight, depth);
          geometry.translate(0, partHeight / 2, 0);
          const mesh = new THREE.Mesh(geometry, material);
          mesh.position.y = base;
          mesh.castShadow = castShadow;
          mesh.receiveShadow = true;
          mesh.userData.isWall = true;
          group.add(mesh);
          return mesh;
        };
        const header = height - doorTop > 0.01 ? part(height - doorTop, doorTop, opening.thickness, solidWall) : null;
        const upper = [header];
        let sill = null;
        if (opening.kind === 'window' && doorTop > SILL_HEIGHT + 0.2) {
          sill = part(SILL_HEIGHT, 0, opening.thickness, solidWall);
          upper.push(part(doorTop - SILL_HEIGHT, SILL_HEIGHT, 0.02, glass, false));
          upper.push(part(0.04, SILL_HEIGHT, opening.thickness + 0.04, frame));
          upper.push(part(0.04, doorTop - 0.04, opening.thickness + 0.02, frame));
        }
        scene.add(group);
        // When the wall drops to a ledge, the parts above it go and the sill shrinks to match.
        cutaway.push({ x, z, cut: 1, target: 1, apply: cut => {
          for (const mesh of upper) if (mesh) mesh.visible = cut > 0.5;
          if (sill) sill.scale.y = Math.min(1, cut * height / SILL_HEIGHT);
        } });
      }
    } else if (shaped) {
      // Interior-facing planes hide near walls from outside, keeping the room visible.
      const wallMaterial = new THREE.MeshStandardMaterial({ color: room.wallColor, side: THREE.FrontSide, roughness: 0.9 });
      polygon.forEach((a, i) => {
        const b = polygon[(i + 1) % polygon.length];
        const wall = new THREE.Mesh(new THREE.PlaneGeometry(Math.hypot(b.x - a.x, b.y - a.y), room.height), wallMaterial);
        wall.position.set((a.x + b.x - room.width) / 2, room.height / 2, (a.y + b.y - room.depth) / 2);
        wall.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x);
        wall.receiveShadow = true;
        wall.userData.isWall = true;
        scene.add(wall);
      });
    } else {
      // Interior-facing planes hide near walls from outside, keeping the room visible.
      const wallMaterial = new THREE.MeshStandardMaterial({ color: room.wallColor, side: THREE.FrontSide, roughness: 0.9 });
      for (const [width, x, z, rotation] of [
        [room.width, 0, -room.depth / 2, 0],
        [room.width, 0, room.depth / 2, Math.PI],
        [room.depth, -room.width / 2, 0, Math.PI / 2],
        [room.depth, room.width / 2, 0, -Math.PI / 2],
      ]) {
        const wall = new THREE.Mesh(new THREE.PlaneGeometry(width, height), wallMaterial);
        wall.position.set(x, height / 2, z);
        wall.rotation.y = rotation;
        wall.receiveShadow = true;
        wall.userData.isWall = true;
        scene.add(wall);
      }
    }
    let fading = 0;
    function applyCutaway(instant = false) {
      if (!cutaway.length) return;
      const dx = camera.position.x - controls.target.x;
      const dz = camera.position.z - controls.target.z;
      const distance = Math.hypot(dx, dz) || 1;
      const halfDiagonal = Math.hypot(room.width, room.depth) / 2;
      let moving = false;
      for (const wall of cutaway) {
        const towardCamera = ((wall.x - controls.target.x) * dx + (wall.z - controls.target.z) * dz) / distance / halfDiagonal;
        wall.target = towardCamera > 0.12 ? CUTAWAY : 1;
        if (instant || Math.abs(wall.cut - wall.target) < 0.01) wall.cut = wall.target;
        else { wall.cut += (wall.target - wall.cut) * 0.3; moving = true; }
        wall.apply(wall.cut);
      }
      if (moving && !fading) fading = requestAnimationFrame(() => { fading = 0; applyCutaway(); render(); });
    }
    const models = new Map();
    for (const item of room.furniture) {
      const model = createFurnitureModel(item.type, item);
      if (!model) continue;
      const transform = furnitureTransform(room, item);
      model.position.set(transform.x, transform.y, transform.z);
      model.rotation.y = transform.rotationY;
      model.traverse(object => { object.userData.itemId = item.id; });
      scene.add(model);
      models.set(item.id, model);
      if (item.id === selectedId) {
        scene.add(new THREE.BoxHelper(model, '#517b38'));
      }
    }

    const raycaster = new THREE.Raycaster();
    let pointerStart = null;
    let drag = null;
    const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    function cast(event) {
      const rect = renderer.domElement.getBoundingClientRect();
      raycaster.setFromCamera(new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1), camera);
    }
    const pointerDown = event => {
      if (renderer.getContext().isContextLost() || event.button !== 0 || drag) return;
      if (pointerStart && pointerStart.pointerId !== event.pointerId) return;
      pointerStart = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
      cast(event);
      const hit = raycaster.intersectObjects(scene.children, true).find(hit => hit.object.isMesh && !hit.object.userData.isWall);
      const item = room.furniture.find(item => item.id === hit?.object.userData.itemId);
      const point = raycaster.ray.intersectPlane(floor, new THREE.Vector3());
      if (!item || !point || !editable || tool === 'camera') return;
      drag = { item, point: point.clone(), pointerId: event.pointerId, patch: {} };
      controls.enabled = false;
      event.stopImmediatePropagation();
      renderer.domElement.setPointerCapture(event.pointerId);
      renderer.domElement.style.cursor = 'grabbing';
    };
    const pointerMove = event => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      event.stopImmediatePropagation();
      cast(event);
      const point = raycaster.ray.intersectPlane(floor, new THREE.Vector3());
      if (tool === 'rotate') drag.patch = rotateFurniture(drag.item, event.clientX - pointerStart.x, event.shiftKey);
      else if (point) drag.patch = moveFurniture(drag.item, (point.x - drag.point.x) / room.width * 100, (point.z - drag.point.z) / room.depth * 100);
      const transform = furnitureTransform(room, { ...drag.item, ...drag.patch });
      const model = models.get(drag.item.id);
      model.position.set(transform.x, transform.y, transform.z);
      model.rotation.y = transform.rotationY;
      scene.children.filter(object => object.isBoxHelper || object.type === 'BoxHelper').forEach(helper => helper.update());
      render();
    };
    function finish(event, cancel = false) {
      if (pointerStart && event.pointerId !== pointerStart.pointerId) return;
      if (drag) {
        if (event.pointerId !== drag.pointerId) return;
        event.stopImmediatePropagation();
        const completed = drag;
        drag = null;
        controls.enabled = true;
        renderer.domElement.style.cursor = '';
        if (renderer.domElement.hasPointerCapture(event.pointerId)) renderer.domElement.releasePointerCapture(event.pointerId);
        const patch = cancel ? { x: completed.item.x, y: completed.item.y, rotation: completed.item.rotation } : completed.patch;
        callbacks.current.onTransform?.(completed.item.id, patch);
        callbacks.current.onSelect?.(completed.item.id);
      } else if (!cancel && tool !== 'camera' && selectable && pointerStart && Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) <= 5) {
        cast(event);
        const hit = raycaster.intersectObjects(scene.children, true).find(hit => hit.object.isMesh && !hit.object.userData.isWall);
        callbacks.current.onSelect?.(hit?.object.userData.itemId || null);
      }
      pointerStart = null;
    }
    const pointerUp = event => finish(event);
    const pointerCancel = event => finish(event, true);
    renderer.domElement.addEventListener('pointerdown', pointerDown, true);
    renderer.domElement.addEventListener('pointermove', pointerMove, true);
    renderer.domElement.addEventListener('pointerup', pointerUp, true);
    renderer.domElement.addEventListener('pointercancel', pointerCancel, true);
    renderer.domElement.addEventListener('lostpointercapture', pointerCancel, true);
    const contextLost = event => {
      event.preventDefault();
      // A 3D drag is only committed on release. Restore its preview on interruption.
      if (drag) {
        const interrupted = drag;
        drag = null;
        const model = models.get(interrupted.item.id);
        const transform = furnitureTransform(room, interrupted.item);
        model.position.set(transform.x, transform.y, transform.z);
        model.rotation.y = transform.rotationY;
        scene.children.filter(object => object.type === 'BoxHelper').forEach(helper => helper.update());
        if (renderer.domElement.hasPointerCapture(interrupted.pointerId)) renderer.domElement.releasePointerCapture(interrupted.pointerId);
      }
      pointerStart = null;
      controls.enabled = false;
      renderer.domElement.style.cursor = '';
      setError('The 3D view was interrupted. Waiting for graphics to recover; you can switch to 2D to keep editing.');
    };
    const contextRestored = () => {
      controls.enabled = true;
      setError('');
      render();
    };
    renderer.domElement.addEventListener('webglcontextlost', contextLost);
    renderer.domElement.addEventListener('webglcontextrestored', contextRestored);
    // Catalog pieces dropped on the 3D view land where the pointer meets the floor.
    const dragOver = event => {
      if (!callbacks.current.onDropFurniture || !carriesFurniture(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    };
    const dropPiece = event => {
      const type = draggedFurniture(event);
      if (!callbacks.current.onDropFurniture || !type) return;
      event.preventDefault();
      cast(event);
      const point = raycaster.ray.intersectPlane(floor, new THREE.Vector3());
      callbacks.current.onDropFurniture(type, point ? { x: (point.x / room.width + 0.5) * 100, y: (point.z / room.depth + 0.5) * 100 } : { x: 50, y: 50 });
    };
    container.addEventListener('dragover', dragOver);
    container.addEventListener('drop', dropPiece);
    const resize = new ResizeObserver(() => {
      const { width, height } = container.getBoundingClientRect();
      camera.aspect = width / Math.max(height, 1);
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      render();
    });
    camera.aspect = container.clientWidth / Math.max(container.clientHeight, 1);
    camera.updateProjectionMatrix();
    const dimensionsKey = `${room.width}/${room.depth}/${room.height}`;
    if (cameraState.current?.dimensionsKey === dimensionsKey) {
      camera.position.copy(cameraState.current.position);
      controls.target.copy(cameraState.current.target);
      controls.update();
      applyCutaway(true);
    } else reset();
    resize.observe(container);
    const changed = () => { applyCutaway(); render(); };
    controls.addEventListener('change', changed);
    return () => {
      cameraState.current = { dimensionsKey, position: camera.position.clone(), target: controls.target.clone() };
      renderer.domElement.removeEventListener('pointerdown', pointerDown, true);
      renderer.domElement.removeEventListener('pointermove', pointerMove, true);
      renderer.domElement.removeEventListener('pointercancel', pointerCancel, true);
      renderer.domElement.removeEventListener('lostpointercapture', pointerCancel, true);
      renderer.domElement.removeEventListener('pointerup', pointerUp, true);
      renderer.domElement.removeEventListener('webglcontextlost', contextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', contextRestored);
      container.removeEventListener('dragover', dragOver);
      container.removeEventListener('drop', dropPiece);
      resize.disconnect();
      controls.dispose();
      disposed = true;
      cancelAnimationFrame(fading);
      controls.removeEventListener('change', changed);
      floorTop?.map?.dispose();
      const materials = new Set();
      scene.traverse(object => { object.geometry?.dispose(); [object.material].flat().forEach(material => material && materials.add(material)); });
      materials.forEach(material => material.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      actions.current = {};
    };
  }, [room.width, room.depth, room.height, room.wallColor, room.floorColor, room.furniture, room.referenceImage, planKey, selectedId, selectable, tool, editable]);

  return <div className="room-3d"><div ref={host} className="room-3d-canvas"/>{error ? <p role="alert" className="room-3d-help">{error}</p> : <><div className="camera-actions"><button className="secondary" onClick={() => actions.current.zoom?.(0.8)} aria-label="Zoom in">+</button><button className="secondary" onClick={() => actions.current.zoom?.(1.25)} aria-label="Zoom out">−</button><button className="secondary" onClick={() => actions.current.reset?.()}>Reset view</button></div><p className="room-3d-help">{onTransform && tool !== 'camera' ? (tool === 'rotate' ? 'Drag furniture left/right to rotate · Shift snaps to 15°' : 'Drag furniture to move it across the floor') : 'Drag to orbit · Scroll to zoom · Right-drag to pan'}<br/>Drag empty space to orbit · Camera mode always controls the view</p></>}</div>;
}
