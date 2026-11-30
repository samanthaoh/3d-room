import { useState } from 'react';
import { outlines, roomOutline, validOutline } from '../room/outline.js';
import { formatLength, METRES_PER_FOOT, toUnit, UNITS } from '../room/units.js';
import { useUnits } from './Units';

export default function RoomOutline({ room, update }) {
  const { unit } = useUnits();
  const [draftUnit, setDraftUnit] = useState(unit);
  const [draft, setDraft] = useState(() => roomOutline(room).map(p => p.map((v, axis) => String(toUnit(v * (axis ? room.depth : room.width), unit)))));
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  if (draftUnit !== unit) {
    setDraft(draft.map(p => p.map(v => v.trim() === '' ? v : String(toUnit(Number(v) * (draftUnit === 'imperial' ? METRES_PER_FOOT : 1), unit)))));
    setDraftUnit(unit);
  }
  function choose(outline) {
    update({ outline: outline.map(p => [...p]) });
    setDraft(outline.map(p => p.map((v, axis) => String(toUnit(v * (axis ? room.depth : room.width), unit)))));
    setError('');
    setMessage('Room outline updated.');
  }
  function apply(event) {
    event.preventDefault();
    const outline = draft.map(p => p.map((v, axis) => {
      if (!v.trim()) return NaN;
      const size = axis ? room.depth : room.width;
      // Avoid rounding stored corner locations during unit conversion.
      const fraction = Number(v) / toUnit(size, unit);
      return Math.abs(fraction - 1) < 1e-8 ? 1 : fraction;
    }));
    if (!validOutline(outline)) {
      setError('Use 3–24 distinct corners in boundary order, without crossing walls. Coordinates must stay within the overall size and reach 0 and the full width and length.');
      setMessage('');
      return;
    }
    choose(outline);
  }
  function change(index, axis, value) {
    setDraft(draft.map((p, i) => i === index ? p.map((v, a) => a === axis ? value : v) : p));
    setMessage('Outline changes have not been applied yet.');
    setError('');
  }
  return <section className="outline-controls">
    <h3>Room shape</h3>
    <div className="room-presets">{[['rectangle', 'Rectangle'], ['l', 'L-shaped'], ['u', 'U-shaped']].map(([key, label]) => <button type="button" className="secondary" key={key} aria-pressed={JSON.stringify(roomOutline(room)) === JSON.stringify(outlines[key])} onClick={() => choose(outlines[key])}>{label}</button>)}</div>
    <details>
      <summary>Wall lengths</summary>
      <ul className="outline-lengths">{roomOutline(room).map((a, i, points) => {
        const b = points[(i + 1) % points.length];
        return <li key={i}><span>Wall {i + 1} · corners {i + 1}–{(i + 1) % points.length + 1}</span><strong>{formatLength(Math.hypot((b[0] - a[0]) * room.width, (b[1] - a[1]) * room.depth), unit)}</strong></li>;
      })}</ul>
    </details>
    <details>
      <summary>Customize corners</summary>
      <p id="outline-help">Follow the boundary in order. X is distance from the left; Y is distance from the top. Use 0–{formatLength(room.width, unit)} for X and 0–{formatLength(room.depth, unit)} for Y. Corner numbers appear in 2D.</p>
      <form onSubmit={apply} noValidate aria-describedby="outline-help">
        {draft.map((point, index) => <fieldset key={index} className="outline-corner"><legend>Corner {index + 1}</legend>
          {point.map((value, axis) => <label key={axis}>{axis ? 'Y' : 'X'} ({UNITS[unit].short})<input aria-label={`Corner ${index + 1} ${axis ? 'Y' : 'X'} (${UNITS[unit].short})`} type="number" step="any" value={value} onChange={event => change(index, axis, event.target.value)}/></label>)}
          <button type="button" className="text-button" disabled={draft.length <= 3} aria-label={`Remove corner ${index + 1}`} onClick={() => { setDraft(draft.filter((_, i) => i !== index)); setMessage('Outline changes have not been applied yet.'); }}>Remove</button>
          <button type="button" className="text-button" disabled={draft.length >= 24} aria-label={`Add corner after ${index + 1}`} onClick={() => { const next = draft[(index + 1) % draft.length]; setDraft([...draft.slice(0, index + 1), point.map((v, axis) => String((Number(v) + Number(next[axis])) / 2)), ...draft.slice(index + 1)]); setMessage('Outline changes have not been applied yet.'); }}>+ Corner</button>
        </fieldset>)}
        {error && <p role="alert" className="error">{error}</p>}
        <button type="submit">Apply outline</button>
      </form>
    </details>
    <p role="status" className="dimension-message">{message}</p>
  </section>;
}
