import { useState } from 'react';
import { floorArea } from '../room/outline.js';
import { furnitureLabels, getFurniture } from '../room/furniture.js';
import { formatArea, formatLength, formatSize } from '../room/units.js';
import { canPlaceFurniture, placeFurnitureAt } from '../room/placement.js';
import { DEFAULT_PLAN_OPACITY, WALLED_PLAN_OPACITY, planOpacity } from '../room/plan.js';
import { normalizeRotation } from '../room/schema.js';
import { useUnits } from '../components/Units';
import FurniturePanel from '../components/FurniturePanel';
import FurnitureFit from '../components/FurnitureFit';
import RoomPreview from '../components/RoomPreview';
import Room3D from '../components/Room3D';

// Steps 2 and 3: Furnish & style (furniture, colors and the plan in one place) and Save & share.

function PlanControls({ room, update, navigate }) {
  const [lastOpacity, setLastOpacity] = useState(() => planOpacity(room) || (room.planWalls?.items?.length ? WALLED_PLAN_OPACITY : DEFAULT_PLAN_OPACITY));
  const visible = planOpacity(room) > 0;
  const shown = visible ? planOpacity(room) : lastOpacity;
  return <>
    <h3>Your floor plan</h3>
    <label className="check-row"><input type="checkbox" checked={visible} onChange={event => update({ planOpacity: event.target.checked ? lastOpacity : 0 })}/>Show the plan picture on the floor</label>
    <label>Plan strength · {Math.round(shown * 100)}%<input type="range" min="10" max="100" step="5" value={Math.round(shown * 100)} disabled={!visible} onChange={event => { const value = Number(event.target.value) / 100; setLastOpacity(value); update({ planOpacity: value }); }}/></label>
    <p className="notice">{room.planWalls?.items?.length ? `${room.planWalls.items.length} walls from your plan are built in 3D; the picture under them is a faint guide. ` : ''}{room.plan?.estimated ? 'Its size is estimated from the doorways. Measure one room on the Your room step for an exact fit.' : room.plan ? 'Your plan is to scale, from the room you measured.' : 'Your plan is squeezed into the room size. Measure one room on the Your room step to put it to scale.'}</p>
    <button className="secondary" onClick={() => navigate('upload')}>{room.plan && !room.plan.estimated ? 'Adjust the outline or walls' : 'Measure one room'}</button>
  </>;
}

