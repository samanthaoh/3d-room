import { canPlaceFurniture, findOpenSpot, placeFurniture } from '../room/placement.js';
import { useState } from 'react';
import { furnitureCatalog, furnitureLabels, getFurniture } from '../room/furniture.js';
import { normalizeRotation } from '../room/schema.js';
import { formatSize } from '../room/units.js';
import { useUnits } from './Units';
import FurnitureTopView from './FurnitureTopView';
import { FURNITURE_DRAG_TYPE } from './furnitureDrag';

export default function FurniturePanel({ room, update, selectedId, select, onDelete, onDragChange }) {
  const { unit } = useUnits();
  const [type, setType] = useState('sofa');
  const [message, setMessage] = useState('');
  const asset = getFurniture(type);
  const selected = room.furniture.find(item => item.id === selectedId);
  const fits = canPlaceFurniture(room, type);
  const labels = furnitureLabels(room.furniture);
  function add() {
    if (!fits) return;
    const hasSpace = Boolean(findOpenSpot(room, type));
    const item = placeFurniture(room, type);
    update({ furniture: [...room.furniture, item] });
    select(item.id);
    setMessage(hasSpace ? `${asset.name} added in an open spot. Drag it in 2D or 3D, or use the controls below.` : `${asset.name} added in the center. There's no open spot left, so it overlaps another piece.`);
  }
  function startDrag(event, pieceType) {
    event.dataTransfer.setData(FURNITURE_DRAG_TYPE, pieceType);
    event.dataTransfer.setData('text/plain', getFurniture(pieceType).name);
    event.dataTransfer.effectAllowed = 'copy';
    const icon = event.currentTarget.querySelector('.catalog-icon');
    if (icon) event.dataTransfer.setDragImage(icon, icon.offsetWidth / 2, icon.offsetHeight / 2);
    setType(pieceType);
    setMessage('');
    onDragChange?.(pieceType);
  }
  function change(patch) {
    update({ furniture: room.furniture.map(item => item.id === selectedId ? { ...item, ...patch } : item) });
  }
  return <>
    <h3>Add an object</h3><p className="panel-instruction">Drag a piece onto the room, or choose one and add it.</p>
    <div className="catalog" id="furniture-catalog" aria-label="Furniture catalog">{furnitureCatalog.map(item => <button className="secondary" key={item.type} aria-pressed={type === item.type} draggable={canPlaceFurniture(room, item.type)} onDragStart={event => startDrag(event, item.type)} onDragEnd={() => onDragChange?.(null)} onClick={() => { setType(item.type); setMessage(''); }}><span className="catalog-icon" aria-hidden="true"><FurnitureTopView type={item.type} fit/></span><strong>{item.name}</strong><small>{formatSize(item.width, item.depth, unit)}</small></button>)}</div>
    <button disabled={!fits} onClick={add}>+ Add {asset.name.toLowerCase()} to room</button>
    {!fits && <p className="notice">This piece is too large for the room. Choose a smaller piece or adjust the room dimensions.</p>}
    <p className="placement-status" role="status">{message || 'New pieces go in the open spot nearest the center.'}</p>
    <h3>In your room · {room.furniture.length}</h3>
    {room.furniture.length === 0 ? <p>Choose a piece above to get started.</p> : <div className="placed-items">{room.furniture.map(item => <button className="secondary" key={item.id} aria-pressed={selectedId === item.id} onClick={() => select(item.id)}>{labels.get(item.id)}<span>{selectedId === item.id ? 'Selected' : 'Select'}</span></button>)}</div>}
    {selected && <fieldset className="selected-controls"><legend>{labels.get(selected.id)} · Selected</legend>
      <label>Horizontal · {Math.round(selected.x)}%<input type="range" min="0" max="100" step="0.1" value={selected.x} onChange={event => change({ x: Number(event.target.value) })}/></label>
      <label>Vertical · {Math.round(selected.y)}%<input type="range" min="0" max="100" step="0.1" value={selected.y} onChange={event => change({ y: Number(event.target.value) })}/></label>
      <label>Rotation · {Math.round(selected.rotation)}°<input type="range" min="0" max="359" step="1" value={selected.rotation} onChange={event => change({ rotation: Number(event.target.value) })}/></label>
      <div className="selected-button-grid"><button className="secondary" onClick={() => change({ rotation: normalizeRotation(selected.rotation - 45) })}>↶ Left 45°</button><button className="secondary" onClick={() => change({ rotation: normalizeRotation(selected.rotation + 45) })}>↷ Right 45°</button><button className="danger-button" onClick={onDelete}>Delete object</button></div>
      <p className="notice">Fit warnings update after each change. You can still move, rotate, and save pieces with warnings.</p>
    </fieldset>}
  </>;
}
