import { useEffect, useRef, useState } from 'react';
import { estimateScale, outlineAroundWalls, outlineFromRoom, roomFromOutline, wallFootprint } from '../room/plan.js';
import { chooseScale, scaleFromRoomLabels } from '../room/printedSizes.js';
import { readRoomLabels } from '../room/readPlan.js';
import { detectWalls } from '../room/wallDetect.js';
import { formatArea, formatNumber, formatSize, limitsIn, parseLength, toMetres, UNITS } from '../room/units.js';
import { useUnits } from './Units';

// Step 1 with a floor plan. The plan sizes itself: its walls are found when it loads, its size
// is estimated from its doorways, and then the room sizes printed on it are read (in the
// browser) to make it exact when the plan is sharp enough. People see the dimensions and can
// type the home's width or square footage if they look off. The outline and the walls can be
// corrected by hand, tucked away under "Fix the outline or walls".
const MIN_METRES = 1;
// On real plans the box around the outer walls is about 1.2 times the listed floor area, since
// listings count living space and the box takes in walls, closets and notches.
const OUTLINE_PER_LISTED_AREA = 1.2;
const SQUARE_FEET = 0.09290304;
const MAX_METRES = 30;
const DETECT_SIDE = 1200;

const toPixels = ({ a, b, t }, size) => ({ a: [a[0] * size.width, a[1] * size.height], b: [b[0] * size.width, b[1] * size.height], thickness: t * size.width });
const points = corners => corners.map(({ x, y }) => `${x},${y}`).join(' ');
// Text typed with feet or inches marks, or with metric units, says which units people think in.
// A floor area as typed: 650, 650 sq ft, 60 m², 60 sqm. Square metres.
function parseArea(text, unit) {
  const value = String(text ?? '').trim().toLowerCase().replace(/,/g, '');
  const match = value.match(/^(\d+(?:\.\d+)?)\s*(sq\.?\s*ft|ft2|ft²|square feet|sqft|sq\.?\s*m|m2|m²|sqm|square met(?:re|er)s)?$/);
  if (!match) return null;
  const metric = match[2] ? /m/.test(match[2].replace(/met/, 'm')) && !/ft|feet/.test(match[2]) : unit === 'metric';
  const area = Number(match[1]) * (metric ? 1 : SQUARE_FEET);
  return area > 0 ? area : null;
}
const typedUnit = text => /['’′"”″]|\b(ft|feet|foot|in|inch|inches)\b/i.test(text) ? 'imperial' : /\d\s*(m|cm|mm|metres?|meters?)\s*$/i.test(text) ? 'metric' : null;

// Snap a wall to horizontal or vertical when it is within about 6° of it.
function straighten(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dy) <= Math.abs(dx) * 0.1) return { x: to.x, y: from.y };
  if (Math.abs(dx) <= Math.abs(dy) * 0.1) return { x: from.x, y: to.y };
  return to;
}

