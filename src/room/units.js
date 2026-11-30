// Rooms are always stored in metres. Feet are only used for display and input.
export const METRES_PER_FOOT = 0.3048;
export const UNIT_STORAGE_KEY = '3d-room.units';
export const UNITS = {
  metric: { id: 'metric', short: 'm', long: 'metres', name: 'Metres' },
  imperial: { id: 'imperial', short: 'ft', long: 'feet', name: 'Feet' },
};

export const normalizeUnit = value => value === 'imperial' ? 'imperial' : 'metric';
export const toUnit = (metres, unit) => unit === 'imperial' ? metres / METRES_PER_FOOT : metres;
export const toMetres = (value, unit) => unit === 'imperial' ? Number((value * METRES_PER_FOOT).toFixed(4)) : value;

/** A display number: two decimals for metres, one for feet, with trailing zeros dropped. */
export function formatNumber(metres, unit) {
  return String(Number(toUnit(metres, unit).toFixed(unit === 'imperial' ? 1 : 2)));
}
export const formatLength = (metres, unit) => `${formatNumber(metres, unit)} ${UNITS[unit].short}`;
export const formatSize = (width, depth, unit) => `${formatNumber(width, unit)} × ${formatNumber(depth, unit)} ${UNITS[unit].short}`;
export function formatArea(squareMetres, unit, digits = 1) {
  if (unit === 'imperial') return `${Math.round(squareMetres / METRES_PER_FOOT ** 2).toLocaleString('en-US')} sq ft`;
  return `${squareMetres.toFixed(digits)} m²`;
}

/** The 1–30 m limits, written in the given unit for messages and input hints. */
export function limitsIn(unit) {
  return unit === 'imperial' ? { min: '3.3', max: '98.4' } : { min: '1', max: '30' };
}

// Rooms this large are more often feet typed into metre fields than real rooms.
export function looksLikeFeet({ width, depth, height }) {
  return width >= 10 || depth >= 10 || height >= 5;
}

export function readUnit(storage) {
  try { return normalizeUnit(storage?.getItem(UNIT_STORAGE_KEY)); } catch { return 'metric'; }
}
export function writeUnit(storage, unit) {
  try { storage?.setItem(UNIT_STORAGE_KEY, normalizeUnit(unit)); } catch { /* The choice still applies for this visit. */ }
}

/**
 * Reads a length the way plans print it: 8' 10", 8'10", 8 ft 10 in, 10", 2.7 m, 270 cm or
 * 2700 mm. A bare number (or "8 10" for feet and inches) uses the chosen unit. Returns metres,
 * or null when the text isn't a length.
 */
export function parseLength(text, unit = 'metric') {
  const value = String(text ?? '').trim().toLowerCase().replace(/[’′]/g, "'").replace(/[”″]/g, '"').replace(/,/g, '.');
  const number = '(\\d+(?:\\.\\d+)?)';
  let match = value.match(new RegExp(`^${number}\\s*(?:'|ft|feet|foot)\\s*(?:${number}\\s*(?:"|in|inch|inches)?)?$`));
  if (match) return (Number(match[1]) * 12 + Number(match[2] ?? 0)) * 0.0254 || null;
  match = value.match(new RegExp(`^${number}\\s*(?:"|in|inch|inches)$`));
  if (match) return Number(match[1]) * 0.0254 || null;
  match = value.match(new RegExp(`^${number}\\s*(m|metres?|meters?|cm|mm)$`));
  if (match) return Number(match[1]) * { cm: 0.01, mm: 0.001 }[match[2]] || Number(match[1]) || null;
  if (unit === 'imperial' && (match = value.match(new RegExp(`^${number}\\s+${number}$`)))) return (Number(match[1]) * 12 + Number(match[2])) * 0.0254 || null;
  match = value.match(new RegExp(`^${number}$`));
  if (match) return toMetres(Number(match[1]), unit) || null;
  return null;
}
