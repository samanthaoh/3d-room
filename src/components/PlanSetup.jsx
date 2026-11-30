import { useEffect, useRef, useState } from 'react';
import { defaultOutline, estimateScale, measureAcross, nearestWall, outlineAroundWalls, outlineFromRoom, roomFromOutline, wallFootprint } from '../room/plan.js';
import { detectWalls } from '../room/wallDetect.js';
import { formatArea, formatLength, formatNumber, formatSize, limitsIn, parseLength, toMetres, UNITS } from '../room/units.js';
import { useUnits } from './Units';

// Step 1 with a floor plan, as a short guided flow:
//   1. Measure one room: click the walls at both ends of a room's longer side, then type its
//      real length (printed on the plan, or measured at home). Clicks snap to the walls' inside faces.
//   2. Check it: the whole home's size, with links to adjust the outline or the walls.
// The walls are found automatically when the plan loads, and an estimate from its doors and
// walls gives a starting size until people confirm it.
const MIN_METRES = 1;
const MAX_METRES = 30;
const DETECT_SIDE = 1200;
// Homes under about 28 m² (300 sq ft) are usually one room measured as if it were the whole home.
const SMALL_HOME = 28;
const LARGE_HOME = 560;

const toPixels = ({ a, b, t }, size) => ({ a: [a[0] * size.width, a[1] * size.height], b: [b[0] * size.width, b[1] * size.height], thickness: t * size.width });
const points = corners => corners.map(({ x, y }) => `${x},${y}`).join(' ');
// Text typed with feet or inches marks, or with metric units, says which units people think in.
const typedUnit = text => /['’′"”″]|\b(ft|feet|foot|in|inch|inches)\b/i.test(text) ? 'imperial' : /\d\s*(m|cm|mm|metres?|meters?)\s*$/i.test(text) ? 'metric' : null;

// Snap a wall to horizontal or vertical when it is within about 6° of it.
function straighten(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dy) <= Math.abs(dx) * 0.1) return { x: to.x, y: from.y };
  if (Math.abs(dx) <= Math.abs(dy) * 0.1) return { x: from.x, y: to.y };
  return to;
}

// What to click and type, drawn as a small room. Printed sizes show the label to read; measured
// ones show a tape measure run wall to wall.
function MeasureExample({ unit, source }) {
  const long = unit === 'imperial' ? `14' 8"` : '4.47 m';
  const short = unit === 'imperial' ? `9' 1"` : '2.77 m';
  const printed = source === 'printed';
  const label = printed
    ? `Example: a bedroom labeled ${long} by ${short}. Click its left wall, then its right wall, and type ${long}.`
    : `Example: measure a room from wall to wall along the floor, then click those two walls on the plan.`;
  return <figure className="measure-example">
    <svg viewBox="0 0 280 150" role="img" aria-label={label}>
      <rect x="18" y="14" width="244" height="104" rx="2" fill="#f3ede3" stroke="#3a4640" strokeWidth="8"/>
      {printed
        ? <>
          <text x="140" y="50" textAnchor="middle" fontSize="13" fontWeight="600" fill="#26332d">Bedroom</text>
          <text x="140" y="69" textAnchor="middle" fontSize="12" fill="#5f665c"><tspan fill="#b5502f" fontWeight="700">{long}</tspan> × {short}</text>
        </>
        : <text x="140" y="56" textAnchor="middle" fontSize="12" fill="#5f665c">Tape measure, along the floor</text>}
      <line x1="22" y1="94" x2="258" y2="94" stroke="#b5502f" strokeWidth="2.5"/>
      <path d="M22 87v14M258 87v14" stroke="#b5502f" strokeWidth="2.5"/>
      {[[22, '1'], [258, '2']].map(([x, text]) => <g key={text}>
        <circle cx={x} cy="94" r="9" fill="#b5502f" stroke="#fff" strokeWidth="2"/>
        <text x={x} y="98" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff">{text}</text>
      </g>)}
      <rect x="112" y="128" width="56" height="18" rx="9" fill="#fff" stroke="#e0d6c8"/>
      <text x="140" y="141" textAnchor="middle" fontSize="11" fontWeight="700" fill="#b5502f">{printed ? long : '?'}</text>
    </svg>
    <figcaption>{printed ? <>Click wall <b>1</b>, then wall <b>2</b>. Type the bigger number: <b>{long}</b>.</> : <>Measure wall to wall, then click those same walls: <b>1</b>, then <b>2</b>.</>}</figcaption>
  </figure>;
}