export default function PlanSetup({ room, update, onDone }) {
  const { unit, setUnit } = useUnits();
  const frame = useRef(null);
  const picture = useRef(null);
  const widthInput = useRef(null);
  const [size, setSize] = useState(null);
  const saved = outlineFromRoom(room, size?.width);
  // 'size' shows the home's dimensions; 'outline' and 'walls' are the hand corrections.
  const [mode, setMode] = useState('size');
  const [estimateTried, setEstimateTried] = useState(Boolean(room.plan));
  const [editing, setEditing] = useState(false);
  const [sizeBy, setSizeBy] = useState('width');
  const [widthDraft, setWidthDraft] = useState('');
  const [readingLabels, setReadingLabels] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState(null);
  const [heightDraft, setHeightDraft] = useState(() => formatNumber(room.height, unit));
  const [selected, setSelected] = useState(null);
  const [drawing, setDrawing] = useState(false);
  const [drawingFrom, setDrawingFrom] = useState(null);
  const [wallDraft, setWallDraft] = useState(null);
  const drag = useRef(null);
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
    setSelected(null);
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
  const outline = draft ?? saved?.outline;
  const handle = size ? Math.max(size.width, size.height) / 90 : 6;
  const reading = !size || room.planWalls === undefined || (!room.plan && !estimateTried);
  // Without an estimate, the only way forward is the home's width, so that field starts open.
  const needsWidth = !reading && !room.plan;
  const example = unit === 'imperial' ? `28' 6"` : '8.7 m';
  const areaExample = unit === 'imperial' ? '650 sq ft' : '60 m²';

  function toImage(event) {
    const rect = frame.current.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / rect.width * size.width, y: (event.clientY - rect.top) / rect.height * size.height };
  }
  function saveWalls(next) {
    update({ planWalls: { aspect: size.height / size.width, items: next } });
  }
  const fromPixels = ({ a, b, thickness }) => {
    const round = value => Math.round(value * 1e5) / 1e5;
    return { a: [round(a[0] / size.width), round(a[1] / size.height)], b: [round(b[0] / size.width), round(b[1] / size.height)], t: round(thickness / size.width) };
  };

  function canvasDown(event) {
    if (!size || mode !== 'walls') return;
    if (!drawing) { setSelected(null); return; }
    const point = toImage(event);
    if (!drawingFrom) { setDrawingFrom(point); return; }
    const end = straighten(drawingFrom, point);
    if (Math.hypot(end.x - drawingFrom.x, end.y - drawingFrom.y) < handle) return;
    const thicknesses = items.map(item => item.t).sort((p, q) => p - q);
    const thickness = (thicknesses[Math.floor(thicknesses.length / 2)] ?? 0.012) * size.width;
    saveWalls([...items, fromPixels({ a: [drawingFrom.x, drawingFrom.y], b: [end.x, end.y], thickness })]);
    setSelected(items.length);
    setDrawingFrom(null);
  }
  // The home's width or floor area, typed: the outline (or the walls, or the whole plan) is
  // scaled to match.
  function applyWidth(event) {
    event?.preventDefault();
    const box = saved?.outline ?? outlineAroundWalls(room.planWalls, size.width, size.height) ?? { left: 0, top: 0, right: size.width, bottom: size.height };
    let scale;
    if (sizeBy === 'area') {
      const area = parseArea(widthDraft, unit);
      if (!area) { setError(`Type your home’s floor area, like ${areaExample}.`); widthInput.current?.focus(); return; }
      scale = Math.sqrt(area * OUTLINE_PER_LISTED_AREA / ((box.right - box.left) * (box.bottom - box.top) * (saved?.metresPerPixelY / saved?.metresPerPixel || 1)));
    } else {
      const metres = parseLength(widthDraft, unit);
      if (!metres) { setError(`Type your home’s width, like ${example}.`); widthInput.current?.focus(); return; }
      scale = metres / (box.right - box.left);
    }
    if (!commit(box, scale, false, sizeBy)) return;
    const inUnit = sizeBy === 'width' ? typedUnit(widthDraft) : null;
    if (inUnit && inUnit !== unit) setUnit(inUnit);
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
  function commit(next, scale = metresPerPixel, estimated = Boolean(room.plan?.estimated), from = room.plan?.from) {
    const result = roomFromOutline({ imageWidth: size.width, imageHeight: size.height, metresPerPixel: scale, metresPerPixelY: scale * (saved?.metresPerPixelY / saved?.metresPerPixel || 1), outline: constrain(next, scale), estimated });
    if ([result.width, result.depth].some(value => value < MIN_METRES || value > MAX_METRES)) {
      setError(`That makes your home smaller than ${limitsIn(unit).min} or larger than ${limitsIn(unit).max} ${UNITS[unit].long} across. Check the width you typed.`);
      return false;
    }
    setError('');
    // A plan's own walls give the home its shape, so a typed L or U shape no longer applies.
    update({ width: result.width, depth: result.depth, plan: from ? { ...result.plan, from } : result.plan, outline: undefined });
    return true;
  }

  function startDrag(event, part) {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { part, start: toImage(event), from: outline, pointerId: event.pointerId };
  }
  function startWallDrag(event, index, end) {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { wall: index, end, pointerId: event.pointerId };
  }
  function moveDrag(event) {
    if (!size) return;
    if (drawingFrom) { setWallDraft(straighten(drawingFrom, toImage(event))); return; }
    const current = drag.current;
    if (!current || event.pointerId !== current.pointerId) return;
    const point = toImage(event);
    if (current.wall !== undefined) {
      const wall = walls[current.wall];
      const other = current.end === 'a' ? wall.b : wall.a;
      const moved = straighten({ x: other[0], y: other[1] }, point);
      setWallDraft({ index: current.wall, wall: { ...wall, [current.end]: [moved.x, moved.y] } });
      return;
    }
    const dx = point.x - current.start.x;
    const dy = point.y - current.start.y;
    const from = current.from;
    let next;
    if (current.part === 'body') {
      const width = from.right - from.left;
      const height = from.bottom - from.top;
      const left = Math.max(0, Math.min(from.left + dx, size.width - width));
      const top = Math.max(0, Math.min(from.top + dy, size.height - height));
      next = { left, top, right: left + width, bottom: top + height };
    } else {
      next = { ...from };
      if (current.part.includes('w')) next.left = from.left + dx;
      if (current.part.includes('e')) next.right = from.right + dx;
      if (current.part.includes('n')) next.top = from.top + dy;
      if (current.part.includes('s')) next.bottom = from.bottom + dy;
      next = constrain({ left: Math.min(next.left, next.right), top: Math.min(next.top, next.bottom), right: Math.max(next.left, next.right), bottom: Math.max(next.top, next.bottom) }, metresPerPixel);
    }
    setDraft(next);
  }
  function endDrag(event) {
    const current = drag.current;
    if (!current || event.pointerId !== current.pointerId) return;
    drag.current = null;
    if (current.wall !== undefined) {
      if (wallDraft?.wall) saveWalls(items.map((item, index) => index === wallDraft.index ? fromPixels(wallDraft.wall) : item));
      setWallDraft(null);
      return;
    }
    if (draft) commit(draft);
    setDraft(null);
  }
  // Arrow keys nudge a focused corner (or the whole outline) by 1% of the plan; Shift by 5%.
  function nudge(event, part) {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!step || !outline) return;
    event.preventDefault();
    const amount = (event.shiftKey ? 0.05 : 0.01) * Math.max(size.width, size.height);
    const [dx, dy] = step.map(value => value * amount);
    const next = { ...outline };
    if (part === 'body') { next.left += dx; next.right += dx; next.top += dy; next.bottom += dy; }
    if (part.includes('w')) next.left += dx;
    if (part.includes('e')) next.right += dx;
    if (part.includes('n')) next.top += dy;
    if (part.includes('s')) next.bottom += dy;
    commit(next);
  }
  function deleteSelected() {
    if (selected === null) return;
    saveWalls(items.filter((_, index) => index !== selected));
    setSelected(null);
  }
  function applyHeight() {
    const metres = toMetres(Number(heightDraft), unit);
    if (!(metres >= MIN_METRES && metres <= MAX_METRES)) { setError(`Ceiling height must be between ${limitsIn(unit).min} and ${limitsIn(unit).max} ${UNITS[unit].long}.`); return; }
    setError('');
    if (Math.abs(metres - room.height) > 0.0005 && Number(heightDraft) !== Number(formatNumber(room.height, unit))) update({ height: metres });
  }
  function chooseMode(next) {
    setMode(next);
    setError('');
    setSelected(null);
    setDrawing(false);
    setDrawingFrom(null);
    setWallDraft(null);
  }

  const widthM = outline && metresPerPixel ? (outline.right - outline.left) * metresPerPixel : room.width;
  const depthM = outline && metresPerPixel ? (outline.bottom - outline.top) * (saved?.metresPerPixelY ?? metresPerPixel) : room.depth;
  const area = widthM * depthM;
  const corners = outline ? [['nw', outline.left, outline.top], ['ne', outline.right, outline.top], ['se', outline.right, outline.bottom], ['sw', outline.left, outline.bottom]] : [];
  const cornerNames = { nw: 'back-left', ne: 'back-right', se: 'front-right', sw: 'front-left' };
  const shownWalls = walls.map((wall, index) => wallDraft?.index === index ? wallDraft.wall : wall);
  const wallsFound = room.planWalls === undefined ? 'Finding the walls…' : items.length ? `${items.length} ${items.length === 1 ? 'wall' : 'walls'} on the plan.` : 'No walls found. Draw them, or the room keeps four plain walls.';
  const prompt = mode === 'outline' ? 'Drag the corners onto your home’s outside walls'
    : mode === 'walls' ? (drawing ? (drawingFrom ? 'Click where the wall ends' : 'Click where the new wall starts') : 'Click a wall to select it')
    : null;
  const sizedFrom = {
    dimensions: 'Set from your room width and length.',
    labels: 'Read from the room sizes printed on your plan.',
    estimate: 'Estimated from your plan’s doorways.',
    width: 'Set from the width you entered.',
    area: 'Set from the floor area you entered.',
  };
  const widthForm = <form className="width-form" onSubmit={applyWidth} noValidate>
    <div className="size-by" role="group" aria-label="Size your home by">
      {[['width', 'Width'], ['area', 'Square footage']].map(([id, label]) => <button type="button" key={id} aria-pressed={sizeBy === id} onClick={() => { setSizeBy(id); setWidthDraft(''); setError(''); widthInput.current?.focus(); }}>{label}</button>)}
    </div>
    <label htmlFor="home-width">{sizeBy === 'area' ? 'Your home’s floor area, from the listing or lease' : 'Your home’s width, left to right'}</label>
    <div>
      <input id="home-width" ref={widthInput} type="text" autoComplete="off" value={widthDraft} placeholder={sizeBy === 'area' ? areaExample : example} onChange={event => { setWidthDraft(event.target.value); setError(''); }}/>
      <button type="submit">Apply</button>
    </div>
    {!needsWidth && <button type="button" className="text-button inline" onClick={() => { setEditing(false); setError(''); }}>Cancel</button>}
  </form>;

  return <div className="plan-setup">
    <div className={`plan-canvas is-${mode}${drawing ? ' is-drawing' : ''}`}>
      {prompt && <p className="plan-prompt" aria-hidden="true">{prompt}</p>}
      <div className="plan-frame" ref={frame} style={size ? { '--plan-aspect': size.height / size.width } : undefined}>
        <img ref={picture} src={room.referenceImage} alt={`Uploaded floor plan: ${room.source}`} draggable="false" onLoad={event => setSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}/>
        {size && <svg viewBox={`0 0 ${size.width} ${size.height}`} preserveAspectRatio="none" onPointerDown={canvasDown} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}>
          <g className={`found-walls${mode === 'walls' ? ' is-editing' : ''}`} role={mode === 'walls' ? 'group' : undefined} aria-label={mode === 'walls' ? 'Walls on the plan' : undefined} aria-hidden={mode === 'walls' ? undefined : 'true'}>
            {shownWalls.map((wall, index) => <polygon key={index} points={points(wallFootprint(wall))} className={selected === index ? 'is-selected' : undefined} tabIndex={mode === 'walls' && !drawing ? 0 : undefined} aria-label={mode === 'walls' ? `Wall ${index + 1}` : undefined}
              onPointerDown={mode === 'walls' && !drawing ? event => { event.stopPropagation(); setSelected(index); } : undefined}
              onKeyDown={mode === 'walls' ? event => { if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); saveWalls(items.filter((_, other) => other !== index)); setSelected(null); } else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelected(index); } } : undefined}/>)}
            {mode === 'walls' && selected !== null && shownWalls[selected] && ['a', 'b'].map(end => <circle key={end} cx={shownWalls[selected][end][0]} cy={shownWalls[selected][end][1]} r={handle} className="wall-end" onPointerDown={event => startWallDrag(event, selected, end)}/>)}
            {drawingFrom && wallDraft && !wallDraft.wall && <line x1={drawingFrom.x} y1={drawingFrom.y} x2={wallDraft.x} y2={wallDraft.y} className="wall-preview" strokeWidth={handle * 0.8}/>}
          </g>
          {mode !== 'walls' && outline && <g className={`outline${mode === 'size' ? ' is-static' : ''}`} role={mode === 'outline' ? 'group' : undefined} aria-label={mode === 'outline' ? 'Room outline' : undefined} aria-hidden={mode === 'outline' ? undefined : 'true'}>
            <rect x={outline.left} y={outline.top} width={outline.right - outline.left} height={outline.bottom - outline.top} strokeWidth={handle / 3} tabIndex={mode === 'outline' ? 0 : undefined} aria-label={mode === 'outline' ? 'Move the outline with arrow keys' : undefined} onPointerDown={mode === 'outline' ? event => startDrag(event, 'body') : undefined} onKeyDown={mode === 'outline' ? event => nudge(event, 'body') : undefined}/>
            {mode === 'outline' && corners.map(([part, x, y]) => <circle key={part} cx={x} cy={y} r={handle} strokeWidth={handle / 3} tabIndex="0" aria-label={`Move the ${cornerNames[part]} corner with arrow keys`} onPointerDown={event => startDrag(event, part)} onKeyDown={event => nudge(event, part)}/>)}
          </g>}
        </svg>}
      </div>
      {mode !== 'walls' && outline && <p className="plan-legend" aria-hidden="true"><span className="legend-outline"/>Your home’s outline</p>}
    </div>

    <aside className="plan-guide" aria-labelledby="plan-guide-title">
      {mode === 'size' && <>
        <div className="guide-top">
          <h2 id="plan-guide-title">Your home</h2>
          <div className="unit-toggle" role="group" aria-label="Measurement units">
            {[UNITS.imperial, UNITS.metric].map(option => <button type="button" key={option.id} className="secondary" aria-pressed={unit === option.id} onClick={() => setUnit(option.id)}>{option.name}</button>)}
          </div>
        </div>
        {reading
          ? <p className="plan-reading" role="status"><span className="spinner" aria-hidden="true"/>Reading your plan…</p>
          : room.plan
            ? <div className="size-result" role="status">
              <span>{room.plan.estimated ? 'Estimated size' : 'Size'}</span>
              <p className="outline-size"><strong>{formatSize(widthM, depthM, unit)}</strong><span>{formatArea(area, unit)}</span></p>
              <small>{readingLabels && room.plan.estimated ? 'Checking the room sizes printed on your plan…' : sizedFrom[room.plan.from] ?? (room.plan.estimated ? sizedFrom.estimate : sizedFrom.width)}</small>
            </div>
            : <p className="guide-lead" role="status">We couldn’t work out this plan’s size on its own. Type your home’s width or square footage and we’ll size the rest.</p>}
        {!reading && (needsWidth || editing
          ? widthForm
          : <button type="button" className="text-button inline size-off" onClick={() => { setEditing(true); requestAnimationFrame(() => widthInput.current?.focus()); }}>Size looks off? Enter the width or square footage</button>)}
        {error && <p role="alert" className="error">{error}</p>}
        {onDone && <button type="button" className="guide-primary" disabled={reading} onClick={onDone}>Continue to furnish</button>}
        {!reading && <details className="guide-help">
          <summary>Fix the outline or walls</summary>
          <p className="walls-status">{wallsFound}</p>
          <div className="wall-tools">
            <button type="button" className="secondary" disabled={!outline} onClick={() => chooseMode('outline')}>Adjust the outline</button>
            <button type="button" className="secondary" onClick={() => chooseMode('walls')}>Edit walls</button>
          </div>
        </details>}
      </>}

      {mode === 'outline' && <>
        <h2 id="plan-guide-title">Adjust the outline</h2>
        <p className="guide-lead">Drag the white corners onto your home’s outside walls. Drag inside the box to move it. You can also use the arrow keys.</p>
        <div className="size-result" role="status"><span>Your home</span><p className="outline-size"><strong>{formatSize(widthM, depthM, unit)}</strong><span>{formatArea(area, unit)}</span></p></div>
        {error && <p role="alert" className="error">{error}</p>}
        <button type="button" className="guide-primary" onClick={() => chooseMode('size')}>Done</button>
      </>}

      {mode === 'walls' && <>
        <h2 id="plan-guide-title">Edit walls</h2>
        <p className="walls-status" role="status">{wallsFound}</p>
        <p className="guide-lead">{drawing ? 'Click where the new wall starts, then where it ends.' : 'Click a wall to select it. Drag its white ends to change it, or delete it.'}</p>
        <div className="wall-tools">
          <button type="button" className="secondary" aria-pressed={drawing} onClick={() => { setDrawing(value => !value); setDrawingFrom(null); setWallDraft(null); setSelected(null); }}>Draw a wall</button>
          <button type="button" className="secondary" disabled={selected === null} onClick={deleteSelected}>Delete wall</button>
          <button type="button" className="secondary" onClick={findWalls}>Find walls again</button>
        </div>
        <button type="button" className="guide-primary" onClick={() => chooseMode('size')}>Done</button>
      </>}

      <form className="height-form" onSubmit={event => { event.preventDefault(); applyHeight(); }} noValidate>
        <label htmlFor="plan-wall-height">Ceiling height ({UNITS[unit].short})</label>
        <input id="plan-wall-height" type="number" inputMode="decimal" step="any" value={heightDraft} onChange={event => setHeightDraft(event.target.value)} onBlur={applyHeight}/>
      </form>
    </aside>
  </div>;
}
