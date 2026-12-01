import { canPlaceFurniture, placeFurniture } from '../room/placement.js';
import { useState } from 'react';
import ObjectDimensions from './ObjectDimensions';
import { furnitureCatalog, furnitureLabels, furnitureRooms, getFurniture, furnitureAsset } from '../room/furniture.js';
import { normalizeRotation } from '../room/schema.js';
import { formatSize, formatLength } from '../room/units.js';
import { useUnits } from './Units';
import FurnitureTopView from './FurnitureTopView';
import { FURNITURE_DRAG_TYPE } from './furnitureDrag';

export default function FurniturePanel({ room, update, selectedId, select, onDelete, onDragChange }) {
  const { unit } = useUnits();
  const [type, setType] = useState('sofa');
  const [message, setMessage] = useState('');
  const [query, setQuery] = useState('');
  const [lastAdded, setLastAdded] = useState(null);
  const asset = getFurniture(type);
  const selected = room.furniture.find(item => item.id === selectedId);
  const catalog = furnitureCatalog.filter(item => item.name.toLowerCase().includes(query.trim().toLowerCase()));
  const labels = furnitureLabels(room.furniture);
  function add(dimensions, hasSpace) {
    const item = placeFurniture(room, type, dimensions);
    update({ furniture: [...room.furniture, item] });
    select(item.id);
    setLastAdded(item.id);
    setMessage(hasSpace ? `${asset.name} added in an open spot. It’s selected and ready to adjust.` : `${asset.name} added. It overlaps another piece; move it to adjust the layout.`);
  }
  function undoAdd() {
    update({ furniture: room.furniture.filter(item => item.id !== lastAdded) });
    if (selectedId === lastAdded) select(null);
    setLastAdded(null);
    setMessage('Added object removed.');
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
    <h3>Add an object</h3><p className="panel-instruction">Choose a piece, set its size, then add it. Each object can have its own dimensions. Or drag a catalog piece into the room at its default size.</p>
    <label className="catalog-search">1. Find an object<input id="furniture-search" type="search" placeholder="Search furniture…" value={query} onChange={event => setQuery(event.target.value)}/></label>
    <div className="catalog-groups" id="furniture-catalog" aria-label="Furniture catalog">{furnitureRooms.map(name => [name, catalog.filter(item => item.room === name)]).filter(([, items]) => items.length).map(([name, items]) => <section key={name} className="catalog-group" aria-label={name}>
      <h4>{name}</h4>
      <div className="catalog">{items.map(item => <button className="secondary" key={item.type} aria-pressed={type === item.type} draggable={canPlaceFurniture(room, item.type)} onDragStart={event => startDrag(event, item.type)} onDragEnd={() => onDragChange?.(null)} onClick={() => { setType(item.type); setMessage(''); }}><span className="catalog-icon" aria-hidden="true"><FurnitureTopView type={item.type} fit/></span><strong>{item.name}</strong><small>{formatSize(item.width, item.depth, unit)}</small></button>)}</div>
    </section>)}</div>
    {!catalog.length && <div className="catalog-empty"><p>No objects match “{query}”.</p><button className="text-button" onClick={() => setQuery('')}>Clear search</button></div>}
    <div className="object-to-add"><div className="object-summary"><span aria-hidden="true">{asset.symbol}</span><div><strong>{asset.name}</strong><small>Customize before adding</small></div></div><ObjectDimensions key={type} value={asset} type={type} room={room} adding onApply={add}/></div>
    <div className="placement-feedback"><p className="placement-status" role="status">{message}</p>{lastAdded && room.furniture.some(item => item.id === lastAdded) && <><button className="text-button" onClick={() => document.querySelector('.canvas-panel')?.scrollIntoView({ block: 'start', behavior: 'smooth' })}>View in room ↑</button><button className="text-button" onClick={undoAdd}>Undo add</button></>}</div>
    <h3>In your room · {room.furniture.length}</h3>
    {room.furniture.length === 0 ? <p>Choose a piece above to get started.</p> : <div className="placed-items">{room.furniture.map(item => <button className="secondary" key={item.id} aria-pressed={selectedId === item.id} onClick={() => select(item.id)}><span>{labels.get(item.id)}<small>{formatSize(furnitureAsset(item).width, furnitureAsset(item).depth, unit)} · {formatLength(furnitureAsset(item).height, unit)} high</small></span><span>{selectedId === item.id ? 'Selected' : 'Select'}</span></button>)}</div>}
    {selected && <fieldset className="selected-controls" id="selected-object-controls"><legend>{labels.get(selected.id)} · Selected</legend>
      <ObjectDimensions key={`${selected.id}/${selected.width}/${selected.depth}/${selected.height}`} value={furnitureAsset(selected)} type={selected.type} room={room} onApply={dimensions => { change(dimensions); setMessage('Object dimensions updated. Check the layout for fit warnings.'); }}/>
      <h3>Position & rotation</h3>
      <label>Horizontal · {Math.round(selected.x)}%<input type="range" min="0" max="100" step="0.1" value={selected.x} onChange={event => change({ x: Number(event.target.value) })}/></label>
      <label>Vertical · {Math.round(selected.y)}%<input type="range" min="0" max="100" step="0.1" value={selected.y} onChange={event => change({ y: Number(event.target.value) })}/></label>
      <label>Rotation · {Math.round(selected.rotation)}°<input type="range" min="0" max="359" step="1" value={selected.rotation} onChange={event => change({ rotation: Number(event.target.value) })}/></label>
      <div className="selected-button-grid"><button className="secondary" onClick={() => change({ rotation: normalizeRotation(selected.rotation - 45) })}>↶ Left 45°</button><button className="secondary" onClick={() => change({ rotation: normalizeRotation(selected.rotation + 45) })}>↷ Right 45°</button><button className="danger-button" onClick={onDelete}>Delete object</button></div>
      <p className="notice">Fit warnings update after each change. You can still move, rotate, and save pieces with warnings.</p>
    </fieldset>}
  </>;
}
