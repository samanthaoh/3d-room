import { resizeRoom } from '../room/resize.js';
import RoomOutline from './RoomOutline';
import { floorArea } from '../room/outline.js';
import { useEffect, useRef, useState } from 'react';
import { parseDimensions, roomPresets } from '../room/dimensions.js';
import { formatArea, formatNumber, formatSize, limitsIn, looksLikeFeet, toMetres, UNITS } from '../room/units.js';
import { useUnits } from './Units';

const KEYS = ['width', 'depth', 'height'];
const draftFrom = (room, unit) => Object.fromEntries(KEYS.map(key => [key, formatNumber(room[key], unit)]));

// How to take the three measurements, drawn on a small room seen from above.
function MeasureHelp({ unit }) {
  return <details className="measure-help">
    <summary>How to measure your room</summary>
    <div className="measure-help-body">
      <svg viewBox="0 0 216 128" role="img" aria-label="A room seen from above. Width runs from the left wall to the right wall. Length runs from the back wall to the front wall.">
        <rect x="34" y="12" width="132" height="92" fill="#f3ede3" stroke="#3a4640" strokeWidth="6"/>
        <path d="M37 58h126" stroke="#b5502f" strokeWidth="2"/><path d="M37 52v12M163 52v12" stroke="#b5502f" strokeWidth="2"/>
        <rect x="76" y="48" width="48" height="18" rx="9" fill="#fff"/><text x="100" y="61" textAnchor="middle" fontSize="11" fontWeight="700" fill="#b5502f">Width</text>
        <path d="M184 15v86" stroke="#3f5a36" strokeWidth="2"/><path d="M178 15h12M178 101h12" stroke="#3f5a36" strokeWidth="2"/>
        <text x="184" y="120" textAnchor="middle" fontSize="11" fontWeight="700" fill="#3f5a36">Length</text>
      </svg>
      <ol>
        <li><strong>Width:</strong> wall to wall, side to side.</li>
        <li><strong>Length:</strong> wall to wall, the other way.</li>
        <li><strong>Wall height:</strong> floor to ceiling. Most homes are {unit === 'imperial' ? '8 to 9 ft' : '2.4 to 2.7 m'}.</li>
      </ol>
      <p>Measure along the floor, from the face of one wall to the face of the other. For an L-shaped room, measure its biggest rectangle.</p>
    </div>
  </details>;
}

export default function RoomDimensions({ room, update }) {
  const { unit, setUnit } = useUnits();
  const [draft, setDraft] = useState(() => draftFrom(room, unit));
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  // Values typed in metres that look like feet, kept so they can be re-read as feet.
  const [feetCheck, setFeetCheck] = useState(null);
  const [applying, setApplying] = useState(false);
  const request = useRef(0);
  useEffect(() => () => { request.current += 1; }, []);
  // Compare in the units shown, so rounding (2.7 m shows as 8.9 ft) never counts as an edit.
  const unchanged = key => draft[key].trim() !== '' && Number(draft[key]) === Number(formatNumber(room[key], unit));
  const dirty = !KEYS.every(unchanged);
  const { min, max } = limitsIn(unit);

  async function applyMetres(dimensions, displayUnit = unit) {
    const current = ++request.current;
    let aspect = room.planWalls?.aspect ?? room.roomLabels?.find(label => label.aspect)?.aspect;
    try {
      if (room.referenceImage && !room.plan && !aspect && (dimensions.width !== room.width || dimensions.depth !== room.depth)) {
        setApplying(true);
        const image = new Image();
        image.src = room.referenceImage;
        await image.decode();
        aspect = image.naturalHeight / image.naturalWidth;
      }
      if (current !== request.current) return;
      update(resizeRoom(room, dimensions, aspect));
    } catch {
      if (current === request.current) setMessage('The floor plan could not be read. Try loading it again before resizing.');
      return;
    } finally {
      if (current === request.current) setApplying(false);
    }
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
    <div className="room-presets">{roomPresets.map(preset => <button type="button" className="secondary" disabled={applying} key={preset.id} aria-pressed={!dirty && KEYS.every(key => room[key] === preset[key])} onClick={() => { setFeetCheck(null); applyMetres({ width: preset.width, depth: preset.depth, height: preset.height }); }}><strong>{preset.name}</strong><small>{formatSize(preset.width, preset.depth, unit)}</small></button>)}</div>
    <form className="dimension-form" noValidate onSubmit={event => { event.preventDefault(); apply(draft); }}>
      <div className="dimension-form-heading">
        <h3>Or use your measurements</h3>
        <div className="unit-toggle" role="group" aria-label="Measurement units">
          {Object.values(UNITS).map(option => <button type="button" key={option.id} className="secondary" aria-pressed={unit === option.id} onClick={() => switchUnit(option.id)}>{option.name}</button>)}
        </div>
      </div>
      <MeasureHelp unit={unit}/>
      <p className="dimension-hint" id="dimension-hint">{unit === 'imperial' ? `Type feet, like 12.5, or feet and inches, like 12' 6".` : 'Type metres, like 3.8.'} From {min} to {max} {UNITS[unit].long}. For L or U shapes, width and length are the overall size.</p>
      {[['width', 'Width'], ['depth', 'Length'], ['height', 'Wall height']].map(([key, label]) => <label key={key} htmlFor={`room-${key}`}>{label} ({UNITS[unit].short})<input id={`room-${key}`} type="text" inputMode={unit === 'imperial' ? 'text' : 'decimal'} autoComplete="off" value={draft[key]} aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? `error-${key}` : 'dimension-hint'} onChange={event => { setDraft({ ...draft, [key]: event.target.value }); setErrors({ ...errors, [key]: undefined }); setMessage(''); setFeetCheck(null); }}/>{errors[key] && <span id={`error-${key}`} className="error">{errors[key]}</span>}</label>)}
      <button type="submit" disabled={applying}>{applying ? 'Resizing floor plan…' : 'Apply dimensions'}</button>
      {dirty && <small className="dimension-pending">Measurements have not been applied yet.</small>}
      <p role="status" className="dimension-message">{message}</p>
      {feetCheck && <div className="unit-check" role="status">
        <p>That's a very large room: {formatSize(feetCheck.width, feetCheck.depth, 'metric')}, or {formatArea(floorArea({ ...room, ...feetCheck }), 'metric')}. Did you measure in feet?</p>
        <button type="button" className="secondary" onClick={reinterpretAsFeet}>Use {formatNumber(feetCheck.width, 'metric')} × {formatNumber(feetCheck.depth, 'metric')} ft instead</button>
      </div>}
    </form>
    <RoomOutline key={`${room.id}/${room.width}/${room.depth}`} room={room} update={update}/>
    <div className="room-area"><span>Floor area</span><strong>{formatArea(floorArea(room), unit, 2)}</strong></div>
    <p className="notice">Have a floor plan? Choose <b>Floor plan</b> above. You measure one room and the whole home is sized for you. The floor plan and its walls resize with the room. Furniture keeps its real size, so check the layout afterward.</p>
  </>;
}
