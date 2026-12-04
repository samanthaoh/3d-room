import { useEffect, useRef, useState } from 'react';
import { estimateScale, outlineAroundWalls, outlineFromRoom, roomFromOutline, wallFootprint } from '../room/plan.js';
import { chooseScale, scaleFromRoomLabels } from '../room/printedSizes.js';
import { readRoomLabels } from '../room/readPlan.js';
import { detectWalls } from '../room/wallDetect.js';
import { formatArea, formatNumber, formatSize, limitsIn, toMetres, UNITS } from '../room/units.js';
import { useUnits } from './Units';

// Step 1 with a floor plan. The plan sizes itself: its walls are found when it loads, its size
// is estimated from its doorways, and then the room sizes printed on it are read (in the
// browser) to make it exact when the plan is sharp enough. People see the dimensions and can
// type the home's square footage if they look off.
const MIN_METRES = 1;
// On real plans the box around the outer walls is about 1.2 times the listed floor area, since
// listings count living space and the box takes in walls, closets and notches.
const OUTLINE_PER_LISTED_AREA = 1.2;
const SQUARE_FEET = 0.09290304;
const MAX_METRES = 30;
const DETECT_SIDE = 1200;

const toPixels = ({ a, b, t }, size) => ({ a: [a[0] * size.width, a[1] * size.height], b: [b[0] * size.width, b[1] * size.height], thickness: t * size.width });
const points = corners => corners.map(({ x, y }) => `${x},${y}`).join(' ');
// A floor area as typed: 650, 650 sq ft, 60 m², 60 sqm. Square metres.
function parseArea(text, unit) {
  const value = String(text ?? '').trim().toLowerCase().replace(/,/g, '');
  const match = value.match(/^(\d+(?:\.\d+)?)\s*(sq\.?\s*ft|ft2|ft²|square feet|sqft|sq\.?\s*m|m2|m²|sqm|square met(?:re|er)s)?$/);
  if (!match) return null;
  const metric = match[2] ? /m/.test(match[2].replace(/met/, 'm')) && !/ft|feet/.test(match[2]) : unit === 'metric';
  const area = Number(match[1]) * (metric ? 1 : SQUARE_FEET);
  return area > 0 ? area : null;
}

