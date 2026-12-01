import { regionName } from './regions.js';

export function groupedRooms(room, rooms, query = '', groupBy = 'none') {
  const needle = query.trim().toLocaleLowerCase();
  const matching = rooms.filter(area => `${regionName(room, area)} ${room.roomGroups?.[area.key] ?? ''}`.toLocaleLowerCase().includes(needle));
  const groups = new Map();
  for (const area of matching) {
    const name = groupBy === 'custom' ? room.roomGroups?.[area.key] ?? '' : '';
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(area);
  }
  return [...groups].sort(([a], [b]) => a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)).map(([name, items]) => ({
    name, items: items.sort((a, b) => regionName(room, a).localeCompare(regionName(room, b), undefined, { numeric: true })),
  }));
}

export function assignRoomGroup(room, keys, name) {
  const groups = { ...room.roomGroups };
  const trimmed = name.trim();
  const canonical = Object.values(groups).find(value => value.toLocaleLowerCase() === trimmed.toLocaleLowerCase()) ?? trimmed;
  for (const key of keys) {
    if (canonical) groups[key] = canonical; else delete groups[key];
  }
  return groups;
}
