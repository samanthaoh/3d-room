import { useState } from 'react';

// On Furnish, Style and Share the plan starts collapsed so the editor stays in view.
// A choice made there carries to the other editor steps for this visit.
let rememberedEditorChoice = null;

export default function ReferenceImage({ room, onRemove, collapsible = false }) {
  const [expanded, setExpandedState] = useState(() => collapsible ? rememberedEditorChoice ?? false : true);
  function setExpanded(value) {
    if (collapsible) rememberedEditorChoice = value;
    setExpandedState(value);
  }
  const [failed, setFailed] = useState(false);
  if (!room.referenceImage) return null;
  return <section className="reference-panel" aria-label="Uploaded floor plan reference">
    <div className="reference-heading"><div><span className="eyebrow">YOUR FLOOR PLAN</span><p>{room.source}</p></div><button className="secondary" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? 'Hide' : 'Show'} reference</button></div>
    {expanded && <>{failed ? <p role="alert">The saved reference cannot be displayed. Replace it on the Upload step.</p> : <a href={room.referenceImage} download="floor-plan-reference" title="Download a copy of the floor plan reference"><img src={room.referenceImage} alt={`Uploaded floor plan: ${room.source}`} onError={() => setFailed(true)}/></a>}<div className="reference-footer"><small>Shown for reference. Enter your room's size on the Check walls step.</small>{onRemove && <button className="text-button" onClick={onRemove}>Remove image</button>}</div></>}
  </section>;
}
