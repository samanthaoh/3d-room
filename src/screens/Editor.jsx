import RoomFocus from '../components/RoomFocus';
import { flyToSpaces } from '../components/saveFlight';
import { labelIsFocus, roomFocusSpots } from '../room/focusSpots.js';
import RoomNaming from '../components/RoomNaming';
import { readSpaceEvidence } from '../room/readPlan.js';
import { constrainFurniture } from '../room/collision.js';
import { regionName, roomRegions } from '../room/regions.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { floorArea } from '../room/outline.js';
import { getFurniture } from '../room/furniture.js';
import { formatArea, formatLength, formatSize } from '../room/units.js';
import { canPlaceFurniture, findOpenSpot, placeFurnitureAt } from '../room/placement.js';
import { DEFAULT_PLAN_OPACITY, WALLED_PLAN_OPACITY, planOpacity } from '../room/plan.js';
import { useUnits } from '../components/Units';
import FurniturePanel, { SelectedPiece } from '../components/FurniturePanel';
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
    <p className="notice">{room.planWalls?.items?.length ? `${room.planWalls.items.length} walls from your plan are built in 3D; the picture under them is a faint guide. ` : ''}{room.plan?.estimated ? 'Its size was worked out automatically from your plan.' : room.plan ? `Its size is set from the ${{ area: 'floor area you entered', labels: 'room sizes printed on your plan' }[room.plan.from] ?? 'size you entered'}.` : 'Your plan isn’t sized yet, so it’s squeezed into the room.'}</p>
    <button className="secondary" onClick={() => navigate('upload')}>{room.plan ? 'Edit square footage' : 'Set the size'}</button>
  </>;
}

const LABELS_FAILED = 'Could not read the plan labels. Retry, or name rooms on the plan.';