export default function PlanSetup({ room, update, onDone }) {
  const { unit, setUnit } = useUnits();
  const picture = useRef(null);
  const widthInput = useRef(null);
  const [size, setSize] = useState(null);
  const saved = outlineFromRoom(room, size?.width);
  const [estimateTried, setEstimateTried] = useState(Boolean(room.plan));
  const [editing, setEditing] = useState(false);
  const [widthDraft, setWidthDraft] = useState('');
  const [readingLabels, setReadingLabels] = useState(false);
  const [error, setError] = useState('');
  const [heightDraft, setHeightDraft] = useState(() => formatNumber(room.height, unit));
  useEffect(() => setHeightDraft(formatNumber(room.height, unit)), [room.height, unit]);

  // Find the walls once per plan.
  function findWalls() {
    const image = picture.current;
    if (!image || !size) return;
    const scale = Math.min(1, DETECT_SIDE / Math.max(size.width, size.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(size.width * scale));
    canvas.height = Math.max(1, Math.round(size.height * scale));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    update({ planWalls: { aspect: size.height / size.width, items: detectWalls(context.getImageData(0, 0, canvas.width, canvas.height)) } });
  }
  useEffect(() => {
    if (!size || room.planWalls !== undefined) return;
    const timer = setTimeout(findWalls, 0);
    return () => clearTimeout(timer);
  }, [size, room.planWalls]);
  // Once the walls are in, work out the plan's real size from its doorways and walls.
  const estimatedFor = useRef(null);
  useEffect(() => {
    if (!size || !room.planWalls || room.plan || estimatedFor.current === room.referenceImage) return;
    estimatedFor.current = room.referenceImage;
    const scale = estimateScale(room.planWalls, size.width, size.height);
    const around = outlineAroundWalls(room.planWalls, size.width, size.height);
    if (scale && around) commit(around, scale, true, 'estimate');
    setEstimateTried(true);
  }, [size, room.planWalls, room.plan]);
  // Then read the room sizes printed on the plan. When they hold up, they set the exact size;
  // a size someone typed in the meantime is never replaced.
  const latest = useRef(room);
  latest.current = room;
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);
  const readFor = useRef(null);
  useEffect(() => {
    if (!size || !room.planWalls?.items?.length || readFor.current === room.referenceImage) return;
    if (room.plan && !room.plan.estimated) return;
    readFor.current = room.referenceImage;
    setReadingLabels(true);
    readRoomLabels(room.referenceImage).then(labels => {
      const current = latest.current;
      if (!mounted.current || current.referenceImage !== readFor.current || (current.plan && !current.plan.estimated)) return;
      const pixelWalls = current.planWalls.items.map(item => toPixels(item, size));
      const estimate = estimateScale(current.planWalls, size.width, size.height);
      const choice = chooseScale(scaleFromRoomLabels(labels, pixelWalls, { prior: estimate }), estimate);
      if (choice?.from !== 'labels') return;
      const box = outlineFromRoom(current, size.width)?.outline ?? outlineAroundWalls(current.planWalls, size.width, size.height);
      if (box) commit(box, choice.metresPerPixel, false, 'labels');
    }).catch(() => { /* The estimate stays; reading is a bonus. */ }).finally(() => { if (mounted.current) setReadingLabels(false); });
  }, [size, room.planWalls]);

  const items = room.planWalls?.items ?? [];
  const walls = size ? items.map(item => toPixels(item, size)) : [];
  const metresPerPixel = saved?.metresPerPixel;
  const outline = saved?.outline;
  const handle = size ? Math.max(size.width, size.height) / 90 : 6;
  const reading = !size || room.planWalls === undefined || (!room.plan && !estimateTried);
  // Without an estimate, the only way forward is the home’s square footage, so that field starts open.
  const needsWidth = !reading && !room.plan;
  const areaExample = unit === 'imperial' ? '650 sq ft' : '60 m²';
  const areaWords = unit === 'imperial' ? 'square footage' : 'floor area';

  // The home's square footage, typed: the outline (or the walls, or the whole plan) is scaled
  // to match.
  function applyWidth(event) {
    event?.preventDefault();
    const box = saved?.outline ?? outlineAroundWalls(room.planWalls, size.width, size.height) ?? { left: 0, top: 0, right: size.width, bottom: size.height };
    const area = parseArea(widthDraft, unit);
    if (!area) { setError(`Type your home’s ${areaWords}, like ${areaExample}.`); widthInput.current?.focus(); return; }
    const scale = Math.sqrt(area * OUTLINE_PER_LISTED_AREA / ((box.right - box.left) * (box.bottom - box.top) * (saved?.metresPerPixelY / saved?.metresPerPixel || 1)));
    if (!commit(box, scale, false, 'area')) return;
    setEditing(false);
    setWidthDraft('');
  }
  // Keep the outline between 1 and 30 metres on each side, and on the plan.
  function constrain(next, scale) {
    const min = MIN_METRES / scale;
    const max = MAX_METRES / scale;
    const scaleY = scale * (saved?.metresPerPixelY / saved?.metresPerPixel || 1);
    const minY = MIN_METRES / scaleY, maxY = MAX_METRES / scaleY;
    const left = Math.max(0, Math.min(next.left, size.width - min));
    const top = Math.max(0, Math.min(next.top, size.height - minY));
    const right = Math.min(size.width, Math.max(next.right, left + min), left + max);
    const bottom = Math.min(size.height, Math.max(next.bottom, top + minY), top + maxY);
    return { left, top, right, bottom };
  }
  // `from` says where the size came from: 'estimate', 'labels', 'width' or 'area'.
  function commit(next, scale, estimated, from) {
    const result = roomFromOutline({ imageWidth: size.width, imageHeight: size.height, metresPerPixel: scale, metresPerPixelY: scale * (saved?.metresPerPixelY / saved?.metresPerPixel || 1), outline: constrain(next, scale), estimated });
    if ([result.width, result.depth].some(value => value < MIN_METRES || value > MAX_METRES)) {
      setError(`That makes your home smaller than ${limitsIn(unit).min} or larger than ${limitsIn(unit).max} ${UNITS[unit].long} across. Check the ${areaWords} you typed.`);
      return false;
    }
    setError('');
    // A plan's own walls give the home its shape, so a typed L or U shape no longer applies.
    update({ width: result.width, depth: result.depth, plan: from ? { ...result.plan, from } : result.plan, outline: undefined });
    return true;
  }

  function applyHeight() {
    const metres = toMetres(Number(heightDraft), unit);
    if (!(metres >= MIN_METRES && metres <= MAX_METRES)) { setError(`Ceiling height must be between ${limitsIn(unit).min} and ${limitsIn(unit).max} ${UNITS[unit].long}.`); return; }
    setError('');
    if (Math.abs(metres - room.height) > 0.0005 && Number(heightDraft) !== Number(formatNumber(room.height, unit))) update({ height: metres });
  }
  const widthM = outline && metresPerPixel ? (outline.right - outline.left) * metresPerPixel : room.width;
  const depthM = outline && metresPerPixel ? (outline.bottom - outline.top) * (saved?.metresPerPixelY ?? metresPerPixel) : room.depth;
  const area = widthM * depthM;
  const sizedFrom = {
    dimensions: 'From the size you entered',
    labels: 'From room sizes printed on the plan',
    estimate: 'Estimated from the plan',
    width: 'From the width you entered',
    area: `From the ${areaWords} you entered`,
  };
  const widthForm = <form className="width-form" onSubmit={applyWidth} noValidate>
    <label htmlFor="home-width">{unit === 'imperial' ? 'Square footage' : 'Floor area'}, from the listing</label>
    <div>
      <input id="home-width" ref={widthInput} type="text" autoComplete="off" value={widthDraft} placeholder={areaExample} onChange={event => { setWidthDraft(event.target.value); setError(''); }}/>
      <button type="submit">Apply</button>
    </div>
    {!needsWidth && <button type="button" className="text-button inline" onClick={() => { setEditing(false); setError(''); }}>Cancel</button>}
  </form>;

  return <div className="plan-setup">
    <div className="plan-canvas">
      <div className="plan-frame" style={size ? { '--plan-aspect': size.height / size.width } : undefined}>
        <img ref={picture} src={room.referenceImage} alt={`Uploaded floor plan: ${room.source}`} draggable="false" onLoad={event => setSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}/>
        {size && <svg viewBox={`0 0 ${size.width} ${size.height}`} preserveAspectRatio="none" aria-hidden="true">
          <g className="found-walls">{walls.map((wall, index) => <polygon key={index} points={points(wallFootprint(wall))}/>)}</g>
          {outline && <g className="outline is-static"><rect x={outline.left} y={outline.top} width={outline.right - outline.left} height={outline.bottom - outline.top} strokeWidth={handle / 3}/></g>}
        </svg>}
      </div>
      {outline && <p className="plan-legend" aria-hidden="true"><span className="legend-outline"/>Your home’s outline</p>}
    </div>

    <aside className="plan-guide" aria-labelledby="plan-guide-title">
        <div className="guide-top">
          <h2 id="plan-guide-title">Home size</h2>
          <div className="unit-toggle" role="group" aria-label="Measurement units">
            {[UNITS.imperial, UNITS.metric].map(option => <button type="button" key={option.id} className="secondary" aria-pressed={unit === option.id} onClick={() => setUnit(option.id)}>{option.name}</button>)}
          </div>
        </div>
        {reading
          ? <p className="plan-reading" role="status"><span className="spinner" aria-hidden="true"/>Reading your plan…</p>
          : room.plan
            ? <div className="size-result" role="status">
              <p className="outline-size"><strong>{formatSize(widthM, depthM, unit)}</strong></p>
              <small>{formatArea(area, unit)} · {readingLabels && room.plan.estimated ? 'Checking room sizes on the plan…' : sizedFrom[room.plan.from] ?? (room.plan.estimated ? sizedFrom.estimate : sizedFrom.width)}</small>
            </div>
            : <p className="guide-lead" role="status">We couldn’t size this plan automatically. Enter its {areaWords}.</p>}
        {!reading && (needsWidth || editing
          ? widthForm
          : <button type="button" className="text-button size-off" onClick={() => { setEditing(true); requestAnimationFrame(() => widthInput.current?.focus()); }}>Edit {areaWords}</button>)}
        {error && <p role="alert" className="error">{error}</p>}
        <form className="height-form" onSubmit={event => { event.preventDefault(); applyHeight(); }} noValidate>
          <label htmlFor="plan-wall-height">Ceiling height<span className="sr-only"> ({UNITS[unit].long})</span></label>
          <span className="height-input"><input id="plan-wall-height" type="number" inputMode="decimal" step="any" value={heightDraft} onChange={event => setHeightDraft(event.target.value)} onBlur={applyHeight}/><span aria-hidden="true">{UNITS[unit].short}</span></span>
        </form>
        {onDone && <button type="button" className="guide-primary" disabled={reading} onClick={onDone}>Continue to furnish</button>}
    </aside>
  </div>;
}
