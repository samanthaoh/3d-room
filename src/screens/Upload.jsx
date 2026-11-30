import { useEffect, useRef, useState } from 'react';
import { prepareReferenceImage } from '../room/reference.js';
import { pdfToImageFile } from '../room/pdfPlan.js';
import { validateUpload } from '../room/model';
import PlanSetup from '../components/PlanSetup';
import RoomDimensions from '../components/RoomDimensions';
import RoomPreview from '../components/RoomPreview';
import FurnitureFit from '../components/FurnitureFit';

// The two ways to start, each with one line on when to pick it.
const START_OPTIONS = [
  ['plan', 'Floor plan', 'Recommended. Upload a picture or PDF of your plan.'],
  ['size', 'Room size', 'No plan? Type your room’s width and length.'],
];
// What happens after an upload, so people know the whole path before they start.
const PLAN_STEPS = [
  ['Upload your plan', 'A listing picture, screenshot, or PDF.'],
  ['Measure one room', 'Click two walls and type how far apart they are.'],
  ['Check the size', 'Make sure the outline sits on your outside walls.'],
];

// Step 1, Your room: start from a floor plan (measured and outlined) or from a typed room size.
export default function Upload({ room, update, navigate, openSample, startMode = 'plan' }) {
  const [mode, setMode] = useState(startMode);
  const [error, setError] = useState('');
  const [processing, setProcessing] = useState(false);
  const request = useRef(0);
  useEffect(() => () => { request.current += 1; }, []);
  function removePlan() {
    request.current += 1;
    setProcessing(false);
    setError('');
    update({ referenceImage: null, source: 'Demo layout', plan: undefined, planWalls: undefined, planOpacity: undefined });
  }
  async function choose(files) {
    if (!files?.length) return;
    const file = files[0];
    const current = ++request.current;
    const message = files.length > 1 ? 'Choose one floor plan at a time.' : validateUpload(file);
    setError(message);
    setProcessing(false);
    if (message) return;
    setProcessing(true);
    try {
      const image = file.type === 'application/pdf' ? await pdfToImageFile(file) : file;
      const referenceImage = await prepareReferenceImage(image);
      // A new plan has its own scale, so any earlier measurement is cleared.
      if (current === request.current) update({ source: file.name, referenceImage, plan: undefined, planWalls: undefined, planOpacity: undefined });
    } catch (error) {
      if (current === request.current) setError(error.message || 'Could not read the plan. Try another file.');
    } finally {
      if (current === request.current) setProcessing(false);
    }
  }
  const picker = <input type="file" aria-label="Choose a floor plan" aria-describedby="upload-help upload-feedback" aria-invalid={Boolean(error)} accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" onChange={event => { choose(event.target.files); event.target.value = ''; }}/>;

  return <>
    <div className="page-heading"><h1>Your room.</h1><p>Set up your home at its real size, so furniture fits for real. It takes about a minute.</p></div>
    <div className="setup-fit"><FurnitureFit room={room}/></div>
    <section className="panel setup-panel" onDragOver={mode === 'plan' ? event => event.preventDefault() : undefined} onDrop={mode === 'plan' ? event => { event.preventDefault(); choose(event.dataTransfer.files); } : undefined}>
      <div className="setup-top">
        <label className="setup-name">Space name<input maxLength={80} value={room.name} onChange={event => update({ name: event.target.value })}/></label>
        <div className="start-choice" role="group" aria-label="How to start">
          {START_OPTIONS.map(([id, title, detail]) => <button key={id} type="button" aria-pressed={mode === id} aria-describedby={`start-${id}-detail`} onClick={() => setMode(id)}>
            <span className="start-radio" aria-hidden="true"/>
            <span><strong>{title}</strong><small id={`start-${id}-detail`} aria-hidden="true">{detail}</small></span>
          </button>)}
        </div>
      </div>
      {mode === 'plan' ? <>
        {room.referenceImage
          ? <div className="plan-file">
            <p className="file-name" role="status">Plan: {room.source}</p>
            <div className="plan-file-actions"><label className="secondary-button">Replace plan{picker}</label><button className="text-button" onClick={removePlan}>Remove plan</button></div>
          </div>
          : <>
            <label className="dropzone"><span className="upload-icon">↥</span><strong>Drop your floor plan here</strong><span>or click to browse files</span><small id="upload-help">JPG, PNG, or PDF · up to 10 MB · one file</small>{picker}</label>
            <ol className="plan-path" aria-label="How it works">
              {PLAN_STEPS.map(([title, detail], index) => <li key={title}><span aria-hidden="true">{index + 1}</span><div><strong>{title}</strong><small>{detail}</small></div></li>)}
            </ol>
          </>}
        <div id="upload-feedback">{error && <p role="alert" className="error">{error}</p>}</div>
        {processing && <p role="status">Preparing your floor plan…</p>}
        {room.referenceImage && !processing ? <PlanSetup key={room.referenceImage.length + room.source} room={room} update={update} onDone={() => navigate('furnish')}/> : !processing && <p className="notice">No plan handy? <button className="text-button inline" onClick={() => setMode('size')}>Enter a room size</button> or <button className="text-button inline" onClick={openSample}>open the sample room</button>.</p>}
      </> : <div className="size-setup">
        <div className="size-controls"><RoomDimensions room={room} update={update}/></div>
        <RoomPreview room={room} flat/>
      </div>}
    </section>
    <div className="step-footer"><button className="secondary" onClick={() => navigate('home')}>← Home</button><button disabled={processing} onClick={() => navigate('furnish')}>Continue to furnish &amp; style →</button></div>
  </>;
}
