import { useEffect, useState } from 'react';
import RoomPreview from './RoomPreview';
import { drawnPicture, roomPicture } from './savedRoomPictures';

// A saved room drawn in 3D as it was last saved: its floor plan, walls and furniture.
// Falls back to the flat preview when the browser can't show 3D.
export default function RoomPicture({ room, label }) {
  const [src, setSrc] = useState(() => drawnPicture(room));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setSrc(drawnPicture(room));
    roomPicture(room).then(url => { if (!live) return; if (url) setSrc(url); else setFailed(true); });
    return () => { live = false; };
  }, [room.id, room.updatedAt, room.furniture.length]);
  if (failed) return <RoomPreview room={room}/>;
  return <div className={`room-picture${src ? '' : ' is-loading'}`}>
    {src ? <img src={src} alt={label} draggable="false"/> : <span role="img" aria-label={label}/>}
  </div>;
}
