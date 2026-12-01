import { useId, useState } from 'react';
import { regionName } from '../room/regions.js';
import { assignRoomGroup, groupedRooms } from '../room/groups.js';

export default function RoomNavigator({ room, rooms, focusedRoom, onFocus, update, reading }) {
  const [query, setQuery] = useState('');
  const [groupBy, setGroupBy] = useState('none');
  const [selected, setSelected] = useState([]);
  const [groupName, setGroupName] = useState('');
  const [message, setMessage] = useState('');
  const suggestions = useId();
  const groups = groupedRooms(room, rooms, query, groupBy);
  const shown = groups.flatMap(group => group.items);
  const selectedKeys = selected.filter(key => rooms.some(area => area.key === key));
  const allShownSelected = shown.length > 0 && shown.every(area => selectedKeys.includes(area.key));
  function toggle(key) { setSelected(current => current.includes(key) ? current.filter(value => value !== key) : [...current, key]); setMessage(''); }
  function applyGroup(remove = false) {
    if (!selectedKeys.length || (!remove && !groupName.trim())) return;
    update({ roomGroups: assignRoomGroup(room, selectedKeys, remove ? '' : groupName) });
    setMessage(remove ? 'Selected rooms removed from their groups.' : `${selectedKeys.length} ${selectedKeys.length === 1 ? 'room' : 'rooms'} added to ${groupName.trim()}.`);
    if (!remove) setGroupBy('custom');
    setSelected([]); setGroupName('');
  }
  const option = area => <option key={area.key} value={area.id} disabled={reading && !area.sourceLabelId}>{regionName(room, area)}</option>;
  return <section className="room-navigator" aria-label="Find and group rooms">
    <div className="room-navigator-tools">
      <label>Search rooms<input type="search" placeholder="Search by room or group…" value={query} onChange={event => setQuery(event.target.value)}/></label>
      <label>Group by<select value={groupBy} onChange={event => setGroupBy(event.target.value)}><option value="none">None</option><option value="custom">Custom groups</option></select></label>
      <label>Focus<select aria-label="Focus on room" value={focusedRoom?.id ?? ''} onChange={event => onFocus(event.target.value)} disabled={reading && !rooms.some(area => area.sourceLabelId)}>
        <option value="">All rooms</option>
        {focusedRoom && !shown.some(area => area.key === focusedRoom.key) && <option hidden value={focusedRoom.id}>{regionName(room, focusedRoom)}</option>}
        {groups.map(group => groupBy === 'custom' ? <optgroup key={group.name} label={group.name || 'Ungrouped'}>{group.items.map(option)}</optgroup> : group.items.map(option))}
      </select></label>
    </div>
    {shown.length > 0 && <label className="room-select-all"><input type="checkbox" checked={allShownSelected} onChange={() => setSelected(current => allShownSelected ? current.filter(key => !shown.some(area => area.key === key)) : [...new Set([...current, ...shown.map(area => area.key)])])}/>Select visible rooms</label>}
    <div className="room-navigator-list">
      {groups.map(group => <div key={group.name} className="room-list-group">
        {groupBy === 'custom' && <h3>{group.name || 'Ungrouped'} <span>{group.items.length}</span></h3>}
        {group.items.map(area => <div className="room-navigator-row" key={area.key}>
          <input type="checkbox" aria-label={`Select ${regionName(room, area)} for grouping`} checked={selectedKeys.includes(area.key)} onChange={() => toggle(area.key)}/>
          <button className="text-button" aria-pressed={focusedRoom?.key === area.key} disabled={reading && !area.sourceLabelId} onClick={() => onFocus(String(area.id))}>{regionName(room, area)}</button>
          {room.roomGroups?.[area.key] && groupBy === 'none' && <small>{room.roomGroups[area.key]}</small>}
        </div>)}
      </div>)}
      {!shown.length && <p>{query.trim() ? `No rooms match “${query.trim()}”.` : 'No focus rooms yet. Name rooms on the plan to add them.'}{query && <button className="text-button" onClick={() => setQuery('')}>Clear search</button>}</p>}
    </div>
    {selectedKeys.length > 0 && <div className="room-group-editor">
      <span>{selectedKeys.length} selected</span>
      <label>Group name<input list={suggestions} maxLength={60} placeholder="e.g. Upstairs" value={groupName} onChange={event => setGroupName(event.target.value)}/></label>
      <datalist id={suggestions}>{[...new Set(Object.values(room.roomGroups ?? {}))].sort().map(name => <option key={name} value={name}/>)}</datalist>
      <button disabled={!groupName.trim()} onClick={() => applyGroup()}>Group selected</button>
      <button className="secondary" onClick={() => applyGroup(true)}>Remove from group</button>
      <button className="text-button" onClick={() => setSelected([])}>Clear selection</button>
    </div>}
    {message && <p className="room-group-feedback" role="status">{message}</p>}
  </section>;
}