export default function Editor({ step, room, update, navigate, save, notice, startTab = 'furniture' }) {
  const { unit } = useUnits();
  const furnishing = step === 'furnish';
  const [deleted, setDeleted] = useState(null);
  const [actionMessage, setActionMessage] = useState('');
  const [tool, setTool] = useState('move');
  const [flat, setFlat] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [draggingType, setDraggingType] = useState(null);
  const [tab, setTab] = useState(startTab);
  const selected = room.furniture.find(item => item.id === selectedId);
  const tabs = [['furniture', 'Furniture'], ['colors', 'Colors'], ...(room.referenceImage ? [['plan', 'Plan']] : [])];
  const activeTab = tabs.some(([id]) => id === tab) ? tab : 'furniture';

  function transformItem(id, patch) { update({ furniture: room.furniture.map(item => item.id === id ? { ...item, ...patch } : item) }); }
  function dropFurniture(type, center) {
    const asset = getFurniture(type);
    setDraggingType(null);
    if (!asset) return;
    if (!canPlaceFurniture(room, type)) { setActionMessage(`The ${asset.name.toLowerCase()} is too large for this room.`); return; }
    const item = placeFurnitureAt(room, type, center);
    update({ furniture: [...room.furniture, item] });
    setSelectedId(item.id);
    setActionMessage(`${asset.name} placed where you dropped it.`);
  }
  function rotateSelected(degrees) {
    if (!selected) return;
    transformItem(selected.id, { rotation: normalizeRotation(selected.rotation + degrees) });
  }
  function deleteSelected() {
    if (!selected) return;
    setDeleted({ item: selected, index: room.furniture.indexOf(selected) });
    update({ furniture: room.furniture.filter(item => item.id !== selected.id) });
    setSelectedId(null);
    setActionMessage(`${getFurniture(selected.type).name} deleted.`);
  }
  function undoDelete() {
    if (!deleted) return;
    const furniture = [...room.furniture];
    furniture.splice(Math.min(deleted.index, furniture.length), 0, deleted.item);
    update({ furniture });
    setSelectedId(deleted.item.id);
    setDeleted(null);
    setActionMessage('Object restored.');
  }
  function focusCatalog() {
    setTab('furniture');
    requestAnimationFrame(() => {
      const catalog = document.getElementById('furniture-catalog');
      catalog?.scrollIntoView({ behavior: 'auto', block: 'center' });
      document.getElementById('furniture-search')?.focus({ preventScroll: true });
    });
  }
  // Tabs follow the usual keyboard pattern: arrow keys, Home and End move between them.
  function tabKeys(event, index) {
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const id = tabs[(next + tabs.length) % tabs.length][0];
    setTab(id);
    document.getElementById(`tab-${id}`)?.focus();
  }
  function download() { const url = URL.createObjectURL(new Blob([JSON.stringify(room, null, 2)], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = 'my-room.json'; a.click(); URL.revokeObjectURL(url); }

  const title = furnishing
    ? ['Furnish & style.', room.referenceImage ? 'Drag furniture onto your plan, then try colors.' : 'Drag furniture into your room, then try colors.']
    : ['Save & share.', 'Save your room in this browser, or download a copy.'];
  const pieces = room.furniture.length;

  return <>
    <div className="editor-heading">
      <div><h1>{title[0]}</h1><p>{title[1]}</p><small className="editor-save-state">{room.updatedAt ? `Last saved ${new Date(room.updatedAt).toLocaleString()}` : 'Not saved yet'}</small></div>
      {furnishing && <div className="editor-primary-actions"><button onClick={save}>Save space</button></div>}
    </div>
    <p className="editor-feedback" role="status">{notice}</p>
    {room.referenceImage && (!room.plan || room.plan.estimated) && <div className="scale-banner">
      <p><strong>{room.plan ? 'Not measured yet: sizes are estimated.' : 'Your plan isn’t to scale yet.'}</strong> {room.plan ? 'The size is a guess from your plan’s doorways. Measure one room for an exact fit. It takes two clicks and one number.' : 'It’s squeezed into the room size, so furniture won’t match it. Measure one room to fix it.'}</p>
      <button className="secondary" onClick={() => navigate('upload')}>Measure one room</button>
    </div>}
    <FurnitureFit room={room}/>
    <div className="workspace">
      <section className={`canvas-panel ${draggingType ? 'is-drop-ready' : ''}`}>
        {furnishing && <div className="manipulation-toolbar" role="group" aria-label="Room interaction tool">
          <button className="add-object-shortcut" onClick={focusCatalog}>+ Add object</button>
          {['move', 'rotate', 'camera'].map(mode => <button key={mode} className="secondary" aria-pressed={tool === mode} onClick={() => setTool(mode)}>{mode === 'move' ? '↔ Move' : mode === 'rotate' ? '↻ Rotate' : '◎ Camera'}</button>)}
          <small>{tool === 'move' ? 'Drag a piece to move it' : tool === 'rotate' ? 'Drag a piece left/right · Shift snaps to 15°' : 'Drag to orbit · Scroll to zoom'}</small>
        </div>}
        {furnishing && <div className="selection-toolbar">
          <div className="selection-summary"><span className="eyebrow">SELECTED OBJECT</span><strong>{selected ? `${furnitureLabels(room.furniture).get(selected.id)} · ${Math.round(selected.rotation)}°` : 'Choose an object in your room'}</strong></div>
          <div className="selection-actions">
            <button className="secondary" disabled={!selected} onClick={() => { const controls = document.getElementById('selected-object-controls'); controls?.scrollIntoView({ block: 'center' }); controls?.querySelector('input')?.focus({ preventScroll: true }); }}>Edit size</button>
            <button className="secondary" disabled={!selected} aria-label="Rotate selected object left 45 degrees" onClick={() => rotateSelected(-45)}>↶ Rotate left</button>
            <button className="secondary" disabled={!selected} aria-label="Rotate selected object right 45 degrees" onClick={() => rotateSelected(45)}>↷ Rotate right</button>
            <button className="danger-button" disabled={!selected} onClick={deleteSelected}>Delete object</button>
          </div>
          <div className="object-feedback"><span role="status">{actionMessage}</span>{deleted && <button className="text-button" onClick={undoDelete}>Undo delete</button>}</div>
        </div>}
        <div className="canvas-toolbar">
          <span>{draggingType ? <strong className="drop-hint">Drop the {getFurniture(draggingType)?.name.toLowerCase()} anywhere in the room</strong> : room.name}</span>
          <div className="view-toggle"><button className={flat ? 'active' : ''} onClick={() => setFlat(true)}>2D</button><button className={!flat ? 'active' : ''} onClick={() => setFlat(false)}>3D</button></div>
        </div>
        {flat
          ? <RoomPreview room={room} flat selectedId={selectedId} tool={tool} onTransform={furnishing ? transformItem : undefined} onSelect={furnishing ? setSelectedId : undefined} onDropFurniture={furnishing ? dropFurniture : undefined}/>
          : <Room3D room={room} selectedId={selectedId} tool={tool} onTransform={furnishing ? transformItem : undefined} onSelect={furnishing ? setSelectedId : undefined} onDropFurniture={furnishing ? dropFurniture : undefined}/>}
        <div className="canvas-foot"><span>↔ {formatSize(room.width, room.depth, unit)} · {formatLength(room.height, unit)} high</span><span>{formatArea(floorArea(room), unit)}</span></div>
      </section>
      <aside className="panel controls">
        <label>Space name<input maxLength={80} value={room.name} onChange={event => update({ name: event.target.value })}/></label>
        {furnishing ? <>
          <div className="panel-tabs" role="tablist" aria-label="Design tools">{tabs.map(([id, label], index) => <button key={id} id={`tab-${id}`} role="tab" aria-selected={activeTab === id} aria-controls={`panel-${id}`} tabIndex={activeTab === id ? 0 : -1} onClick={() => setTab(id)} onKeyDown={event => tabKeys(event, index)}>{label}</button>)}</div>
          <div className="tab-panel" role="tabpanel" id={`panel-${activeTab}`} aria-labelledby={`tab-${activeTab}`}>
            {activeTab === 'furniture' && <FurniturePanel room={room} update={update} selectedId={selectedId} select={setSelectedId} onDelete={deleteSelected} onDragChange={setDraggingType}/>}
            {activeTab === 'colors' && <>
              <h3>Colors</h3>
              <label>Wall color<input type="color" value={room.wallColor} onChange={event => update({ wallColor: event.target.value })}/></label>
              <label>Floor color<input type="color" value={room.floorColor} onChange={event => update({ floorColor: event.target.value })}/></label>
              <p className="notice">Colors show in 2D and 3D. Drag the 3D room to see it from another angle.</p>
            </>}
            {activeTab === 'plan' && <PlanControls room={room} update={update} navigate={navigate}/>}
          </div>
        </> : <>
          <h3>Save &amp; share</h3>
          <p>{pieces} {pieces === 1 ? 'piece' : 'pieces'} · {formatArea(floorArea(room), unit)}</p>
          <button onClick={save}>Save to my spaces</button>
          <button className="secondary" onClick={download}>Download room JSON ↓</button>
          <p className="notice">The download is a JSON data file with your room's size, colors, furniture and plan. Image and link sharing aren't available yet.</p>
        </>}
      </aside>
    </div>
    <div className="step-footer">
      {furnishing
        ? <><button className="secondary" onClick={() => navigate('upload')}>← Your room</button><button onClick={() => navigate('share')}>Continue to save &amp; share →</button></>
        : <><button className="secondary" onClick={() => navigate('furnish')}>← Furnish &amp; style</button><button onClick={() => navigate('library')}>View saved spaces →</button></>}
    </div>
  </>;
}
