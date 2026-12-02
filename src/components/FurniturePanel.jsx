import { canPlaceFurniture, placeFurniture } from '../room/placement.js';
import { useState } from 'react';
import ObjectDimensions from './ObjectDimensions';
import { furnitureCatalog, furnitureLabels, furnitureRooms, getFurniture, furnitureAsset } from '../room/furniture.js';
import { normalizeRotation } from '../room/schema.js';
import { formatSize, formatLength } from '../room/units.js';
import { useUnits } from './Units';
import FurnitureTopView from './FurnitureTopView';
import { FURNITURE_DRAG_TYPE } from './furnitureDrag';

// The furniture catalog: click a piece to add it in an open spot at its standard size, or drag
// it into the room. A placed piece's size and position are changed beneath the room.
export default function FurniturePanel({ room, update, selectedId, select, onDragChange, createItem, visibleItems = room.furniture }) {
  const { unit } = useUnits();
  const [message, setMessage] = useState('');
  const [query, setQuery] = useState('');
  const [roomFilter, setRoomFilter] = useState('all');
  const [lastAdded, setLastAdded] = useState(null);
  const searching = query.trim().toLowerCase();
  const catalog = furnitureCatalog.filter(item => (roomFilter === 'all' || item.room === roomFilter) && item.name.toLowerCase().includes(searching));
  const labels = furnitureLabels(room.furniture);
  function add(type) {
    const asset = getFurniture(type);
    if (!canPlaceFurniture(room, type)) { setMessage(`The ${asset.name.toLowerCase()} is too big for this room.`); return; }
    const item = createItem ? createItem(type) : placeFurniture(room, type);
    if (!item) { setMessage(`No open spot for the ${asset.name.toLowerCase()} in this room.`); return; }
    update({ furniture: [...room.furniture, item] });
    select(item.id);
    setLastAdded(item.id);
    setMessage(`${asset.name} added.`);
  }
  function undoAdd() {
    update({ furniture: room.furniture.filter(item => item.id !== lastAdded) });
    if (selectedId === lastAdded) select(null);
    setLastAdded(null);
    setMessage('');
  }
  function startDrag(event, pieceType) {
    event.dataTransfer.setData(FURNITURE_DRAG_TYPE, pieceType);
    event.dataTransfer.setData('text/plain', getFurniture(pieceType).name);
    event.dataTransfer.effectAllowed = 'copy';
    const icon = event.currentTarget.querySelector('.catalog-icon');
    if (icon) event.dataTransfer.setDragImage(icon, icon.offsetWidth / 2, icon.offsetHeight / 2);
    setMessage('');
    onDragChange?.(pieceType);
  }
  return <>
    <h3>Add furniture</h3>
    <p className="panel-instruction">Click a piece to add it, or drag it into the room.</p>
    <div className="catalog-filters">
      <input id="furniture-search" className="catalog-search" type="search" aria-label="Search furniture" placeholder="Search furniture…" value={query} onChange={event => setQuery(event.target.value)}/>
      <label className="catalog-room-filter"><span className="sr-only">Filter by room type</span><select aria-label="Filter by room type" value={roomFilter} onChange={event => setRoomFilter(event.target.value)}><option value="all">All rooms</option>{furnitureRooms.map(name => <option key={name} value={name}>{name}</option>)}</select></label>
    </div>
    <div className="catalog-groups" id="furniture-catalog" aria-label="Furniture catalog">{furnitureRooms.map(name => [name, catalog.filter(item => item.room === name)]).filter(([, items]) => items.length).map(([name, items]) => <section key={name} className="catalog-group" aria-label={name}>
      <h4>{name}</h4>
      <div className="catalog">{items.map(item => <button className="secondary" key={item.type} aria-label={`Add ${item.name.toLowerCase()} to room`} title="Click to add, or drag into the room" draggable={canPlaceFurniture(room, item.type)} onDragStart={event => startDrag(event, item.type)} onDragEnd={() => onDragChange?.(null)} onClick={() => add(item.type)}><span className="catalog-icon" aria-hidden="true"><FurnitureTopView type={item.type} fit/></span><strong>{item.name}</strong><small>{formatSize(item.width, item.depth, unit)}</small></button>)}</div>
    </section>)}</div>
    {!catalog.length && <div className="catalog-empty">{searching ? <><p>No furniture matches “{query}”.</p><button className="text-button" onClick={() => setQuery('')}>Clear search</button></> : <><p>No furniture in {roomFilter}.</p><button className="text-button" onClick={() => setRoomFilter('all')}>Show all rooms</button></>}</div>}
    {message && <p className="placement-status" role="status">{message}{lastAdded && room.furniture.some(item => item.id === lastAdded) && <button className="text-button inline" onClick={undoAdd}>Undo</button>}</p>}
    <h3>In your room · {visibleItems.length}</h3>
    {visibleItems.length === 0 ? <p>Nothing yet.</p> : <div className="placed-items">{visibleItems.map(item => <button className="secondary" key={item.id} aria-pressed={selectedId === item.id} onClick={() => select(item.id)}><span>{labels.get(item.id)}<small>{formatSize(furnitureAsset(item).width, furnitureAsset(item).depth, unit)} · {formatLength(furnitureAsset(item).height, unit)} high</small></span><span>{selectedId === item.id ? 'Selected' : 'Select'}</span></button>)}</div>}
  </>;
}

// The selected piece's size and exact position, shown beneath the room.
export function SelectedPiece({ room, item, change }) {
  const label = furnitureLabels(room.furniture).get(item.id);
  return <section className="panel selected-piece" id="selected-object-controls" aria-label={`${label} settings`}>
    <h3>{label}</h3>
    <ObjectDimensions key={`${item.id}/${item.width}/${item.depth}/${item.height}`} value={furnitureAsset(item)} type={item.type} room={room} onApply={change}/>
    <div className="position-fields">
      <h3>Position</h3>
      <label>Horizontal · {Math.round(item.x)}%<input type="range" min="0" max="100" step="0.1" value={item.x} onChange={event => change({ x: Number(event.target.value) })}/></label>
      <label>Vertical · {Math.round(item.y)}%<input type="range" min="0" max="100" step="0.1" value={item.y} onChange={event => change({ y: Number(event.target.value) })}/></label>
      <label>Rotation · {Math.round(item.rotation)}°<input type="range" min="0" max="359" step="1" value={item.rotation} onChange={event => change({ rotation: normalizeRotation(Number(event.target.value)) })}/></label>
    </div>
  </section>;
}
