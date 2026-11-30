import { limitsIn, parseLength, toMetres, UNITS } from './units.js';

export const roomPresets = [
  { id: 'compact', name: 'Compact room', width: 3, depth: 3, height: 2.7 },
  { id: 'bedroom', name: 'Bedroom', width: 4, depth: 3.5, height: 2.7 },
  { id: 'living', name: 'Living room', width: 5, depth: 4, height: 2.7 },
  { id: 'open', name: 'Open space', width: 7, depth: 5, height: 3 },
];
// Values may be entered in metres or feet, as plain numbers in the chosen unit or as a tape
// measure reads (12' 6", 3.8 m, 380 cm); the result is always in metres.
export function parseDimensions(values, unit = 'metric') {
  const dimensions = {};
  const errors = {};
  const { min, max } = limitsIn(unit);
  for (const [key, label] of [['width', 'Width'], ['depth', 'Length'], ['height', 'Height']]) {
    const value = values[key];
    const metres = typeof value === 'number' ? (Number.isFinite(value) ? toMetres(value, unit) : null) : typeof value === 'string' ? parseLength(value, unit) : null;
    if (!(metres >= 1 && metres <= 30)) errors[key] = `${label} must be between ${min} and ${max} ${UNITS[unit].long}.`;
    else dimensions[key] = metres;
  }
  return { dimensions: Object.keys(errors).length ? null : dimensions, errors };
}
