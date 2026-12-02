import { labelIsFocus } from '../room/focusSpots.js';
import { useEffect, useRef, useState } from 'react';
import { containRect } from '../room/plan.js';
import { regionName } from '../room/regions.js';

// Name locations on the original image independently of imperfect wall detection.
export default function RoomNaming({ room, areas, update, close }) {
  const dialog = useRef(null);
  const input = useRef(null);
  const image = useRef(null);
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const labels = room.roomLabels ?? [];
  useEffect(() => {
    dialog.current.showModal();
    return () => dialog.current?.close();
  }, []);
  useEffect(() => { if (draft) { input.current?.focus(); input.current?.select(); } }, [draft?.id]);

  function areaAt(x, y) {
    if (!image.current?.naturalWidth) return null;
    const box = room.plan ? { left: room.plan.x, top: room.plan.y, width: room.plan.widthM, height: room.plan.widthM * room.plan.aspect }
      : containRect(room.width, room.depth, image.current.naturalHeight / image.current.naturalWidth);
    return areas.spaces.find(area => area.contains({ x: box.left + x * box.width, y: box.top + y * box.height }));
  }
  function choose(x, y) {
    const area = areaAt(x, y);
    const existing = labels.find(label => Math.hypot(label.x - x, label.y - y) < 0.035);
    setDraft(existing ? { ...existing } : { id: crypto.randomUUID(), x, y, name: area?.kind === 'room' ? regionName(room, area) : '' });
    setError('');
  }
  function save(event) {
    event.preventDefault();
    const name = draft.name.trim();
    if (!name) { setError('Enter the room name shown on your plan.'); return; }
    if (!labels.some(label => label.id === draft.id) && labels.length >= 200) { setError('This plan already has 200 labels. Edit or remove a label first.'); return; }
    const label = { ...draft, name, focus: labelIsFocus({ ...draft, name }), aspect: image.current.naturalHeight / image.current.naturalWidth };
    const area = areaAt(label.x, label.y);
    const patch = { roomLabels: [...labels.filter(item => item.id !== label.id), label] };
    // Only confidently separated rooms share their name with the 3D picker.
    if (area?.kind === 'room') {
      patch.roomNames = { ...room.roomNames, [area.key]: name };
      if (room.roomGroups?.[area.key] && !room.roomGroups?.[`label:${label.id}`]) patch.roomGroups = { ...room.roomGroups, [`label:${label.id}`]: room.roomGroups[area.key] };
    }
    update(patch);
    setDraft(null);
    setError('');
  }
  const selectedArea = draft ? areaAt(draft.x, draft.y) : null;
  return <dialog ref={dialog} className="room-naming-dialog" aria-labelledby="room-naming-title" onCancel={event => { event.preventDefault(); close(); }}>
    <div className="room-naming-heading"><div><h2 id="room-naming-title">Name rooms on your plan</h2><p>Click inside a room, then name it to create a 3D focus spot. Click an existing label to rename it.</p></div><button className="secondary" onClick={close} aria-label="Close room naming">Done</button></div>
    <div className="room-naming-layout">
      <div className="room-naming-map" tabIndex={0} role="group" aria-label="Floor plan for room naming. Click a room, or press Enter to place a label in the center." onKeyDown={event => { if (event.target === event.currentTarget && ['Enter', ' '].includes(event.key)) { event.preventDefault(); choose(0.5, 0.5); } }} onClick={event => {
        const rect = event.currentTarget.getBoundingClientRect();
        choose(Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)), Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)));
      }}>
        <img ref={image} src={room.referenceImage} alt="Your uploaded floor plan" draggable="false"/>
        {labels.map(label => <button key={label.id} className="room-name-pin" style={{ left: `${label.x * 100}%`, top: `${label.y * 100}%` }} onClick={event => { event.stopPropagation(); setDraft({ ...label }); setError(''); }} aria-label={`Rename ${label.name}`}>{label.name}</button>)}
        {draft && <span className="room-name-target" style={{ left: `${draft.x * 100}%`, top: `${draft.y * 100}%` }} aria-hidden="true">+</span>}
      </div>
      <div className="room-naming-form">
        {draft ? <form onSubmit={save}>
          <label>Room name<input ref={input} maxLength={80} value={draft.name} placeholder="e.g. Bedroom A" onChange={event => { setDraft({ ...draft, name: event.target.value }); setError(''); }}/></label>
          <label className="check-row"><input type="checkbox" checked={labelIsFocus(draft)} onChange={event => setDraft({ ...draft, focus: event.target.checked })}/>Use as room focus</label>
          {selectedArea && selectedArea.kind !== 'room' && <p className="notice">This location is marked {selectedArea.kind === 'review' ? 'for boundary review' : selectedArea.kind}. Enable room focus to confirm this location as a room. This adds a focus point without changing walls.</p>}
          {error && <p role="alert" className="error">{error}</p>}
          <div className="actions"><button type="submit">Apply name</button><button type="button" className="secondary" onClick={() => { setDraft(null); setError(''); }}>Cancel</button></div>
          {labels.some(label => label.id === draft.id) && <button type="button" className="text-button" onClick={() => { update({ roomLabels: labels.filter(label => label.id !== draft.id) }); setDraft(null); }}>Remove label</button>}
        </form> : <p role="status">{labels.length ? `${labels.length} ${labels.length === 1 ? 'room labeled' : 'rooms labeled'}. Click another room to name it.` : 'Click a room on the plan to start naming.'}</p>}
        <p>Save your space on the <strong>Save &amp; share</strong> step to keep your room names.</p>
      </div>
    </div>
  </dialog>;
}
