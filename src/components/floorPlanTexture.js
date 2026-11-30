import * as THREE from 'three';
import { containRect, planLayout, planOpacity } from '../room/plan.js';

// Draws the room's floor color with the floor plan blended on top, for the 3D floor.
const images = new Map();
function loadImage(src) {
  if (!images.has(src)) {
    images.set(src, new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => { images.delete(src); reject(new Error('The floor plan image could not be loaded.')); };
      image.src = src;
    }));
  }
  return images.get(src);
}

/** A texture for the top of the floor, or null when the plan is hidden or can't be drawn. */
export async function floorPlanTexture(room) {
  const layout = planLayout(room);
  if (!layout || planOpacity(room) <= 0) return null;
  const image = await loadImage(room.referenceImage);
  const pixelsPerMetre = Math.min(160, 2048 / Math.max(room.width, room.depth));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(room.width * pixelsPerMetre);
  canvas.height = Math.round(room.depth * pixelsPerMetre);
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.fillStyle = room.floorColor;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.globalAlpha = planOpacity(room);
  // Multiply keeps the wood color and lets the plan's dark lines show through.
  context.globalCompositeOperation = 'multiply';
  let { left, top, width, height } = { left: layout.left / 100 * canvas.width, top: layout.top / 100 * canvas.height, width: layout.width / 100 * canvas.width, height: layout.height / 100 * canvas.height };
  if (layout.fit === 'contain') ({ left, top, width, height } = containRect(canvas.width, canvas.height, image.naturalHeight / image.naturalWidth));
  context.drawImage(image, left, top, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
