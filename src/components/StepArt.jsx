// Small line drawings for the three steps on the home page, in the app's own palette.
const INK = '#28382e';
const MUTED = '#a3ad98';
const LINE = '#dde3d6';
const ACCENT = '#597854';
const WARN = '#984639';
const FONT = 'Inter, system-ui, sans-serif';

function Chip({ x, y, text, color = INK }) {
  const width = text.length * 6.6 + 24;
  return <g>
    <rect x={x} y={y} width={width} height={24} rx={12} fill="#ffffff" stroke={LINE}/>
    <text x={x + width / 2} y={y + 16} textAnchor="middle" fontSize={12} fontWeight={500} fill={color} fontFamily={FONT}>{text}</text>
  </g>;
}

export function UploadArt() {
  return <svg viewBox="36 10 328 264" role="img" aria-label="A floor plan image attached as a reference">
    <rect x={40} y={30} width={320} height={240} rx={14} fill="#ffffff" stroke={LINE}/>
    <rect x={78} y={58} width={244} height={176} rx={6} fill="#f6f7f2" stroke={LINE}/>
    <path d="M100 82H300V212H100Z M200 82V150 M200 180V212 M150 212V196" fill="none" stroke={INK} strokeWidth={4}/>
    <path d="M100 82H300V212H100Z" fill="none" stroke={ACCENT} strokeWidth={1.5} strokeDasharray="6 5" transform="translate(-6 -6)"/>
    <Chip x={140} y={16} text="my-plan.png" color={ACCENT}/>
  </svg>;
}

export function FurnishArt() {
  return <svg viewBox="36 10 328 264" role="img" aria-label="A furnished room where one chair is flagged for overlapping the table">
    <rect x={40} y={30} width={320} height={240} rx={14} fill="#ffffff" stroke={LINE}/>
    <rect x={80} y={70} width={240} height={160} fill="#efe4d3"/>
    <path d="M80 70H320V230H80Z" fill="none" stroke={INK} strokeWidth={5}/>
    <rect x={96} y={82} width={110} height={40} rx={6} fill="#b8c3ab"/>
    <rect x={218} y={150} width={60} height={42} rx={4} fill="#b58b62"/>
    <rect x={262} y={140} width={26} height={26} rx={4} fill="#ba9874" stroke={WARN} strokeWidth={2.5}/>
    <rect x={206} y={160} width={22} height={22} rx={4} fill="#ba9874"/>
    <circle cx={290} cy={96} r={14} fill="#6c8852"/>
    <Chip x={150} y={204} text="Chair 2 overlaps Table 1" color={WARN}/>
  </svg>;
}

export function StyleArt() {
  return <svg viewBox="36 10 328 264" role="img" aria-label="A room corner with wall color swatches and a saved badge">
    <rect x={40} y={30} width={320} height={240} rx={14} fill="#ffffff" stroke={LINE}/>
    <path d="M70 52L150 100V196L70 236Z" fill="#dfe7d6"/>
    <path d="M150 100H330V196H150Z" fill="#e5e9dc"/>
    <path d="M70 236L150 196H330V246H70Z" fill="#d9bf98"/>
    <path d="M70 52L150 100H330M150 100V196M70 236L150 196H330" fill="none" stroke={MUTED}/>
    <rect x={186} y={150} width={84} height={34} rx={6} fill="#b8c3ab"/>
    {['#e5e9dc', '#adc3b0', '#d8c3a5', '#c9cfd6'].map((color, index) => <circle key={color} cx={200 + index * 30} cy={70} r={11} fill={color} stroke={index === 1 ? INK : LINE} strokeWidth={index === 1 ? 2 : 1}/>)}
    <Chip x={90} y={226} text="Saved to My spaces" color={ACCENT}/>
  </svg>;
}
