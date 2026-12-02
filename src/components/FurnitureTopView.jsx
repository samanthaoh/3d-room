import { getFurniture } from '../room/furniture.js';

// Top-down drawings of each piece for the 2D floor plan, in centimetres, with the back of
// the piece at the top. Colors match the 3D models.
const OAK = '#d4b28a';
const OAK_EDGE = '#b48b62';
const LINEN = '#f3efe6';
const OAT = '#e3d8c4';
const PAINTED = '#f1eee6';
const SHADE = 'rgba(40, 45, 35, 0.12)';

function Grain({ width, height, count = 5, inset = 2 }) {
  return Array.from({ length: count }, (_, index) => {
    const y = inset + (height - inset * 2) * (index + 0.5) / count;
    const wave = (index % 2 ? 1 : -1) * Math.min(1.2, height / 30);
    return <path key={index} d={`M${inset} ${y} C ${width * 0.3} ${y + wave}, ${width * 0.6} ${y - wave}, ${width - inset} ${y + wave / 2}`} fill="none" stroke={OAK_EDGE} strokeOpacity="0.28" strokeWidth="0.5"/>;
  });
}

const drawings = {
  sofa: color => <>
    <rect x="0" y="0" width="200" height="90" rx="9" fill="#a9b69b"/>
    <rect x="15" y="1" width="170" height="20" rx="6" fill="#b2bea5"/>
    {[0, 183].map(x => <rect key={x} x={x} y="0" width="17" height="90" rx="7" fill={color}/>)}
    {[19, 101].map(x => <rect key={x} x={x} y="23" width="80" height="63" rx="6" fill="#c4ceb8" stroke={SHADE} strokeWidth="0.8"/>)}
    <rect x="26" y="15" width="36" height="28" rx="7" fill="#c98f6e" transform="rotate(-9 44 29)"/>
    <rect x="138" y="15" width="34" height="27" rx="7" fill={OAT} transform="rotate(8 155 28)"/>
  </>,
  bed: color => <>
    <rect x="0" y="0" width="160" height="210" rx="3" fill={OAK}/>
    <rect x="0" y="0" width="160" height="6" fill={OAK_EDGE}/>
    <rect x="5" y="8" width="150" height="198" rx="5" fill={LINEN}/>
    {[14, 86].map(x => <rect key={x} x={x} y="14" width="60" height="34" rx="9" fill="#faf7f0" stroke={SHADE} strokeWidth="0.8"/>)}
    <rect x="2" y="62" width="156" height="144" rx="6" fill={color}/>
    <rect x="2" y="62" width="156" height="18" rx="4" fill="#eef0e8"/>
    <rect x="1" y="160" width="158" height="42" rx="3" fill={OAT}/>
    {[168, 194].map(y => <line key={y} x1="1" x2="159" y1={y} y2={y} stroke="#cdbfa6" strokeWidth="1.2"/>)}
  </>,
  table: () => <>
    <rect x="0.6" y="0.6" width="118.8" height="73.8" rx="2" fill={OAK} stroke={OAK_EDGE} strokeWidth="1.2"/>
    <Grain width={120} height={75} count={6}/>
  </>,
  chair: color => <>
    <rect x="2" y="5" width="46" height="44" rx="4" fill={OAK} stroke={OAK_EDGE} strokeWidth="0.8"/>
    <rect x="5" y="10" width="40" height="36" rx="6" fill={color === '#ba9874' ? OAT : color}/>
    <rect x="0" y="0" width="50" height="7" rx="2.5" fill={OAK_EDGE}/>
  </>,
  dresser: () => <>
    <rect x="0" y="0" width="120" height="50" rx="1.5" fill={PAINTED}/>
    <rect x="0.5" y="0.5" width="119" height="46" rx="1.5" fill={OAK} stroke={OAK_EDGE} strokeWidth="0.8"/>
    <Grain width={120} height={46} count={4}/>
    <rect x="3" y="46.5" width="114" height="2.5" fill={OAK_EDGE}/>
    {[32, 88].map(x => <circle key={x} cx={x} cy="49" r="1.4" fill={OAK_EDGE}/>)}
  </>,
  bookshelf: () => <>
    <rect x="0.5" y="0.5" width="89" height="34" rx="1" fill={OAK} stroke={OAK_EDGE} strokeWidth="0.8"/>
    <Grain width={90} height={35} count={3}/>
    <line x1="3" x2="87" y1="32.5" y2="32.5" stroke={OAK_EDGE} strokeWidth="1"/>
  </>,
  plant: color => <>
    <circle cx="25" cy="25" r="18" fill="#e9e3d8" stroke="#d6cdbd" strokeWidth="1"/>
    <circle cx="25" cy="25" r="14" fill="#4a3b2e"/>
    {Array.from({ length: 9 }, (_, index) => {
      const angle = index * 40 + (index % 2) * 12;
      const fill = ['#4f7038', '#5d7f43', color][index % 3];
      return <ellipse key={index} cx="25" cy="13" rx="5.5" ry={9 + (index % 3)} fill={fill} transform={`rotate(${angle} 25 25)`}/>;
    })}
  </>,
  painting: color => <>
    <rect x="0.5" y="0.5" width="89" height="29" rx="1" fill={OAK_EDGE}/>
    <rect x="3" y="2.5" width="84" height="25" fill={LINEN}/>
    <rect x="8" y="5" width="22" height="20" fill={color}/>
    <circle cx="50" cy="15" r="8" fill="#c98f6e"/>
    <rect x="66" y="7" width="14" height="16" fill={OAT}/>
  </>,
};

