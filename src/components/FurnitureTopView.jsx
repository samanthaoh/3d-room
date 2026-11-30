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
};

export default function FurnitureTopView({ type, fit = false }) {
  const asset = getFurniture(type);
  const draw = drawings[type];
  if (!asset || !draw) return null;
  return <svg viewBox={`0 0 ${asset.width * 100} ${asset.depth * 100}`} preserveAspectRatio={fit ? 'xMidYMid meet' : 'none'} aria-hidden="true" focusable="false">{draw(asset.color)}</svg>;
}
