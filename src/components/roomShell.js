import * as THREE from 'three';
import { floorPolygon, signedArea } from '../room/outline.js';
import { DOOR_HEIGHT, SILL_HEIGHT, openingsInRoom, wallsInRoom } from '../room/plan.js';
import { floorPlanTexture } from './floorPlanTexture';

/**
 * Adds a room's floor (with its floor plan picture), walls, doorways and windows to a scene,
 * centred on the origin. Used by the editor's 3D view and the saved-space pictures.
 * onTexture is called once the plan picture is drawn on the floor.
 * Returns { planWalls, polygon, cutaway, ready, dispose }: cutaway lists the plan walls that can
 * drop to a ledge ({ x, z, cut, target, apply(cut) }); ready settles once the floor is drawn.
 */
export function buildRoomShell(scene, room, { onTexture } = {}) {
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
  // Settles once the floor plan picture is on the floor (or there is none).
  let ready = Promise.resolve();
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
    ready = floorPlanTexture(room).then(texture => {
      if (!texture) return;
      if (disposed) { texture.dispose(); return; }
      floorTop.map = texture;
      floorTop.color.set('#ffffff');
      floorTop.needsUpdate = true;
      onTexture?.();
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
  return { planWalls, polygon, cutaway, ready, dispose: () => { disposed = true; floorTop?.map?.dispose(); } };
}
