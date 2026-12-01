import { useId, useMemo, useState } from 'react';
import { dimensionKeys, getFurniture, validFurnitureDimension, MIN_FURNITURE_DIMENSION } from '../room/furniture.js';
import { canPlaceFurniture, findOpenSpot } from '../room/placement.js';
import { formatNumber, METRES_PER_FOOT, toUnit, UNITS } from '../room/units.js';
import { useUnits } from './Units';

const labels = { width: 'Width', depth: 'Depth', height: 'Height' };
const draftFrom = (value, unit) => Object.fromEntries(dimensionKeys.map(key => [key, formatNumber(value[key], unit)]));

export default function ObjectDimensions({ value, type, room, adding = false, onApply }) {
  const { unit, setUnit } = useUnits();
  const id = useId();
  const [draft, setDraft] = useState(() => draftFrom(value, unit));
  const [draftUnit, setDraftUnit] = useState(unit);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [reset, setReset] = useState(false);
  const base = reset ? getFurniture(type) : value;
  if (draftUnit !== unit) {
    setDraft(Object.fromEntries(dimensionKeys.map(key => [key, draft[key].trim() === '' ? '' : Number(draft[key]) === Number(formatNumber(base[key], draftUnit)) ? formatNumber(base[key], unit) : String(toUnit(Number(draft[key]) * (draftUnit === 'imperial' ? METRES_PER_FOOT : 1), unit))])));
    setDraftUnit(unit);
  }
  const dimensions = Object.fromEntries(dimensionKeys.map(key => {
    const unchanged = Number(draft[key]) === Number(formatNumber(base[key], unit));
    return [key, draft[key].trim() === '' ? NaN : unchanged ? base[key] : Number(draft[key]) * (unit === 'imperial' ? METRES_PER_FOOT : 1)];
  }));
  const valid = dimensionKeys.every(key => validFurnitureDimension(dimensions[key]));
  const { width, depth, height } = dimensions;
  const fits = useMemo(() => !adding || (valid && canPlaceFurniture(room, type, { width, depth, height })), [adding, valid, room, type, width, depth, height]);
  const open = useMemo(() => !adding || (fits && findOpenSpot(room, type, { width, depth, height })), [adding, fits, room, type, width, depth, height]);
  function submit(event) {
    event.preventDefault();
    const nextErrors = Object.fromEntries(dimensionKeys.filter(key => !validFurnitureDimension(dimensions[key])).map(key => [key, `Enter ${formatNumber(MIN_FURNITURE_DIMENSION, unit)}–${formatNumber(30, unit)} ${UNITS[unit].short}.`]));
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length || !fits) return;
    if (onApply(dimensions, Boolean(open)) === false) { setMessage('This size crosses a wall or room boundary. Move the piece or reduce its dimensions.'); return; }
    setMessage(adding ? '' : 'Object dimensions updated.');
  }
  return <form className="object-dimensions" onSubmit={submit} noValidate aria-label={adding ? 'New object dimensions' : 'Selected object dimensions'}>
    <div className="dimension-form-heading"><h3>{adding ? '2. Set the size' : 'Object dimensions'}</h3><div className="unit-toggle" role="group" aria-label="Object measurement units">{Object.values(UNITS).map(option => <button type="button" className="secondary" key={option.id} aria-pressed={unit === option.id} onClick={() => setUnit(option.id)}>{option.name}</button>)}</div></div>
    <div className="object-size-fields">{dimensionKeys.map(key => <label key={key} htmlFor={`${id}-${key}`}>{labels[key]} ({UNITS[unit].short})<input id={`${id}-${key}`} aria-label={`${adding ? 'New' : 'Selected'} object ${labels[key].toLowerCase()} (${UNITS[unit].short})`} type="number" step="any" min={toUnit(0.05, unit)} max={toUnit(30, unit)} value={draft[key]} aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? `${id}-${key}-error` : undefined} onChange={event => { setDraft({ ...draft, [key]: event.target.value }); setErrors({ ...errors, [key]: undefined }); setMessage(''); }}/>{errors[key] && <span id={`${id}-${key}-error`} className="error">{errors[key]}</span>}</label>)}</div>
    <button type="button" className="text-button default-size" onClick={() => { setDraft(draftFrom(getFurniture(type), unit)); setReset(true); setErrors({}); setMessage('Default size entered. Apply or add to use it.'); }}>Use default size</button>
    {adding && <p className={`object-fit ${fits && open ? 'fits' : ''}`} role="status">{!valid ? 'Enter all three dimensions to check the fit.' : !fits ? 'This size does not fit. Reduce its dimensions or choose another object.' : !open ? 'No clear spot remains. Adding will overlap another object; you can move it afterward.' : 'Fits your room. We’ll place it in an open spot.'}</p>}
    <button type="submit" disabled={adding && valid && !fits}>{adding ? `+ Add ${getFurniture(type).name.toLowerCase()} to room` : 'Apply object dimensions'}</button>
    {message && <p className="dimension-message" role="status">{message}</p>}
  </form>;
}
