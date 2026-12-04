import { useEffect, useRef, useState } from 'react';
import { regionName } from '../room/regions.js';
import { formatSize } from '../room/units.js';
import { useUnits } from './Units';

const sorted = (room, rooms) => [...rooms].sort((a, b) => regionName(room, a).localeCompare(regionName(room, b), undefined, { numeric: true }));
const sizeOf = (area, unit) => area.approximate ? 'Approximate spot' : formatSize(area.right - area.left, area.bottom - area.top, unit);

// Which room the 3D view is focused on, shown in the title like a path ("My living room ›
// Bedroom ▾"). The menu lists every room with its size; the space name goes back to all rooms.
export default function RoomFocus({ room, rooms, focusedRoom, onFocus, reading }) {
  const { unit } = useUnits();
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const away = event => { if (!box.current?.contains(event.target)) setOpen(false); };
    const escape = event => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', escape); };
  }, [open]);
  const pick = id => { onFocus(id); setOpen(false); };
  const current = focusedRoom ? regionName(room, focusedRoom) : 'All rooms';
  return <nav className="focus-crumb" aria-label="Room focus" ref={box}>
    <button type="button" className="focus-crumb-home" disabled={!focusedRoom} onClick={() => onFocus('')}>{room.name}</button>
    <span className="focus-crumb-sep" aria-hidden="true">›</span>
    <button type="button" className="focus-crumb-current" aria-haspopup="menu" aria-expanded={open} disabled={!rooms.length} title={rooms.length ? undefined : 'Name rooms on the plan to add them'} onClick={() => setOpen(value => !value)}>
      {rooms.length ? current : 'No rooms yet'}<svg viewBox="0 0 10 6" width="10" height="6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg>
    </button>
    {open && <div className="focus-crumb-menu" role="menu">
      <button type="button" role="menuitemradio" aria-checked={!focusedRoom} onClick={() => pick('')}><span>All rooms</span><small>Whole space</small></button>
      {sorted(room, rooms).map(area => <button type="button" key={area.key} role="menuitemradio" aria-checked={focusedRoom?.key === area.key} disabled={reading && !area.sourceLabelId} onClick={() => pick(String(area.id))}>
        <span>{regionName(room, area)}</span><small>{sizeOf(area, unit)}</small>
      </button>)}
    </div>}
  </nav>;
}