Object.assign(drawings, {
  sectional: color => <>
    <path d="M0 0 H264 V193 H170 V95 H0 Z" fill="#b7ae9c"/>
    <rect x="0" y="0" width="264" height="18" rx="6" fill={color}/>
    <rect x="0" y="0" width="16" height="95" rx="7" fill={color}/>
    <rect x="248" y="0" width="16" height="193" rx="7" fill={color}/>
    {[18, 88].map(x => <rect key={x} x={x} y="22" width="68" height="70" rx="6" fill="#d8d2c4" stroke={SHADE} strokeWidth="0.8"/>)}
    <rect x="172" y="22" width="74" height="168" rx="6" fill="#d8d2c4" stroke={SHADE} strokeWidth="0.8"/>
    <rect x="24" y="14" width="34" height="26" rx="7" fill={OAT} transform="rotate(-9 41 27)"/>
  </>,
  armchair: color => <>
    <rect x="0" y="0" width="84" height="89" rx="9" fill={color}/>
    <rect x="13" y="1" width="58" height="16" rx="6" fill="#e0c7ae"/>
    <rect x="15" y="19" width="54" height="66" rx="6" fill="#e3ceb8" stroke={SHADE} strokeWidth="0.8"/>
  </>,
  coffeeTable: () => <>
    <rect x="0.6" y="0.6" width="120.8" height="59.8" rx="2" fill={OAK} stroke={OAK_EDGE} strokeWidth="1.2"/>
    <Grain width={122} height={61} count={5}/>
    <rect x="17" y="21" width="26" height="19" rx="1" fill="#56636b"/>
    <circle cx="92" cy="30" r="10" fill="#ede6d8" stroke="#d6cdbd" strokeWidth="1"/>
  </>,
  sideTable: () => <>
    <rect x="0.6" y="0.6" width="49.8" height="49.8" rx="2" fill={OAK} stroke={OAK_EDGE} strokeWidth="1"/>
    <Grain width={51} height={51} count={3}/>
    <circle cx="33" cy="30" r="5" fill="#c98f6e"/>
  </>,
  tvStand: color => <>
    <rect x="0.6" y="0.6" width="150.8" height="39.8" rx="1.5" fill={OAK} stroke={OAK_EDGE} strokeWidth="1"/>
    <Grain width={152} height={41} count={3}/>
    <rect x="14" y="13" width="124" height="4" rx="1" fill={color}/>
    <rect x="59" y="10" width="34" height="14" rx="1.5" fill={color} opacity="0.85"/>
  </>,
  rug: color => <>
    <rect x="0" y="0" width="244" height="305" fill={color}/>
    <rect x="12" y="12" width="220" height="281" fill="none" stroke="#ece3d3" strokeWidth="10"/>
    {[70, 122, 174].map(x => <line key={x} x1={x} x2={x} y1="32" y2="273" stroke="#c8b89d" strokeWidth="2" strokeDasharray="6 8"/>)}
  </>,
  floorLamp: color => <>
    <circle cx="20.5" cy="20.5" r="20" fill={color} stroke="#d8d0c2" strokeWidth="1.2"/>
    <circle cx="20.5" cy="20.5" r="15" fill="#fffaf0"/>
    <circle cx="20.5" cy="20.5" r="2" fill="#3b3b3b"/>
  </>,
  nightstand: () => <>
    <rect x="0.5" y="0.5" width="55" height="42" rx="1.5" fill={OAK} stroke={OAK_EDGE} strokeWidth="0.8"/>
    <Grain width={56} height={43} count={3}/>
    <circle cx="28" cy="40.5" r="1.4" fill={OAK_EDGE}/>
  </>,
  wardrobe: () => <>
    <rect x="0.5" y="0.5" width="101" height="60" rx="1" fill={OAK} stroke={OAK_EDGE} strokeWidth="0.8"/>
    <Grain width={102} height={61} count={4}/>
    <rect x="1" y="57" width="100" height="3.5" fill={PAINTED}/>
    <line x1="51" x2="51" y1="57" y2="61" stroke={OAK_EDGE} strokeWidth="0.8"/>
  </>,
  roundTable: () => <>
    <circle cx="53.5" cy="53.5" r="52.8" fill={OAK} stroke={OAK_EDGE} strokeWidth="1.2"/>
    {[30, 45, 60, 75].map(y => <path key={y} d={`M${53.5 - Math.sqrt(52 ** 2 - (y - 53.5) ** 2) + 4} ${y} Q 53.5 ${y + 2} ${53.5 + Math.sqrt(52 ** 2 - (y - 53.5) ** 2) - 4} ${y}`} fill="none" stroke={OAK_EDGE} strokeOpacity="0.28" strokeWidth="0.6"/>)}
  </>,
  barStool: () => <>
    <circle cx="21.5" cy="21.5" r="18.5" fill={OAK} stroke={OAK_EDGE} strokeWidth="1"/>
    <rect x="3" y="3" width="37" height="37" rx="4" fill="none" stroke={OAK_EDGE} strokeOpacity="0.5" strokeWidth="1.2"/>
  </>,
  kitchenIsland: color => <>
    <rect x="0" y="0" width="122" height="61" rx="1.5" fill={color}/>
    <rect x="0.6" y="0.6" width="120.8" height="59.8" rx="1.5" fill="#cfa77a" stroke={OAK_EDGE} strokeWidth="1"/>
    {Array.from({ length: 11 }, (_, index) => <line key={index} x1={10 + index * 10.2} x2={10 + index * 10.2} y1="1" y2="60" stroke={OAK_EDGE} strokeOpacity="0.35" strokeWidth="0.8"/>)}
  </>,
  fridge: color => <>
    <rect x="0.5" y="0.5" width="75" height="78" rx="3" fill={color} stroke="#9ea2a5" strokeWidth="1"/>
    <rect x="3" y="70" width="70" height="7" rx="1.5" fill="#b4b8bb"/>
    <rect x="8" y="77" width="22" height="2" fill="#4a4d50"/>
  </>,
});

// Pieces drawn like another piece, stretched to their own size.
const drawnAs = { loveseat: 'sofa', twinBed: 'bed', fullBed: 'bed', kingBed: 'bed', diningTable6: 'table' };

export default function FurnitureTopView({ type, fit = false }) {
  const asset = getFurniture(type);
  const base = getFurniture(drawnAs[type] ?? type);
  const draw = drawings[base?.type];
  if (!asset || !draw) return null;
  // Each drawing is in centimetres of its catalog size; the box around it sets the real size.
  return <svg viewBox={`0 0 ${base.width * 100} ${base.depth * 100}`} preserveAspectRatio={fit ? 'xMidYMid meet' : 'none'} aria-hidden="true" focusable="false">{draw(asset.color)}</svg>;
}