export default function Editor({ step, room, update, navigate, save, notice, startTab = 'furniture' }) {
  const { unit } = useUnits();
  const furnishing = step === 'furnish';
  const [deleted, setDeleted] = useState(null);
  const [actionMessage, setActionMessage] = useState('');
  const [namingRooms, setNamingRooms] = useState(false);
  // The save button shows "Saved" with a check for a moment after a successful save.
  const saveButton = useRef(null);
  const savedTimer = useRef(0);
  const [justSaved, setJustSaved] = useState(false);
  useEffect(() => () => clearTimeout(savedTimer.current), []);
  function saveWithFeedback() {
    if (!save()) return;
    setJustSaved(false);
    requestAnimationFrame(() => setJustSaved(true));
    clearTimeout(savedTimer.current);
    savedTimer.current = setTimeout(() => setJustSaved(false), 2400);
    flyToSpaces(saveButton.current);
  }
  const [flat, setFlat] = useState(false);
  const [showWalls, setShowWalls] = useState(true);
  const geometryKey = JSON.stringify([room.width, room.depth, room.outline, room.plan, room.planWalls, Boolean(room.referenceImage)]);
  const typesKey = JSON.stringify([room.roomTypes ?? {}, room.spaceEvidence ?? {}]);
  const areas = useMemo(() => roomRegions(room), [geometryKey, typesKey]);
  const focusLabelsKey = JSON.stringify((room.roomLabels ?? []).map(label => [label.id, label.x, label.y, label.aspect, labelIsFocus(label)]));
  const focusAreas = useMemo(() => roomFocusSpots(room, areas), [areas, focusLabelsKey]);
  const [labelStatus, setLabelStatus] = useState('');
  const [retryLabels, setRetryLabels] = useState(0);
  const latestUpdate = useRef(update);
  latestUpdate.current = update;
  const needsLabels = Boolean(room.referenceImage && room.planWalls?.items?.length && areas.spaces.some(area => !room.spaceEvidence?.[area.key]));
  useEffect(() => {
    if (!needsLabels) { setLabelStatus(''); return; }
    let cancelled = false;
    setLabelStatus('Reading room labels…');
    readSpaceEvidence(room, areas.spaces).then(spaceEvidence => {
      if (cancelled) return;
      // Mark unreadable areas too, so a blank plan does not start an endless retry loop.
      const complete = Object.fromEntries(areas.spaces.map(area => [area.key, spaceEvidence[area.key] ?? { kind: 'unknown', text: '' }]));
      latestUpdate.current({ spaceEvidence: complete });
      setLabelStatus('');
    }).catch(() => { if (!cancelled) setLabelStatus(LABELS_FAILED); });
    return () => { cancelled = true; };
  }, [geometryKey, room.referenceImage, needsLabels, retryLabels]);
  const [focus, setFocus] = useState(null);
  const focusedRoom = !flat && focus?.geometryKey === geometryKey ? focusAreas.regions.find(area => String(area.id) === focus.id) : null;
  function focusRoomAt(point) {
    const area = focusAreas.at(point);
    if (!area?.sourceLabelId && needsLabels && labelStatus !== LABELS_FAILED) return;
    if (!area) return;
    setFocus({ geometryKey, id: String(area.id) });
    setSelectedId(null);
  }
  const [selectedId, setSelectedId] = useState(null);
  const focusProps = { room, rooms: focusAreas.regions, focusedRoom, onFocus: id => { setFocus(id === '' ? null : { geometryKey, id }); setSelectedId(null); }, reading: needsLabels && !labelStatus.startsWith('Could not') };
  const [draggingType, setDraggingType] = useState(null);
  const [tab, setTab] = useState(startTab);
  const selected = room.furniture.find(item => item.id === selectedId);
  const tabs = [['furniture', 'Furniture'], ['colors', 'Colors'], ...(room.referenceImage ? [['plan', 'Plan']] : [])];
  const activeTab = tabs.some(([id]) => id === tab) ? tab : 'furniture';

  function createFocusedItem(type) {
    const spot = findOpenSpot(room, type, {}, focusedRoom.contains);
    if (!spot) return null;
    const asset = getFurniture(type);
    return placeFurnitureAt(room, type, { x: (spot.x + asset.width / 2) / room.width * 100, y: (spot.y + asset.depth / 2) / room.depth * 100 });
  }
  function transformItem(id, patch) {
    const item = room.furniture.find(piece => piece.id === id);
    if (!item) return false;
    const safe = constrainFurniture(room, item, patch);
    const blocked = Object.keys(patch).some(key => Math.abs((safe[key] ?? item[key]) - patch[key]) > 1e-6 || safe[key] === undefined);
    if (blocked) setActionMessage('Furniture must stay inside the room and clear of walls.');
    update({ furniture: room.furniture.map(piece => piece.id === id ? { ...piece, ...safe } : piece) });
    return !blocked;
  }
  function dropFurniture(type, center) {
    const asset = getFurniture(type);
    setDraggingType(null);
    if (!asset) return;
    if (!canPlaceFurniture(room, type)) { setActionMessage(`The ${asset.name.toLowerCase()} is too large for this room.`); return; }
    const item = placeFurnitureAt(room, type, center);
    if (!item) { setActionMessage('Drop the furniture inside the room, clear of walls.'); return; }
    update({ furniture: [...room.furniture, item] });
    setSelectedId(item.id);
    setActionMessage(`${asset.name} placed where you dropped it.`);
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
  // The selected piece's size fields, in the side panel.
  function editSize() {
    requestAnimationFrame(() => {
      const controls = document.getElementById('selected-object-controls');
      controls?.scrollIntoView({ block: 'center' });
      controls?.querySelector('input')?.focus({ preventScroll: true });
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
    {namingRooms && furnishing && room.referenceImage && <RoomNaming room={room} areas={areas} update={update} close={() => setNamingRooms(false)}/>}
    <div className="editor-heading">
      <div><h1>{title[0]}</h1><p>{title[1]}</p>{!furnishing && room.updatedAt && <small className="editor-save-state">Last saved {new Date(room.updatedAt).toLocaleString()}</small>}</div>
      {!furnishing && <div className="editor-primary-actions"><button ref={saveButton} className={`save-button${justSaved ? ' is-saved' : ''}`} aria-label="Save to My Spaces" onClick={saveWithFeedback}>
        <span className="save-label">Save to My Spaces</span>
        <span className="save-done" aria-hidden="true"><svg viewBox="0 0 20 20" width="18" height="18"><circle cx="10" cy="10" r="8.2" fill="none" stroke="currentColor" strokeWidth="1.6" opacity=".45"/><path d="M6 10.4 8.7 13 14 7.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>Saved</span>
      </button></div>}
    </div>
    <p className="editor-feedback" role="status">{notice}</p>
    {room.referenceImage && !room.plan && <div className="scale-banner">
      <p><strong>Your plan isn’t sized yet.</strong> Enter your home’s square footage on the Your room step so furniture fits at true size.</p>
      <button className="secondary" onClick={() => navigate('upload')}>Set the size</button>
    </div>}
    <div className="workspace">
      <div className="workspace-main">
      <section className={`canvas-panel ${draggingType ? 'is-drop-ready' : ''}`}>
        <div className="canvas-toolbar">
          {draggingType ? <span><strong className="drop-hint">Drop the {getFurniture(draggingType)?.name.toLowerCase()} anywhere in the room</strong></span>
            : furnishing && !flat ? <RoomFocus {...focusProps}/>
            : <span>{focusedRoom ? regionName(room, focusedRoom) : room.name}</span>}
          <div className="canvas-view-controls">
            {furnishing && room.referenceImage && <button className={`name-rooms${room.roomLabels?.length ? ' secondary is-named' : ''}`} onClick={() => setNamingRooms(true)} title="Click rooms on your plan to name them, then jump between them in 3D">
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8.6 1.75H13.5a.75.75 0 0 1 .75.75v4.9a.75.75 0 0 1-.22.53l-6.6 6.6a.75.75 0 0 1-1.06 0L1.47 9.63a.75.75 0 0 1 0-1.06l6.6-6.6a.75.75 0 0 1 .53-.22Z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/><circle cx="11" cy="5" r="1.25" fill="currentColor"/></svg>
              Name rooms on plan
              {!room.roomLabels?.length && <span className="name-rooms-dot" aria-hidden="true"/>}
            </button>}

            {furnishing && !flat && <button type="button" className="secondary wall-toggle wall-switch" aria-pressed={showWalls} aria-label={`Walls ${showWalls ? 'on' : 'off'}`} onClick={() => setShowWalls(value => !value)}>Walls<span className="wall-switch-track" aria-hidden="true"><span/></span></button>}
            <div className="view-toggle"><button className={flat ? 'active' : ''} onClick={() => setFlat(true)}>2D</button><button className={!flat ? 'active' : ''} onClick={() => setFlat(false)}>3D</button></div>
          </div>
        </div>
        {furnishing && (actionMessage || deleted) && <p className="object-feedback" role="status">{actionMessage}{deleted && <button className="text-button" onClick={undoDelete}>Undo delete</button>}</p>}
        {flat
          ? <RoomPreview room={room} flat selectedId={selectedId} onEditSize={furnishing ? editSize : undefined} onDelete={furnishing ? deleteSelected : undefined} onTransform={furnishing ? transformItem : undefined} onSelect={furnishing ? setSelectedId : undefined} onDropFurniture={furnishing ? dropFurniture : undefined}/>
          : <Room3D room={room} focusedRoom={furnishing ? focusedRoom : null} focusedRoomName={focusedRoom ? regionName(room, focusedRoom) : ''} onFocusRoom={furnishing ? focusRoomAt : undefined} onClearFocus={() => setFocus(null)} showWalls={!furnishing || showWalls} selectedId={selectedId} onEditSize={furnishing ? editSize : undefined} onDelete={furnishing ? deleteSelected : undefined} onTransform={furnishing ? transformItem : undefined} onSelect={furnishing ? setSelectedId : undefined} onDropFurniture={furnishing ? dropFurniture : undefined}/>}
        <div className="canvas-foot"><span>↔ {formatSize(room.width, room.depth, unit)} · {formatLength(room.height, unit)} high</span><span>{formatArea(floorArea(room), unit)}</span></div>
      </section>
      {furnishing && selected && <SelectedPiece room={room} item={selected} change={patch => transformItem(selected.id, patch)}/>}
      </div>
      <div className={`workspace-side${furnishing ? ' is-furnishing' : ''}`}>
        <aside className="panel controls">
        {!furnishing && <label>Space name<input maxLength={80} value={room.name} onChange={event => update({ name: event.target.value })}/></label>}
        {furnishing && labelStatus && <p className="notice" role="status">{labelStatus}{labelStatus.startsWith('Could not') && <button className="text-button" onClick={() => setRetryLabels(value => value + 1)}>Retry label reading</button>}</p>}
        {furnishing ? <>
          <div className="panel-tabs" role="tablist" aria-label="Design tools">{tabs.map(([id, label], index) => <button key={id} id={`tab-${id}`} role="tab" aria-selected={activeTab === id} aria-controls={`panel-${id}`} tabIndex={activeTab === id ? 0 : -1} onClick={() => setTab(id)} onKeyDown={event => tabKeys(event, index)}>{label}</button>)}</div>
          <div className="tab-panel" role="tabpanel" id={`panel-${activeTab}`} aria-labelledby={`tab-${activeTab}`}>
            {activeTab === 'furniture' && <FurniturePanel room={room} createItem={focusedRoom ? createFocusedItem : undefined} update={update} selectedId={selectedId} select={setSelectedId} onDragChange={setDraggingType}/>}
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
          <button className="secondary" onClick={download}>Download room JSON ↓</button>
          <p className="notice">The download is a JSON data file with your room's size, colors, furniture and plan. Image and link sharing aren't available yet.</p>
        </>}
        </aside>
      </div>
    </div>
    <div className="step-footer">
      {furnishing
        ? <><button className="secondary" onClick={() => navigate('upload')}>← Your room</button><button className="continue-share" onClick={() => navigate('share')}>Continue to save &amp; share →</button></>
        : <><button className="secondary" onClick={() => navigate('furnish')}>← Furnish &amp; style</button><button onClick={() => navigate('library')}>View saved spaces →</button></>}
    </div>
  </>;
}
