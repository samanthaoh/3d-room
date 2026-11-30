import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createFurnitureModel } from '../assets/furniture.js';
import { getFurniture } from '../room/furniture.js';
import { furnitureTransform } from '../room/schema.js';
import { createSampleRoom } from '../room/sample.js';
import { formatLength } from '../room/units.js';
import RoomPreview from './RoomPreview';
import { useUnits } from './Units';

// The home page's opening moment: the sample room's outline draws itself on the floor,
// the walls rise out of it, then each piece of furniture rises from the floor. Afterwards
// the room slowly turns, and visitors can drag to look around it.
const PLAN_END = 1.4;
const WALLS_START = 1.1;
const WALLS_END = 2.7;
const FURNITURE_START = 2.4;
const FURNITURE_END = 4.2;
const SETTLED = FURNITURE_END + 0.8;

const BACKGROUND = '#e9ecdf';
const PLAN_LINE = '#597854';
const WALL_THICKNESS = 0.1;
// Walls between the camera and the room drop to a low ledge so the room stays visible.
const CUTAWAY = 0.14;

const easeOut = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const span = (t, start, end) => easeOut((t - start) / (end - start));

export default function HeroRoom3D() {
  const host = useRef(null);
  const chips = useRef([]);
  const controller = useRef(null);
  const { unit } = useUnits();
  const unitRef = useRef(unit);
  unitRef.current = unit;
  const [room] = useState(createSampleRoom);
  const [reduced] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  const [phase, setPhase] = useState(reduced ? 'still' : 'building');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (failed) return;
    const container = host.current;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(BACKGROUND);
    scene.fog = new THREE.Fog(BACKGROUND, 20, 36);
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 120);
    camera.position.set(9.6, 9.4, 10.8);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.5, 0);
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.enableDamping = true;
    controls.rotateSpeed = 0.6;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = 1.15;
    controls.autoRotateSpeed = 0.45;
    // Let vertical swipes keep scrolling the page on touch screens.
    renderer.domElement.style.touchAction = 'pan-y';
    controls.update();

    scene.add(new THREE.HemisphereLight('#ffffff', '#c9d1bf', 2));
    // Light from the front so the inside faces of the far walls keep their color.
    const sun = new THREE.DirectionalLight('#ffffff', 2);
    sun.position.set(6, 12, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7 });
    sun.shadow.bias = -0.0004;
    scene.add(sun);

    const grid = new THREE.GridHelper(48, 96, '#cfd7c5', '#dce2d3');
    grid.position.y = -0.121;
    grid.material.transparent = true;
    grid.material.opacity = 0.7;
    scene.add(grid);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(room.width, 0.12, room.depth), new THREE.MeshStandardMaterial({ color: room.floorColor, roughness: 1 }));
    floor.position.y = -0.06;
    floor.receiveShadow = true;
    scene.add(floor);

    // Each wall: its outward direction, the distance from the center to its inner face, and its length.
    const halfW = room.width / 2;
    const halfD = room.depth / 2;
    const wallSpecs = [
      { normal: [0, -1], offset: halfD, length: room.width, start: [-halfW, -halfD], angle: 0 },
      { normal: [1, 0], offset: halfW, length: room.depth, start: [halfW, -halfD], angle: -Math.PI / 2 },
      { normal: [0, 1], offset: halfD, length: room.width, start: [halfW, halfD], angle: Math.PI },
      { normal: [-1, 0], offset: halfW, length: room.depth, start: [-halfW, halfD], angle: Math.PI / 2 },
    ];
    const wallMaterial = new THREE.MeshStandardMaterial({ color: room.wallColor, roughness: 0.9 });
    const lineMaterial = new THREE.MeshBasicMaterial({ color: PLAN_LINE });
    const walls = wallSpecs.map(spec => {
      const [nx, nz] = spec.normal;
      const along = nx === 0 ? room.width + WALL_THICKNESS * 2 : room.depth;
      const geometry = new THREE.BoxGeometry(nx === 0 ? along : WALL_THICKNESS, room.height, nx === 0 ? WALL_THICKNESS : along);
      geometry.translate(0, room.height / 2, 0);
      const mesh = new THREE.Mesh(geometry, wallMaterial);
      mesh.position.set(nx * (spec.offset + WALL_THICKNESS / 2), 0, nz * (spec.offset + WALL_THICKNESS / 2));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
      // The outline, drawn from the wall's start along its length.
      const line = new THREE.Group();
      line.position.set(spec.start[0], 0.004, spec.start[1]);
      line.rotation.y = spec.angle;
      const stroke = new THREE.Mesh(new THREE.PlaneGeometry(spec.length, 0.05), lineMaterial);
      stroke.rotation.x = -Math.PI / 2;
      stroke.position.x = spec.length / 2;
      line.add(stroke);
      scene.add(line);
      return { ...spec, mesh, line, cut: 1 };
    });

    // Furniture rises out of the floor: anything below it is clipped away.
    const ground = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)];
    const pieces = room.furniture.flatMap(item => {
      const model = createFurnitureModel(item.type);
      if (!model) return [];
      const transform = furnitureTransform(room, item);
      model.position.set(transform.x, 0, transform.z);
      model.rotation.y = transform.rotationY;
      model.traverse(object => {
        if (!object.isMesh) return;
        object.castShadow = true;
        object.receiveShadow = true;
        object.material.clippingPlanes = ground;
      });
      scene.add(model);
      return [{ model, height: getFurniture(item.type).height }];
    });

    const state = { elapsed: 0, paused: false, visible: true, phase: reduced ? 'still' : 'building' };
    controller.current = {
      toggle() {
        state.paused = !state.paused;
        update();
      },
      replay() {
        state.elapsed = 0;
        state.paused = false;
        update();
      },
    };

    const projected = new THREE.Vector3();
    function placeChips(showing) {
      const near = walls.filter(wall => wall.cut < 0.5);
      chips.current.forEach((chip, index) => {
        const wall = near[index];
        if (!chip) return;
        if (!wall || !showing) { chip.style.opacity = '0'; return; }
        const [nx, nz] = wall.normal;
        projected.set(nx * (wall.offset + 0.55), 0.05, nz * (wall.offset + 0.55)).project(camera);
        const x = (projected.x + 1) / 2 * container.clientWidth;
        const y = (1 - projected.y) / 2 * container.clientHeight;
        chip.textContent = formatLength(wall.length, unitRef.current);
        chip.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
        chip.style.opacity = '1';
      });
    }

    function update(dt = 0) {
      if (!state.paused) state.elapsed += dt;
      const t = reduced ? 99 : state.elapsed;
      walls.forEach((wall, index) => {
        wall.line.scale.x = Math.max(0.0001, span(t, (index / walls.length) * 0.6, PLAN_END));
        wall.line.visible = t < WALLS_END;
        const [nx, nz] = wall.normal;
        const facingCamera = camera.position.x * nx + camera.position.z * nz > wall.offset;
        const target = facingCamera ? CUTAWAY : 1;
        wall.cut += (target - wall.cut) * (reduced || dt === 0 ? 1 : Math.min(1, dt * 7));
        wall.mesh.scale.y = Math.max(0.0001, span(t, WALLS_START + index * 0.12, WALLS_END) * wall.cut);
      });
      pieces.forEach(({ model, height }, index) => {
        const share = index / pieces.length;
        const rise = span(t, FURNITURE_START + share * 1.2, FURNITURE_END + share * 0.6);
        model.position.y = (rise - 1) * height;
        model.visible = rise > 0.001;
      });
      controls.autoRotate = !reduced && !state.paused && t >= SETTLED;
      controls.update(dt || undefined);
      renderer.render(scene, camera);
      placeChips(t > PLAN_END);
      const phase = reduced ? 'still' : state.paused ? 'paused' : t < SETTLED ? 'building' : 'turning';
      if (phase !== state.phase) { state.phase = phase; setPhase(phase); }
    }

    let frame = 0;
    let last = performance.now();
    function loop(now) {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      update(dt);
      frame = state.visible && !document.hidden ? requestAnimationFrame(loop) : 0;
    }
    function start() {
      if (frame || !state.visible || document.hidden) return;
      last = performance.now();
      frame = requestAnimationFrame(loop);
    }
    // Only animate while the hero is on screen and the tab is showing.
    const onScreen = new IntersectionObserver(([entry]) => { state.visible = entry.isIntersecting; start(); });
    onScreen.observe(container);
    const visibility = () => start();
    document.addEventListener('visibilitychange', visibility);

    function fit() {
      const width = container.clientWidth;
      const height = Math.max(container.clientHeight, 1);
      camera.aspect = width / height;
      // Narrow frames (phones) zoom out so the whole room stays in view.
      camera.zoom = Math.min(1, camera.aspect / 1.3);
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      update();
    }
    const resize = new ResizeObserver(fit);
    resize.observe(container);
    fit();
    start();

    const contextLost = event => { event.preventDefault(); setFailed(true); };
    renderer.domElement.addEventListener('webglcontextlost', contextLost);

    return () => {
      cancelAnimationFrame(frame);
      onScreen.disconnect();
      resize.disconnect();
      document.removeEventListener('visibilitychange', visibility);
      renderer.domElement.removeEventListener('webglcontextlost', contextLost);
      controls.dispose();
      const materials = new Set();
      scene.traverse(object => { object.geometry?.dispose(); if (object.material) materials.add(object.material); });
      materials.forEach(material => material.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      controller.current = null;
    };
  }, [room, reduced, failed]);

  const description = `The ${room.name} sample room in 3D: a ${formatLength(room.width, unit)} by ${formatLength(room.depth, unit)} room with a couch, reading chair, plant, bookshelf, sideboard and a dining table with two chairs.`;
  return <section className="hero-art hero-3d" aria-label="Sample room in 3D" data-phase={failed ? 'still' : phase}>
    {failed
      ? <RoomPreview room={room}/>
      : <>
        <div ref={host} className="hero-3d-canvas" role="img" aria-label={description}/>
        <div className="hero-3d-chips" aria-hidden="true">{[0, 1].map(index => <span key={index} ref={element => { chips.current[index] = element; }} className="hero-3d-chip"/>)}</div>
        {!reduced && <div className="hero-3d-controls">
          <button type="button" onClick={() => controller.current?.toggle()}>{phase === 'paused' ? 'Play animation' : 'Pause animation'}</button>
          <button type="button" onClick={() => controller.current?.replay()}>Replay animation</button>
        </div>}
      </>}
  </section>;
}