// A dimension line's length, written in a small pill on the line so it reads on any plan.
function LineLabel({ from, to, text, size }) {
  const x = (from.x + to.x) / 2;
  const y = (from.y + to.y) / 2;
  const width = text.length * size * 0.62 + size * 1.2;
  const height = size * 1.7;
  return <g className="line-label">
    <rect x={x - width / 2} y={y - height / 2} width={width} height={height} rx={height / 2}/>
    <text x={x} y={y + size * 0.36} fontSize={size} textAnchor="middle">{text}</text>
  </g>;
}

export default function PlanSetup({ room, update, onDone }) {
  const { unit, setUnit } = useUnits();
  const frame = useRef(null);
  const picture = useRef(null);
  const lengthInput = useRef(null);
  const [size, setSize] = useState(null);
  const saved = outlineFromRoom(room, size?.width);
  // Plans that aren't confirmed yet open on "Measure one room"; confirmed ones on "Check".
  const [mode, setMode] = useState(room.plan && !room.plan.estimated ? 'check' : 'size');
  const [source, setSource] = useState('printed');
  const [marks, setMarks] = useState([]);
  const [pointer, setPointer] = useState(null);
  const [length, setLength] = useState('');
  const [error, setError] = useState('');
  const [draft, setDraft] = useState(null);
  const [heightDraft, setHeightDraft] = useState(() => formatNumber(room.height, unit));
  const [selected, setSelected] = useState(null);
  const [hovered, setHovered] = useState(null);
  const [drawing, setDrawing] = useState(false);
  const [drawingFrom, setDrawingFrom] = useState(null);
  const [wallDraft, setWallDraft] = useState(null);
  const [measuredLength, setMeasuredLength] = useState(null);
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
  // Once the walls are in, estimate the scale so the room starts close to its true size.
  const estimatedFor = useRef(null);
  useEffect(() => {
    if (!size || !room.planWalls || room.plan || estimatedFor.current === room.referenceImage) return;
    estimatedFor.current = room.referenceImage;
    const scale = estimateScale(room.planWalls, size.width, size.height);
    const around = outlineAroundWalls(room.planWalls, size.width, size.height);
    if (scale && around) commit(around, scale, true);
  }, [size, room.planWalls, room.plan]);

  const items = room.planWalls?.items ?? [];
  const walls = size ? items.map(item => toPixels(item, size)) : [];
  const metresPerPixel = saved?.metresPerPixel;
  const outline = draft ?? saved?.outline;
  const handle = size ? Math.max(size.width, size.height) / 90 : 6;
  const reach = handle * 1.6;
  const measurement = marks.length === 2 ? measureAcross(marks[0], marks[1], walls, reach) : null;
  const rubberBand = mode === 'size' && marks.length === 1 && pointer ? measureAcross(marks[0], pointer, walls, reach) : null;
  const typed = parseLength(length, unit);
  // Lengths typed in feet show in feet right away (and become the setting on Set scale).
  const shownUnit = typedUnit(length) ?? unit;
  const example = unit === 'imperial' ? `14' 8"` : '4.47 m';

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
    if (!size) return;
    if (mode === 'size') {
      const point = toImage(event);
      setMarks(previous => previous.length >= 2 ? [point] : [...previous, point]);
      setError('');
      // Beside the plan the field is already in view; below it (narrow screens) it scrolls into view.
      if (marks.length === 1) requestAnimationFrame(() => { if (!length.trim()) lengthInput.current?.focus({ preventScroll: window.matchMedia('(min-width: 901px)').matches }); });
    } else if (mode === 'walls' && drawing) {
      const point = toImage(event);
      if (!drawingFrom) { setDrawingFrom(point); return; }
      const end = straighten(drawingFrom, point);
      if (Math.hypot(end.x - drawingFrom.x, end.y - drawingFrom.y) < handle) return;
      const thicknesses = items.map(item => item.t).sort((p, q) => p - q);
      const thickness = (thicknesses[Math.floor(thicknesses.length / 2)] ?? 0.012) * size.width;
      saveWalls([...items, fromPixels({ a: [drawingFrom.x, drawingFrom.y], b: [end.x, end.y], thickness })]);
      setSelected(items.length);
      setDrawingFrom(null);
    } else if (mode === 'walls') setSelected(null);
  }
  // The outline a new scale starts from: keep one that's already on the walls; otherwise use the
  // outer walls when they make a sensible home, or fall back to the default.
  function outlineFor(scale) {
    const fits = box => box && [box.right - box.left, box.bottom - box.top].every(pixels => pixels * scale >= MIN_METRES && pixels * scale <= MAX_METRES);
    const current = saved?.outline;
    const around = outlineAroundWalls(room.planWalls, size.width, size.height);
    return fits(current) ? current : fits(around) ? around : defaultOutline(size.width, size.height, scale);
  }
  function applySize(event) {
    event?.preventDefault();
    if (!measurement) { setError(marks.length ? 'Click the wall at the other end of the room.' : 'Click the walls at both ends of the room on your plan.'); return; }
    if (!typed) { setError(`Type the line’s real length, like ${example}.`); lengthInput.current?.focus(); return; }
    const scale = typed / measurement.pixels;
    if (!commit(outlineFor(scale), scale, false)) return;
    const inUnit = typedUnit(length);
    if (inUnit && inUnit !== unit) setUnit(inUnit);
    setMeasuredLength({ ...measurement, metres: typed });
    setMarks([]);
    setPointer(null);
    setMode('check');
  }
  // Keep the outline between 1 and 30 metres on each side, and on the plan.
  function constrain(next, scale) {
    const min = MIN_METRES / scale;
    const max = MAX_METRES / scale;
    const left = Math.max(0, Math.min(next.left, size.width - min));
    const top = Math.max(0, Math.min(next.top, size.height - min));
    const right = Math.min(size.width, Math.max(next.right, left + min), left + max);
    const bottom = Math.min(size.height, Math.max(next.bottom, top + min), top + max);
    return { left, top, right, bottom };
  }
  function commit(next, scale = metresPerPixel, estimated = Boolean(room.plan?.estimated)) {
    const result = roomFromOutline({ imageWidth: size.width, imageHeight: size.height, metresPerPixel: scale, outline: constrain(next, scale), estimated });
    if ([result.width, result.depth].some(value => value < MIN_METRES || value > MAX_METRES)) {
      setError(`That makes your home smaller than ${limitsIn(unit).min} or larger than ${limitsIn(unit).max} ${UNITS[unit].long} across. Check the length you typed and the walls you clicked.`);
      return false;
    }
    // A plan's own walls give the home its shape, so a typed L or U shape no longer applies.
    update({ width: result.width, depth: result.depth, plan: result.plan, outline: undefined });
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
    if (mode === 'size') {
      const point = toImage(event);
      if (walls.length) {
        const index = nearestWall(point, walls, reach)?.index ?? null;
        if (index !== hovered) setHovered(index);
      }
      if (marks.length === 1) setPointer(point);
    }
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
    setHovered(null);
    setPointer(null);
    setDrawing(false);
    setDrawingFrom(null);
    setWallDraft(null);
  }
  function startOver() {
    setMarks([]);
    setPointer(null);
    setError('');
  }
  function measureAgain() {
    chooseMode('size');
    setMarks([]);
    setLength('');
    setMeasuredLength(null);
  }

  const widthM = outline && metresPerPixel ? (outline.right - outline.left) * metresPerPixel : room.width;
  const depthM = outline && metresPerPixel ? (outline.bottom - outline.top) * metresPerPixel : room.depth;
  const area = widthM * depthM;
  const corners = outline ? [['nw', outline.left, outline.top], ['ne', outline.right, outline.top], ['se', outline.right, outline.bottom], ['sw', outline.left, outline.bottom]] : [];
  const cornerNames = { nw: 'back-left', ne: 'back-right', se: 'front-right', sw: 'front-left' };
  const shownWalls = walls.map((wall, index) => wallDraft?.index === index ? wallDraft.wall : wall);
  const wallsFound = room.planWalls === undefined ? 'Finding the walls…' : items.length ? `${items.length} ${items.length === 1 ? 'wall' : 'walls'} on the plan.` : 'No walls found. Draw them, or the room keeps four plain walls.';
  const unlikely = saved && !room.plan?.estimated && (area < SMALL_HOME ? 'small' : area > LARGE_HOME ? 'large' : null);

  // Before Set scale: the home size this measurement would give, and anything that looks off.
  const preview = (() => {
    if (mode !== 'size' || !measurement || !typed || !size) return null;
    const scale = typed / measurement.pixels;
    const box = outlineFor(scale);
    const width = (box.right - box.left) * scale;
    const depth = (box.bottom - box.top) * scale;
    const horizontal = Math.abs(measurement.to.x - measurement.from.x) >= Math.abs(measurement.to.y - measurement.from.y);
    const spansHome = measurement.pixels >= 0.85 * (horizontal ? box.right - box.left : box.bottom - box.top);
    return { width, depth, area: width * depth, spansHome };
  })();
  const clickedOffWalls = measurement && walls.length > 0 && !measurement.snapped;

  const printed = source === 'printed';
  const sizeStep = marks.length === 0 ? 1 : marks.length === 1 ? 2 : typed ? 4 : 3;
  const prompt = mode === 'size'
    ? sizeStep === 1 ? ['1', printed ? 'Click the wall at one end of a room’s longer side' : 'Click one of the walls you measured between']
      : sizeStep === 2 ? ['2', 'Now click the wall at the other end']
      : sizeStep === 3 ? ['3', 'Now type the line’s real length']
      : ['✓', 'Press Set scale']
    : mode === 'outline' ? [null, 'Drag the corners onto your home’s outside walls']
    : mode === 'walls' ? [null, drawing ? (drawingFrom ? 'Click where the wall ends' : 'Click where the new wall starts') : 'Click a wall to select it']
    : null;
  const stepNumber = mode === 'size' ? 1 : 2;
  const stepState = index => sizeStep > index ? 'is-done' : sizeStep === index ? 'is-current' : '';
  const sizeLine = measurement ?? rubberBand;
  const labelSize = handle * 1.55;

  return <div className="plan-setup">
    <div className={`plan-canvas is-${mode}${drawing ? ' is-drawing' : ''}`}>
      {prompt && <p className="plan-prompt" aria-hidden="true">{prompt[0] && <span>{prompt[0]}</span>}{prompt[1]}</p>}
      <div className="plan-frame" ref={frame} style={size ? { '--plan-aspect': size.height / size.width } : undefined}>
        <img ref={picture} src={room.referenceImage} alt={`Uploaded floor plan: ${room.source}`} draggable="false" onLoad={event => setSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}/>
        {size && <svg viewBox={`0 0 ${size.width} ${size.height}`} preserveAspectRatio="none" onPointerDown={canvasDown} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onPointerLeave={() => { setHovered(null); setPointer(null); }}>
          <g className={`found-walls${mode === 'walls' ? ' is-editing' : ''}`} role={mode === 'walls' ? 'group' : undefined} aria-label={mode === 'walls' ? 'Walls on the plan' : undefined} aria-hidden={mode === 'walls' ? undefined : 'true'}>
            {shownWalls.map((wall, index) => <polygon key={index} points={points(wallFootprint(wall))} className={[selected === index && 'is-selected', hovered === index && 'is-hovered'].filter(Boolean).join(' ')} tabIndex={mode === 'walls' && !drawing ? 0 : undefined} aria-label={mode === 'walls' ? `Wall ${index + 1}` : undefined}
              onPointerDown={mode === 'walls' && !drawing ? event => { event.stopPropagation(); setSelected(index); } : undefined}
              onKeyDown={mode === 'walls' ? event => { if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); saveWalls(items.filter((_, other) => other !== index)); setSelected(null); } else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelected(index); } } : undefined}/>)}
            {mode === 'walls' && selected !== null && shownWalls[selected] && ['a', 'b'].map(end => <circle key={end} cx={shownWalls[selected][end][0]} cy={shownWalls[selected][end][1]} r={handle} className="wall-end" onPointerDown={event => startWallDrag(event, selected, end)}/>)}
            {drawingFrom && wallDraft && !wallDraft.wall && <line x1={drawingFrom.x} y1={drawingFrom.y} x2={wallDraft.x} y2={wallDraft.y} className="wall-preview" strokeWidth={handle * 0.8}/>}
          </g>
          {mode === 'size' && marks.length > 0 && <g className={`measure-marks${measurement ? '' : ' is-preview'}`} aria-hidden="true">
            {sizeLine && <g className="dimension-line">
              <line x1={sizeLine.from.x} y1={sizeLine.from.y} x2={sizeLine.to.x} y2={sizeLine.to.y} strokeWidth={handle / 3}/>
              {[sizeLine.from, sizeLine.to].map((point, index) => <circle key={index} cx={point.x} cy={point.y} r={handle * 0.5}/>)}
              {measurement && <LineLabel from={measurement.from} to={measurement.to} text={typed ? formatLength(typed, shownUnit) : '?'} size={labelSize}/>}
            </g>}
            {marks.map((point, index) => <circle key={index} cx={point.x} cy={point.y} r={handle * 0.7} className="measure-click"/>)}
          </g>}
          {mode === 'check' && measuredLength && <g className="measure-marks dimension-line is-done" aria-hidden="true">
            <line x1={measuredLength.from.x} y1={measuredLength.from.y} x2={measuredLength.to.x} y2={measuredLength.to.y} strokeWidth={handle / 3}/>
            <LineLabel from={measuredLength.from} to={measuredLength.to} text={formatLength(measuredLength.metres, unit)} size={labelSize}/>
          </g>}
          {(mode === 'outline' || mode === 'check') && outline && <g className={`outline${mode === 'check' ? ' is-static' : ''}`} role={mode === 'outline' ? 'group' : undefined} aria-label={mode === 'outline' ? 'Room outline' : undefined} aria-hidden={mode === 'outline' ? undefined : 'true'}>
            <rect x={outline.left} y={outline.top} width={outline.right - outline.left} height={outline.bottom - outline.top} strokeWidth={handle / 3} tabIndex={mode === 'outline' ? 0 : undefined} aria-label={mode === 'outline' ? 'Move the outline with arrow keys' : undefined} onPointerDown={mode === 'outline' ? event => startDrag(event, 'body') : undefined} onKeyDown={mode === 'outline' ? event => nudge(event, 'body') : undefined}/>
            {mode === 'outline' && corners.map(([part, x, y]) => <circle key={part} cx={x} cy={y} r={handle} strokeWidth={handle / 3} tabIndex="0" aria-label={`Move the ${cornerNames[part]} corner with arrow keys`} onPointerDown={event => startDrag(event, part)} onKeyDown={event => nudge(event, part)}/>)}
          </g>}
        </svg>}
      </div>
      {mode === 'size' && <p className="plan-legend"><span className="legend-wall" aria-hidden="true"/><span><span className="walls-status">{wallsFound}</span>{items.length > 0 && ' Your clicks snap to them.'}</span></p>}
      {(mode === 'check' || mode === 'outline') && <p className="plan-legend" aria-hidden="true"><span className="legend-outline"/>Your home’s outline</p>}
    </div>

    <aside className="plan-guide" aria-labelledby="plan-guide-title">
      <div className="guide-top">
        <div className="guide-progress">
          <span>Step {stepNumber} of 2</span>
          <span className="guide-bars" aria-hidden="true"><i className="is-on"/><i className={stepNumber === 2 ? 'is-on' : ''}/></span>
        </div>
        <div className="unit-toggle" role="group" aria-label="Measurement units">
          {[UNITS.imperial, UNITS.metric].map(option => <button type="button" key={option.id} className="secondary" aria-pressed={unit === option.id} onClick={() => setUnit(option.id)}>{option.name}</button>)}
        </div>
      </div>

      {mode === 'size' && <>
        <h2 id="plan-guide-title">Measure one room</h2>
        <p className="guide-lead">Your plan needs one real measurement. We use it to size your whole home, so furniture fits for real.</p>
        {room.plan?.estimated && saved && <p className="scale-status guide-note" role="status">For now it’s a guess from your plan’s doorways: about <strong>{formatSize(widthM, depthM, unit)}</strong>.</p>}

        <fieldset className="source-choice">
          <legend>Where will your measurement come from?</legend>
          <div role="group">
            {[['printed', 'Printed on my plan'], ['tape', 'I’ll measure it']].map(([id, label]) => <button type="button" key={id} aria-pressed={source === id} onClick={() => setSource(id)}>{label}</button>)}
          </div>
        </fieldset>

        <MeasureExample unit={unit} source={source}/>

        <form className="guide-steps" onSubmit={applySize} noValidate>
          <ol>
            <li className={stepState(1)}>
              <span className="guide-step-title">{printed ? 'Pick a room with its size printed' : 'Measure one room at home'}</span>
              <small>{printed ? <>Most plans print sizes inside rooms, like {example} × {unit === 'imperial' ? `9' 1"` : '2.77 m'}.</> : 'Use a tape measure along the floor, wall to wall. The room’s longest side works best.'}</small>
            </li>
            <li className={stepState(2)}>
              <span className="guide-step-title">{printed ? 'Click both ends of its longer side' : 'Click the same two walls on the plan'}</span>
              <small>Click the wall at one end, then the wall at the other. Clicks snap to the nearest wall.</small>
              <span className="click-progress" role="status">
                <span className="click-dots" aria-hidden="true"><i className={marks.length >= 1 ? 'is-on' : ''}/><i className={marks.length >= 2 ? 'is-on' : ''}/></span>
                {marks.length === 0 ? 'No walls clicked yet' : marks.length === 1 ? '1 of 2 walls clicked' : 'Both walls clicked'}
                {marks.length > 0 && <button type="button" className="text-button inline" onClick={startOver}>Start over</button>}
              </span>
              {clickedOffWalls && <small className="guide-caution">Your clicks didn’t land on two facing walls, so the line runs between your clicks. For an exact size, click right on the walls.</small>}
            </li>
            <li className={stepState(3)}>
              <label htmlFor="room-long-side" className="guide-step-title">{printed ? 'Type the bigger printed number' : 'Type what you measured'}</label>
              <small id="room-long-side-hint">This is the real length of the line you drew. Feet and inches like {`14' 8"`}, or metres like 4.47 m.</small>
              <input id="room-long-side" ref={lengthInput} type="text" inputMode="text" autoComplete="off" value={length} onChange={event => { setLength(event.target.value); setError(''); }} placeholder={example} aria-describedby="room-long-side-hint" aria-invalid={Boolean(length.trim()) && !typed}/>
              {length.trim() && !typed && <small className="guide-caution">Type a length, like {example}.</small>}
            </li>
          </ol>
          {preview && <div className={`size-preview${preview.spansHome || preview.area < SMALL_HOME || preview.area > LARGE_HOME ? ' is-warning' : ''}`} role="status">
            <span>Your home will be about</span>
            <strong>{formatSize(preview.width, preview.depth, shownUnit)}</strong>
            <span>{formatArea(preview.area, shownUnit)}</span>
            {preview.spansHome
              ? <p>Your line runs across your whole home. That’s fine if you typed the whole home’s length. If you typed one room’s size, click across just that room.</p>
              : preview.area < SMALL_HOME ? <p>That’s about the size of one room. Check that you clicked across one room, not your whole home.</p>
              : preview.area > LARGE_HOME ? <p>That’s very large for a home. Check the number you typed and the walls you clicked.</p> : null}
          </div>}
          {error && <p role="alert" className="error">{error}</p>}
          <button type="submit" className="guide-primary">Set scale</button>
        </form>
        {printed
          ? <details className="guide-help">
            <summary>No sizes printed on your plan?</summary>
            <p>Measure any room at home with a tape measure, then choose <b>I’ll measure it</b> above.</p>
            <p>No plan at all? Choose <b>Room size</b> at the top to type your room’s width and length.</p>
          </details>
          : <details className="guide-help">
            <summary>Tips for an accurate measurement</summary>
            <ul>
              <li>Measure along the floor, from the face of one wall to the face of the other.</li>
              <li>Keep the tape straight. A long wall with no doors or closets is easiest.</li>
              <li>Write it down to the nearest inch or centimetre.</li>
            </ul>
          </details>}
      </>}

      {mode === 'check' && <>
        <h2 id="plan-guide-title">Check your home’s size</h2>
        <div className="size-result" role="status">
          <span>Your home</span>
          <p className="outline-size"><strong>{formatSize(widthM, depthM, unit)}</strong><span>{formatArea(area, unit)}{room.plan?.estimated ? ' (estimated)' : ''}</span></p>
          {measuredLength && <small>From the {formatLength(measuredLength.metres, unit)} you measured</small>}
        </div>
        {unlikely && <p className="guide-warning" role="alert">{unlikely === 'small'
          ? 'That’s about the size of one room, not a whole home. Did you type one room’s size but click across your whole home? Measure again to fix it.'
          : 'That’s very large for a home. Check the number you typed and the walls you clicked, then measure again.'}</p>}
        <ul className="guide-checklist">
          <li><span className="check-icon outline-icon" aria-hidden="true"/><div><strong>The green box sits on your outside walls</strong><button type="button" className="text-button inline" onClick={() => chooseMode('outline')}>Adjust the outline</button></div></li>
          <li><span className="check-icon wall-icon" aria-hidden="true"/><div><strong>The red walls match your plan</strong><span className="walls-status">{wallsFound}</span><button type="button" className="text-button inline" onClick={() => chooseMode('walls')} disabled={room.planWalls === undefined}>Edit walls</button></div></li>
          <li><span className="check-icon area-icon" aria-hidden="true">{unit === 'imperial' ? 'ft²' : 'm²'}</span><div><strong>The area is close to your listing or lease</strong><span>Small differences are normal.</span></div></li>
        </ul>
        {onDone && <button type="button" className="guide-primary" onClick={onDone}>Looks right, continue</button>}
        <button type="button" className="secondary guide-wide" onClick={measureAgain}>Measure again</button>
      </>}

      {mode === 'outline' && <>
        <h2 id="plan-guide-title">Adjust the outline</h2>
        <p className="guide-lead">Drag the white corners onto your home’s outside walls. Drag inside the box to move it. You can also use the arrow keys.</p>
        <div className="size-result" role="status"><span>Your home</span><p className="outline-size"><strong>{formatSize(widthM, depthM, unit)}</strong><span>{formatArea(area, unit)}</span></p></div>
        {error && <p role="alert" className="error">{error}</p>}
        <button type="button" className="guide-primary" onClick={() => chooseMode(saved ? 'check' : 'size')}>Done</button>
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
        <button type="button" className="guide-primary" onClick={() => chooseMode(saved ? 'check' : 'size')}>Done</button>
      </>}

      <form className="height-form" onSubmit={event => { event.preventDefault(); applyHeight(); }} noValidate>
        <label htmlFor="plan-wall-height">Ceiling height ({UNITS[unit].short})</label>
        <input id="plan-wall-height" type="number" inputMode="decimal" step="any" value={heightDraft} onChange={event => setHeightDraft(event.target.value)} onBlur={applyHeight} aria-describedby="plan-wall-height-hint"/>
        <small id="plan-wall-height-hint">Most homes are {unit === 'imperial' ? '8 to 9 ft' : '2.4 to 2.7 m'}, floor to ceiling.</small>
      </form>
    </aside>
  </div>;
}
