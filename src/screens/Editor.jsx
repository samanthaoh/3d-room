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
    <p className="notice">{room.planWalls?.items?.length ? `${room.planWalls.items.length} walls from your plan are built in 3D; the picture under them is a faint guide. ` : ''}{room.plan?.estimated ? 'Its size was worked out automatically from your plan.' : room.plan ? 'Its size is set from the width you entered.' : 'Your plan isn’t sized yet, so it’s squeezed into the room.'}</p>
    <button className="secondary" onClick={() => navigate('upload')}>{room.plan ? 'Change the size or outline' : 'Set the size'}</button>
  </>;
}

export default function Editor({ step, room, update, navigate, save, notice, startTab = 'furniture' }) {
  const { unit } = useUnits();
  const furnishing = step === 'furnish';
  const [deleted, setDeleted] = useState(null);
  const [actionMessage, setActionMessage] = useState('');
  const [namingRooms, setNamingRooms] = useState(false);
  const roomNameInput = useRef(null);
  const [labelNameDraft, setLabelNameDraft] = useState(null);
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
    }).catch(() => { if (!cancelled) setLabelStatus('Could not read the plan labels. Review space types or retry.'); });
    return () => { cancelled = true; };
  }, [geometryKey, room.referenceImage, needsLabels, retryLabels]);
  const [focus, setFocus] = useState(null);
  const focusedRoom = !flat && focus?.geometryKey === geometryKey ? focusAreas.regions.find(area => String(area.id) === focus.id) : null;
  function focusRoomAt(point) {
    const area = focusAreas.at(point);
    if (!area?.sourceLabelId && needsLabels && labelStatus !== 'Could not read the plan labels. Review space types or retry.') return;
    if (!area) return;
    setFocus({ geometryKey, id: String(area.id) });
    setSelectedId(null);
    requestAnimationFrame(() => { roomNameInput.current?.focus({ preventScroll: true }); roomNameInput.current?.select(); });
  }
  const [selectedId, setSelectedId] = useState(null);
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
      <div><h1>{title[0]}</h1><p>{title[1]}</p><small className="editor-save-state">{room.updatedAt ? `Last saved ${new Date(room.updatedAt).toLocaleString()}` : 'Not saved yet'}</small></div>
      {furnishing && <div className="editor-primary-actions"><button onClick={save}>Save space</button></div>}
    </div>
    <p className="editor-feedback" role="status">{notice}</p>
    {room.referenceImage && !room.plan && <div className="scale-banner">
      <p><strong>Your plan isn’t sized yet.</strong> Enter your home’s width on the Your room step so furniture fits at true size.</p>
      <button className="secondary" onClick={() => navigate('upload')}>Set the size</button>
    </div>}
    <div className="workspace">
      <div className="workspace-main">
      <section className={`canvas-panel ${draggingType ? 'is-drop-ready' : ''}`}>
        <div className="canvas-toolbar">
          <span>{draggingType ? <strong className="drop-hint">Drop the {getFurniture(draggingType)?.name.toLowerCase()} anywhere in the room</strong> : focusedRoom ? regionName(room, focusedRoom) : room.name}</span>
          <div className="canvas-view-controls">
            {furnishing && room.referenceImage && <button className="secondary wall-toggle" onClick={() => setNamingRooms(true)}>Name rooms on plan</button>}
            {furnishing && !flat && <label className="room-focus-picker">Focus <select aria-label="Focus on room" disabled={needsLabels && !focusAreas.regions.some(area => area.sourceLabelId) && !labelStatus.startsWith('Could not')} value={focusedRoom?.id ?? ''} onChange={event => { setFocus(event.target.value === '' ? null : { geometryKey, id: event.target.value }); setSelectedId(null); }}><option value="">All rooms</option>{focusAreas.regions.map(area => <option key={area.id} value={area.id} disabled={needsLabels && !area.sourceLabelId}>{regionName(room, area)}</option>)}</select></label>}
            {furnishing && focusedRoom && <button className="secondary wall-toggle" onClick={() => setFocus(null)}>All rooms</button>}
            {furnishing && !flat && <button className="secondary wall-toggle" aria-pressed={showWalls} onClick={() => setShowWalls(value => !value)}>Walls {showWalls ? 'on' : 'off'}</button>}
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
      <aside className="panel controls">
        {furnishing && focusedRoom ? <label>Room name<input ref={roomNameInput} aria-label="Focused room name" maxLength={80} value={focusedRoom.sourceLabelId ? (labelNameDraft?.id === focusedRoom.sourceLabelId ? labelNameDraft.value : room.roomLabels.find(label => label.id === focusedRoom.sourceLabelId).name) : room.roomNames?.[focusedRoom.key] ?? focusedRoom.name} onChange={event => {
          if (focusedRoom.sourceLabelId) {
            const name = event.target.value;
            setLabelNameDraft({ id: focusedRoom.sourceLabelId, value: name });
            if (name.trim()) update({ roomLabels: room.roomLabels.map(label => label.id === focusedRoom.sourceLabelId ? { ...label, name } : label) });
          } else update({ roomNames: { ...room.roomNames, [focusedRoom.key]: event.target.value } });
        }} onBlur={event => {
          const name = event.target.value.trim();
          if (focusedRoom.sourceLabelId) {
            setLabelNameDraft(null);
            update({ roomLabels: room.roomLabels.map(label => label.id === focusedRoom.sourceLabelId ? { ...label, name: name || focusedRoom.name } : label) });
          } else {
            const roomNames = { ...room.roomNames };
            if (name) roomNames[focusedRoom.key] = name; else delete roomNames[focusedRoom.key];
            update({ roomNames });
          }
        }}/></label> : <label>Space name<input maxLength={80} value={room.name} onChange={event => update({ name: event.target.value })}/></label>}
        {furnishing && !needsLabels && areas.spaces.length > 0 && focusAreas.regions.length === 0 && <p className="notice">No separate rooms are confirmed. Name rooms on the plan to add focus spots, or check the detected walls.</p>}
        {furnishing && labelStatus && <p className="notice" role="status">{labelStatus}{labelStatus.startsWith('Could not') && <button className="text-button" onClick={() => setRetryLabels(value => value + 1)}>Retry label reading</button>}</p>}
        {furnishing && focusedRoom && <p className="room-detail-size">{focusedRoom.approximate ? 'Named focus spot · room boundary not confirmed' : <>{formatSize(focusedRoom.right - focusedRoom.left, focusedRoom.bottom - focusedRoom.top, unit)} · {formatArea(focusedRoom.area, unit)}{room.plan?.estimated ? ' · Estimated' : ''}</>}</p>}
        {furnishing && (areas.spaces.length > 1 || areas.spaces.some(area => area.likelyStorage || area.likelyBathroom || area.kind !== 'room')) && <details className="space-review">
          <summary>Review space types</summary>
          <p>Automatic focus excludes bathrooms, laundry spaces and closets. User-named focus spots can confirm room locations when detection is incomplete.</p>
          {areas.spaces.map(area => <label key={area.key} className="space-review-item">
            <strong>{regionName(room, area)}</strong>
            <span>{formatSize(area.right - area.left, area.bottom - area.top, unit)} · {formatArea(area.area, unit)}</span>
            <select aria-label={`Space type for ${regionName(room, area)}`} value={area.kind} onChange={event => update({ roomTypes: { ...room.roomTypes, [area.key]: event.target.value } })}>
              <option value="room" disabled={area.evidence && !['room', 'unknown'].includes(area.evidence.kind)}>Room</option><option value="bathroom">Bathroom</option><option value="laundry">Laundry / utility</option><option value="review">Needs boundary review</option><option value="storage">Closet / storage</option>
            </select>
            {area.evidence && !['unknown'].includes(area.evidence.kind) && <small>Plan labels: {area.evidence.text}{area.evidence.kind === 'review' ? ' · Room and service labels share this area. Check the walls to separate them.' : ''}</small>}
            {!area.evidence || area.evidence.kind === 'unknown' ? (!room.roomTypes?.[area.key] && (area.likelyStorage || area.likelyBathroom) && <small>Likely {area.likelyBathroom ? 'bathroom' : 'closet / storage'} based on size</small>) : null}
          </label>)}
          <button className="text-button" onClick={() => navigate('upload')}>Check room boundaries</button>
          {room.referenceImage && <button className="text-button" disabled={needsLabels && !labelStatus.startsWith('Could not')} onClick={() => { update({ spaceEvidence: undefined }); setRetryLabels(value => value + 1); }}>Read labels again</button>}
        </details>}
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
