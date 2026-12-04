import { useState } from 'react';
import FurnitureTopView from '../components/FurnitureTopView';
import HeroRoom3D from '../components/HeroRoom3D';
import Reveal from '../components/Reveal';
import { FurnishArt, StyleArt, UploadArt } from '../components/StepArt';
import { useUnits } from '../components/Units';
import { getFurniture } from '../room/furniture.js';
import { formatLength, formatSize, UNITS } from '../room/units.js';

const STEPS = [
  { title: 'Add your plan.', body: 'Upload a JPG, PNG or PDF of your floor plan. 3D-Room finds the walls and sizes it for you. No plan? Start from a room size.', Art: UploadArt },
  { title: 'Furnish at real size.', body: 'Add furniture in one click, then move and turn it in 2D or 3D. Pieces stop at walls, and new ones land in an open spot.', Art: FurnishArt },
  { title: 'Style it and save.', body: 'Try wall and floor colors, then save the room in your browser and reopen it from My Spaces.', Art: StyleArt },
];

const FAQ = [
  ['Do I need an account?', 'No. Rooms are saved in this browser. Clearing your browser’s site data removes them, so download a copy from the Save & share step if you want a backup.'],
  ['What files can I upload?', 'A JPG, PNG or PDF floor plan up to 10 MB, like the picture from a rental listing. For a PDF, the first page is used. Your plan never leaves your computer.'],
  ['Does it read sizes from my plan?', 'Yes. 3D-Room reads the room sizes printed on your plan, like 12′ × 14′, to work out its real scale. If there are none, it estimates from the doorways. If the size looks off, type in its square footage to correct it.'],
];

// Messages exactly as the editor shows them.
const PLAN_STEPS = ['Walls found for you', 'Sized from the room sizes printed on it', 'Or type its square footage'];

function UnitsDemo() {
  const { unit: appUnit } = useUnits();
  const [unit, setUnit] = useState(appUnit);
  const rows = [['Sample room', formatSize(6, 5, unit)], ['Wall height', formatLength(2.7, unit)], ['Couch', formatSize(2, 0.9, unit)]];
  return <div className="tile-demo">
    <div className="unit-toggle" role="group" aria-label="Units for this example">{Object.values(UNITS).map(option => <button type="button" key={option.id} className="secondary" aria-pressed={unit === option.id} onClick={() => setUnit(option.id)}>{option.name}</button>)}</div>
    <dl className="tile-list">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
  </div>;
}

export default function Home({ start, navigate }) {
  const { unit } = useUnits();
  return <>
    <section className="hero">
      <div className="hero-copy">
        <p className="hero-kicker">3D-Room</p>
        <h1>Plan your room<br/>in 3D</h1>
        <p className="hero-lede">Upload your floor plan and it’s sized for you. Place furniture at real size and try colors before you move a thing.</p>
        <div className="actions">
          <button className="landing-primary" onClick={start}><span className="cta-label">Create a space</span><span className="cta-arrow" aria-hidden="true"><svg viewBox="0 0 16 16" width="16" height="16"><path d="M3 8h9.5M8.5 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg></span></button>
        </div>
      </div>
      <figure className="hero-figure">
        <HeroRoom3D/>
        <figcaption>The Taupe &amp; Oak sample room, {formatSize(6, 5, unit)} with eight pieces. Drag to look around.</figcaption>
      </figure>
    </section>

    <section className="landing-band landing-section" aria-labelledby="steps-title">
      <Reveal className="landing-heading"><h2 id="steps-title">Three steps. That’s it.</h2></Reveal>
      <ol className="steps-grid">
        {STEPS.map(({ title, body, Art }, index) => <Reveal as="li" key={title} delay={index * 120} className="step-card">
          <span className="step-number">Step {index + 1}</span>
          <h3>{title}</h3>
          <p>{body}</p>
          <div className="step-art"><Art/></div>
        </Reveal>)}
      </ol>
    </section>

    <section className="landing-section" aria-labelledby="features-title">
      <Reveal className="landing-heading">
        <h2 id="features-title">Real sizes, from your own plan.</h2>
        <p>Everything runs in your browser, with nothing to install.</p>
      </Reveal>
      <div className="feature-tiles">
        <Reveal className="feature-tile">
          <h3>Every piece at real size.</h3>
          <p>26 common apartment pieces, each at its true width and depth. Change any piece’s size to match what you own.</p>
          <ul className="tile-list tile-demo">{['sofa', 'bed', 'table', 'bookshelf'].map(type => { const piece = getFurniture(type); return <li key={type}><span className="swatch" aria-hidden="true"><FurnitureTopView type={type} fit/></span>{piece.name}<span className="tile-value">{formatSize(piece.width, piece.depth, unit)}</span></li>; })}</ul>
        </Reveal>
        <Reveal className="feature-tile" delay={100}>
          <h3>Your plan sizes itself.</h3>
          <p>Upload a listing picture or PDF. 3D-Room finds the walls and works out the real size, no measuring needed.</p>
          <ul className="tile-list tile-demo">{PLAN_STEPS.map(step => <li key={step}><span className="saved-dot" aria-hidden="true"/>{step}</li>)}</ul>
        </Reveal>
        <Reveal className="feature-tile">
          <h3>Feet or metres.</h3>
          <p>Switch any time on the Your room step. Every measurement follows.</p>
          <UnitsDemo/>
        </Reveal>
        <Reveal className="feature-tile" delay={100}>
          <h3>Saved in your browser.</h3>
          <p>No account needed. Save a room, then reopen, copy or delete it from My Spaces.</p>
          <div className="saved-chip tile-demo"><span className="saved-dot" aria-hidden="true"/><strong>Saved</strong><span>Reopen it from My Spaces</span></div>
        </Reveal>
      </div>
    </section>

    <section className="landing-band landing-statement" aria-labelledby="statement-title">
      <Reveal>
        <h2 id="statement-title">Try the layout first.<br/>Then move the furniture.</h2>
        <div className="actions">
          <button className="landing-primary" onClick={start}><span className="cta-label">Get started</span><span className="cta-arrow" aria-hidden="true"><svg viewBox="0 0 16 16" width="16" height="16"><path d="M3 8h9.5M8.5 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg></span></button>
          <button className="landing-link" onClick={() => navigate('library')}>See your saved spaces ›</button>
        </div>
      </Reveal>
    </section>

    <section className="faq" aria-labelledby="faq-title">
      <h2 id="faq-title">Questions</h2>
      <div className="faq-list">{FAQ.map(([question, answer]) => <details key={question}>
        <summary>{question}<span aria-hidden="true">+</span></summary>
        <p>{answer}</p>
      </details>)}</div>
    </section>
  </>;
}
