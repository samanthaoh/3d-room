import RoomOutline from './RoomOutline';
import { floorArea } from '../room/outline.js';
import { useState } from 'react';
import { parseDimensions, roomPresets } from '../room/dimensions.js';
import { formatArea, formatNumber, formatSize, limitsIn, looksLikeFeet, toMetres, UNITS } from '../room/units.js';
import { useUnits } from './Units';

const KEYS = ['width', 'depth', 'height'];
const draftFrom = (room, unit) => Object.fromEntries(KEYS.map(key => [key, formatNumber(room[key], unit)]));

export default function RoomDimensions({ room, update }) {
  const { unit, setUnit } = useUnits();
  const [draft, setDraft] = useState(() => draftFrom(room, unit));
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  // Values typed in metres that look like feet, kept so they can be re-read as feet.
  const [feetCheck, setFeetCheck] = useState(null);
  // Compare in the units shown, so rounding (2.7 m shows as 8.9 ft) never counts as an edit.
  const unchanged = key => draft[key].trim() !== '' && Number(draft[key]) === Number(formatNumber(room[key], unit));
  const dirty = !KEYS.every(unchanged);
  const { min, max } = limitsIn(unit);

  function applyMetres(dimensions, displayUnit = unit) {
    update(dimensions);
    setDraft(draftFrom(dimensions, displayUnit));
    setErrors({});
    setMessage(`Room updated to ${formatSize(dimensions.width, dimensions.depth, displayUnit)}.`);
  }
  function apply(values) {
    const result = parseDimensions(values, unit);
    setErrors(result.errors);
    setFeetCheck(null);
    if (!result.dimensions) { setMessage('Check the highlighted measurements. The room has not changed.'); return; }
    // Fields left as shown keep their exact stored value instead of the rounded one.
    const dimensions = Object.fromEntries(KEYS.map(key => [key, unchanged(key) ? room[key] : result.dimensions[key]]));
    applyMetres(dimensions);
    if (unit === 'metric' && looksLikeFeet(dimensions)) setFeetCheck(dimensions);
  }
  function reinterpretAsFeet() {
    const { width, depth, height } = feetCheck;
    // Wall heights under 5 m were most likely already in metres.
    const asFeet = { width: toMetres(width, 'imperial'), depth: toMetres(depth, 'imperial'), height: height >= 5 ? toMetres(height, 'imperial') : height };
    if (Object.values(asFeet).some(value => value < 1 || value > 30)) { setFeetCheck(null); return; }
    setFeetCheck(null);
    setUnit('imperial');
    applyMetres(asFeet, 'imperial');
  }
  function switchUnit(next) {
    if (next === unit) return;
    // Convert what's typed so far, so switching units never changes the room.
    setDraft(Object.fromEntries(KEYS.map(key => {
      const number = Number(draft[key]);
      return [key, draft[key].trim() === '' || !Number.isFinite(number) ? draft[key] : formatNumber(toMetres(number, unit), next)];
    })));
    setErrors({});
    setMessage('');
    setFeetCheck(null);
    setUnit(next);
  }

  return <>
    <h3>Start with a room size</h3>
    <div className="room-presets">{roomPresets.map(preset => <button type="button" className="secondary" key={preset.id} aria-pressed={!dirty && KEYS.every(key => room[key] === preset[key])} onClick={() => { setFeetCheck(null); applyMetres({ width: preset.width, depth: preset.depth, height: preset.height }); }}><strong>{preset.name}</strong><small>{formatSize(preset.width, preset.depth, unit)}</small></button>)}</div>
    <form className="dimension-form" noValidate onSubmit={event => { event.preventDefault(); apply(draft); }}>
      <div className="dimension-form-heading">
        <h3>Or use your measurements</h3>
        <div className="unit-toggle" role="group" aria-label="Measurement units">
          {Object.values(UNITS).map(option => <button type="button" key={option.id} className="secondary" aria-pressed={unit === option.id} onClick={() => switchUnit(option.id)}>{option.name}</button>)}
        </div>
      </div>
      <p className="dimension-hint" id="dimension-hint">Enter {UNITS[unit].long}, from {min} to {max}. Width and length are the overall bounds; resizing scales the outline. Apply to update both views.</p>
      {[['width', 'Width'], ['depth', 'Length'], ['height', 'Wall height']].map(([key, label]) => <label key={key} htmlFor={`room-${key}`}>{label} ({UNITS[unit].short})<input id={`room-${key}`} type="number" inputMode="decimal" min={min} max={max} step="any" value={draft[key]} aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? `error-${key}` : 'dimension-hint'} onChange={event => { setDraft({ ...draft, [key]: event.target.value }); setErrors({ ...errors, [key]: undefined }); setMessage(''); setFeetCheck(null); }}/>{errors[key] && <span id={`error-${key}`} className="error">{errors[key]}</span>}</label>)}
      <button type="submit">Apply dimensions</button>
      {dirty && <small className="dimension-pending">Measurements have not been applied yet.</small>}
      <p role="status" className="dimension-message">{message}</p>
      {feetCheck && <div className="unit-check" role="status">
        <p>That's a very large room: {formatSize(feetCheck.width, feetCheck.depth, 'metric')}, or {formatArea(floorArea({ ...room, ...feetCheck }), 'metric')}. Did you measure in feet?</p>
        <button type="button" className="secondary" onClick={reinterpretAsFeet}>Use {formatNumber(feetCheck.width, 'metric')} × {formatNumber(feetCheck.depth, 'metric')} ft instead</button>
      </div>}
    </form>
    <RoomOutline key={`${room.id}/${room.width}/${room.depth}`} room={room} update={update}/>
    <div className="room-area"><span>Floor area</span><strong>{formatArea(floorArea(room), unit, 2)}</strong></div>
    <p className="notice">3d-room doesn't read sizes from your plan yet, so enter them here. Furniture keeps its size when you resize the room, so check the layout afterward.</p>
  </>;
}
