import { regionName } from '../room/regions.js';

export default function RoomNavigator({ room, rooms, focusedRoom, onFocus, reading }) {
  const listed = [...rooms].sort((a, b) => regionName(room, a).localeCompare(regionName(room, b), undefined, { numeric: true }));
  const option = area => <option key={area.key} value={area.id} disabled={reading && !area.sourceLabelId}>{regionName(room, area)}</option>;
  return <section className="room-navigator" aria-label="Find rooms">
    <div className="room-navigator-tools">
      <label>Focus<select aria-label="Focus on room" value={focusedRoom?.id ?? ''} onChange={event => onFocus(event.target.value)} disabled={reading && !rooms.some(area => area.sourceLabelId)}>
        <option value="">All rooms</option>
        {focusedRoom && !listed.some(area => area.key === focusedRoom.key) && <option hidden value={focusedRoom.id}>{regionName(room, focusedRoom)}</option>}
        {listed.map(option)}
      </select></label>
    </div>
    <div className="room-navigator-list">
      {listed.length ? listed.map(area => <div className="room-navigator-row" key={area.key}>
        <button className="text-button" aria-pressed={focusedRoom?.key === area.key} disabled={reading && !area.sourceLabelId} onClick={() => onFocus(String(area.id))}>{regionName(room, area)}</button>
      </div>) : <p>No focus rooms yet. Name rooms on the plan to add them.</p>}
    </div>
  </section>;
}
