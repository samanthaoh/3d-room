import { useMemo } from 'react';
import { checkFurnitureFit } from '../room/fit.js';
import { furnitureLabels } from '../room/furniture.js';

export default function FurnitureFit({ room }) {
  const warnings = useMemo(() => checkFurnitureFit(room), [room.width, room.depth, room.height, room.outline, room.furniture, room.referenceImage, room.plan, room.planWalls]);
  if (!room.furniture.length) return null;
  const labels = furnitureLabels(room.furniture);
  return <section className={`fit-feedback ${warnings.length ? 'has-warnings' : ''}`} aria-label="Furniture fit checks" aria-live="polite" aria-atomic="true">
    <h2>{warnings.length ? 'Check furniture fit' : 'Furniture fits within the room'}</h2>
    {warnings.length ? <ul>{warnings.map(warning => <li key={`${warning.type}-${warning.itemIds.join('-')}`}>
      {warning.type === 'overlap' ? `${labels.get(warning.itemIds[0])} overlaps ${labels.get(warning.itemIds[1])}.` : `${labels.get(warning.itemIds[0])} ${warning.type === 'height' ? 'is taller than the room.' : warning.type === 'wall' ? 'runs into a wall.' : 'extends beyond the room boundary.'}`}
    </li>)}</ul> : <p>No boundary or overlap issues found.</p>}
    <small>Checks use each piece's outer rectangle, so rounded pieces may have a little more room than shown. Warnings don't stop you from saving. Leave space to walk and open doors.</small>
  </section>;
}
