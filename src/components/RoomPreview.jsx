import { roomOutline } from '../room/outline.js';
import { useId, useRef } from 'react';
import { moveFurniture } from '../room/manipulation.js';
import { furnitureAsset } from '../room/furniture.js';
import { formatLength } from '../room/units.js';
import FurnitureTopView from './FurnitureTopView';
import RotateHandle from './RotateHandle';
import { openingsInRoom, planLayout, planOpacity, showsPlan, wallFootprint, wallsInRoom } from '../room/plan.js';
import { carriesFurniture, draggedFurniture } from './furnitureDrag';
import { useUnits } from './Units';
export default function RoomPreview({ room, focusedRoom, focusedRoomName, onFocusRoom, flat = false, selectedId, onSelect, tool = 'move', onTransform, onDropFurniture, onEditSize, onDelete }) {
  const { unit } = useUnits();
  const drag = useRef(null);
  const clipId = useId();
  const focus = flat ? focusedRoom : null;
  const focusWidth = focus ? focus.right - focus.left : room.width;
  const focusDepth = focus ? focus.bottom - focus.top : room.depth;
  const inFocus = item => {
    const asset = furnitureAsset(item);
    return !focus || (asset && focus.contains({ x: item.x / 100 * room.width + asset.width / 2, y: item.y / 100 * room.depth + asset.depth / 2 }));
  };
  const visibleFurniture = room.furniture.filter(inFocus);
  const outline = roomOutline(room);
  const points = outline.map(([x, y]) => `${x * 100},${y * 100}`).join(' ');
  const scene = useRef(null);
  // Catalog pieces dropped anywhere on the stage land at that point on the floor plan.
  const dropProps = flat && onDropFurniture ? {
    onDragOver: event => { if (!carriesFurniture(event)) return; event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; },
    onDrop: event => {
      const type = draggedFurniture(event);
      if (!type || !scene.current) return;
      event.preventDefault();
      const rect = scene.current.getBoundingClientRect();
      const point = { x: (event.clientX - rect.left) / rect.width * room.width, y: (event.clientY - rect.top) / rect.height * room.depth };
      if (focus && !focus.contains(point)) return;
      onDropFurniture(type, { x: point.x / room.width * 100, y: point.y / room.depth * 100 });
    },
  } : {};
  function begin(event, item) {
    if (!flat || !onTransform || tool === 'camera' || event.button !== 0 || drag.current) return;
    event.preventDefault();
    const rect = scene.current.getBoundingClientRect();
    drag.current = { item, x: event.clientX, y: event.clientY, rect, pointerId: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
    onSelect?.(item.id);
  }
  function move(event) {
    const start = drag.current;
    if (!start || event.pointerId !== start.pointerId) return;
    const patch = moveFurniture(start.item, (event.clientX - start.x) / start.rect.width * 100, (event.clientY - start.y) / start.rect.height * 100);
    if (inFocus({ ...start.item, ...patch })) onTransform(start.item.id, patch);
  }
  function end(event, cancel = false) {
    if (!drag.current || event.pointerId !== drag.current.pointerId) return;
    if (cancel && drag.current) onTransform(drag.current.item.id, { x: drag.current.item.x, y: drag.current.item.y, rotation: drag.current.item.rotation });
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }
  const plan = showsPlan(room) ? planLayout(room) : null;
  const walls = wallsInRoom(room);
  const windows = walls.length ? openingsInRoom(room).filter(opening => opening.kind === 'window') : [];
  // Rooms built from a floor plan take their shape from its walls; typed rooms can be L or U shaped.
  const shaped = Boolean(room.outline) && !walls.length;
  // The rotate handle floats just above the selected piece, clear of it at any angle.
  const handleFor = (() => {
    const item = flat && onTransform && tool !== 'camera' ? visibleFurniture.find(piece => piece.id === selectedId) : null;
    const asset = item && furnitureAsset(item);
    if (!asset) return null;
    const x = item.x + asset.width / room.width * 50;
    const middle = item.y + asset.depth / room.depth * 50;
    const reach = Math.hypot(asset.width, asset.depth) / 2 / room.depth * 100;
    const center = () => {
      const rect = scene.current.getBoundingClientRect();
      return { x: rect.left + x / 100 * rect.width, y: rect.top + middle / 100 * rect.height };
    };
    // Near the top wall it sits below the piece instead.
    const below = middle - reach < (focus ? focus.top / room.depth * 100 + 6 : 6);
    return { item, x, y: below ? middle + reach : middle - reach, below, center };
  })();
  return <div className={`room-stage ${flat ? 'flat' : ''}`} aria-label={`${formatLength(room.width, unit)} by ${formatLength(room.depth, unit)} room preview${plan ? ', drawn over your floor plan' : ''}`} role={onSelect ? "group" : "img"} {...dropProps}>
    {focus && <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}><defs><clipPath id={clipId} clipPathUnits="objectBoundingBox"><path d={focus.clipPath}/></clipPath></defs></svg>}
    <div className={focus ? 'room-focus-crop' : 'room-preview-contents'} style={focus ? { '--focus-aspect': focusWidth / focusDepth, aspectRatio: `${focusWidth} / ${focusDepth}` } : undefined}>
    <div ref={scene} onClick={event => {
      if (!flat || focus || !onFocusRoom || event.target.closest('.furniture, .rotate-handle-anchor')) return;
      const rect = scene.current.getBoundingClientRect();
      onFocusRoom({ x: (event.clientX - rect.left) / rect.width * room.width, y: (event.clientY - rect.top) / rect.height * room.depth });
    }} className={`room-scene ${shaped ? 'has-outline' : ''}`} style={{ '--wall': room.wallColor, '--floor': room.floorColor, aspectRatio: `${room.width} / ${room.depth}`, ...(focus ? { position: 'absolute', width: `${room.width / focusWidth * 100}%`, maxWidth: 'none', left: `${-focus.left / focusWidth * 100}%`, top: `${-focus.top / focusDepth * 100}%`, background: 'transparent', boxShadow: 'none', transition: 'none' } : {}) }}>
      <div className={focus ? 'focused-room-content' : 'room-preview-contents'} style={focus ? { clipPath: `url(#${clipId})`, background: room.floorColor } : undefined}>
      {shaped ? <svg className="outline-floor" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Room outline"><polygon points={points} fill={room.floorColor} stroke={room.wallColor} strokeWidth="6" vectorEffect="non-scaling-stroke"/>{flat && outline.map(([x, y], i) => <text key={i} x={x * 92 + 4} y={y * 92 + 4} textAnchor="middle" dominantBaseline="central">{i + 1}</text>)}</svg> : <><div className="wall wall-back"/><div className="wall wall-side"/><div className="room-floor"/></>}
      {plan && <div className="floor-plan" aria-hidden="true"><img src={room.referenceImage} alt="" draggable="false" className={plan.fit === 'contain' ? 'is-fitted' : ''} style={{ left: `${plan.left}%`, top: `${plan.top}%`, width: `${plan.width}%`, height: `${plan.height}%`, opacity: planOpacity(room) }}/></div>}
      {walls.length > 0 && <svg className="plan-walls" viewBox={`0 0 ${room.width} ${room.depth}`} preserveAspectRatio="none" aria-hidden="true">{walls.map((wall, index) => <polygon key={index} points={wallFootprint(wall).map(({ x, y }) => `${x},${y}`).join(' ')}/>)}{windows.map((window, index) => <g key={`window-${index}`} className="plan-window"><polygon points={wallFootprint(window).map(({ x, y }) => `${x},${y}`).join(' ')}/><line x1={window.a[0]} y1={window.a[1]} x2={window.b[0]} y2={window.b[1]}/></g>)}</svg>}
      {!shaped && !focus && <div className="window"><i/><i/></div>}
      {/* Rugs first, so the furniture standing on them is drawn on top. */}
      {[...visibleFurniture].sort((p, q) => Number(Boolean(furnitureAsset(q)?.flat)) - Number(Boolean(furnitureAsset(p)?.flat))).map((item) => { const asset = furnitureAsset(item); return asset ? <div key={item.id} className={`furniture ${item.type} ${selectedId === item.id ? 'is-selected' : ''}`} onPointerDown={event => begin(event, item)} onPointerMove={move} onPointerUp={event => end(event)} onPointerCancel={event => end(event, true)} onLostPointerCapture={event => end(event, true)} role={onSelect ? 'button' : undefined} tabIndex={onSelect ? 0 : undefined} aria-label={`Select ${asset.name}`} aria-pressed={onSelect ? selectedId === item.id : undefined} onClick={() => onSelect?.(item.id)} onKeyDown={event => { if (onSelect && ['Enter', ' '].includes(event.key)) { event.preventDefault(); onSelect(item.id); } }} style={{ width: `${asset.width / room.width * 100}%`, height: `${asset.depth / room.depth * 100}%`, left: `${item.x}%`, top: `${item.y}%`, transform: `rotate(${item.rotation}deg)` }}><FurnitureTopView type={item.type}/><small>{asset.name}</small></div> : null; })}
      {focus && <svg className="focused-room-outline" viewBox={`0 0 ${room.width} ${room.depth}`} preserveAspectRatio="none" aria-hidden="true"><path d={focus.edges.reduce((path, point, index) => `${path}${index % 2 ? 'L' : 'M'}${point[0]},${point[1]}`, '')}/></svg>}
      </div>
      {handleFor && <div className={`rotate-handle-anchor is-2d${handleFor.below ? ' is-below' : ''}`} style={{ left: `${handleFor.x}%`, top: `${handleFor.y}%` }}>
        <RotateHandle rotation={handleFor.item.rotation} center={handleFor.center} onPreview={degrees => onTransform(handleFor.item.id, { rotation: degrees })} onCommit={degrees => onTransform(handleFor.item.id, { rotation: degrees })} onEditSize={onEditSize} onDelete={onDelete}/>
      </div>}
      {!focus && <><span className="dimension dimension-width">{formatLength(room.width, unit)}</span><span className="dimension dimension-depth">{formatLength(room.depth, unit)}</span></>}
    </div></div><span className="preview-caption">{flat ? focus ? `2D · ${focusedRoomName || focus.name} · ${formatLength(focusWidth, unit)} × ${formatLength(focusDepth, unit)}` : onFocusRoom ? '2D · Click a room to focus' : '2D · Layout preview' : 'Illustrative room preview'}</span>
  </div>;
}
