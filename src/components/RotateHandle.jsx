import { useRef, useState } from 'react';
import { normalizeRotation } from '../room/schema.js';

// A small bar that floats beside the selected piece in 2D and 3D, with everything you do to a
// piece: turn it 45° either way, press and drag the middle button around the piece to turn it
// freely (Shift snaps to 15°; arrow keys turn it 15°), change its size, or delete it.
//   rotation   the piece's current rotation, in degrees
//   center     () => { x, y } the piece's center on screen, for dragging around it
//   onPreview  (degrees) while dragging; onCommit (degrees) when done
//   onEditSize, onDelete  optional buttons
export default function RotateHandle({ rotation, center, onPreview, onCommit, onEditSize, onDelete }) {
  const drag = useRef(null);
  const [live, setLive] = useState(null);
  const angleAt = (event, middle) => Math.atan2(event.clientY - middle.y, event.clientX - middle.x) * 180 / Math.PI;

  function down(event) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const middle = center();
    drag.current = { pointerId: event.pointerId, middle, start: angleAt(event, middle), from: rotation, value: rotation };
    setLive(rotation);
  }
  function move(event) {
    const current = drag.current;
    if (!current || event.pointerId !== current.pointerId) return;
    event.stopPropagation();
    let value = current.from + angleAt(event, current.middle) - current.start;
    if (event.shiftKey) value = Math.round(value / 15) * 15;
    current.value = normalizeRotation(value);
    setLive(current.value);
    onPreview(current.value);
  }
  function up(event, cancel = false) {
    const current = drag.current;
    if (!current || event.pointerId !== current.pointerId) return;
    event.stopPropagation();
    drag.current = null;
    setLive(null);
    onCommit(cancel ? current.from : current.value);
  }
  function keys(event) {
    const step = { ArrowLeft: -15, ArrowDown: -15, ArrowRight: 15, ArrowUp: 15 }[event.key];
    if (!step) return;
    event.preventDefault();
    onCommit(normalizeRotation(rotation + step));
  }

  const shown = Math.round(live ?? rotation);
  return <div className="rotate-handle" role="group" aria-label="Selected piece" onPointerDown={event => event.stopPropagation()}>
    <button type="button" aria-label="Turn left 45°" title="Turn left 45°" onClick={() => onCommit(normalizeRotation(rotation - 45))}>↶</button>
    <button type="button" className="rotate-grip" aria-label={`Drag to rotate, now ${shown}°. Arrow keys turn 15°.`} title="Press and drag to rotate · Shift snaps to 15°"
      onPointerDown={down} onPointerMove={move} onPointerUp={event => up(event)} onPointerCancel={event => up(event, true)} onLostPointerCapture={event => up(event, true)} onKeyDown={keys}>
      <span aria-hidden="true">⟳</span>{shown}°
    </button>
    <button type="button" aria-label="Turn right 45°" title="Turn right 45°" onClick={() => onCommit(normalizeRotation(rotation + 45))}>↷</button>
    {(onEditSize || onDelete) && <span className="rotate-handle-divider" aria-hidden="true"/>}
    {onEditSize && <button type="button" className="handle-text" onClick={onEditSize} title="Change this piece’s width, depth and height">Edit size</button>}
    {onDelete && <button type="button" className="handle-delete" aria-label="Delete piece" title="Delete piece" onClick={onDelete}>
      <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5M7 7v4M9 7v4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
    </button>}
  </div>;
}
