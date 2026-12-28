import { useId } from 'react';

/** Original vector artwork. No remote images or player data. */
export function AssessmentArtwork() {
  const id = useId();
  const fill = (name: string) => `url(#${id}-${name})`;
  const face = 'M-74 -116 Q-72 -139 -49 -142 Q0 -148 49 -142 Q72 -139 74 -116 L76 -4 Q76 24 52 43 L17 71 H-17 L-52 43 Q-76 24 -76 -4 Z';
  const holes = [
    [-21,-38,8,4,-25], [12,-42,8,4,14], [35,-23,6,8,-31], [-39,-15,5,8,24],
    [-9,-16,9,9,-9], [16,0,9,9,-12], [-23,13,8,9,-21], [43,9,4,8,16],
    [1,29,9,7,1], [30,31,7,4,-42], [-26,36,6,4,34],
  ];
  return <svg className="skill-art" viewBox="0 0 420 350" fill="none" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={id+'-face'} x1="0" x2=".88" y2="1">
        <stop stopColor="#44716f"/><stop offset=".5" stopColor="#173444"/><stop offset="1" stopColor="#0b1823"/>
      </linearGradient>
      <linearGradient id={id+'-rim'} x1="0" x2="1" y2=".5">
        <stop stopColor="#9d6521"/><stop offset=".35" stopColor="#fff0a6"/><stop offset=".62" stopColor="#d9993c"/><stop offset="1" stopColor="#ffdb82"/>
      </linearGradient>
      <radialGradient id={id+'-ball'} cx=".3" cy=".24" r=".78">
        <stop stopColor="#f5ffbd"/><stop offset=".5" stopColor="#ddf85c"/><stop offset=".83" stopColor="#b7da2e"/><stop offset="1" stopColor="#71a62a"/>
      </radialGradient>
      <linearGradient id={id+'-hole'} x1="0" y1=".2" x2=".35" y2="1">
        <stop stopColor="#174131"/><stop offset=".58" stopColor="#405d1a"/><stop offset="1" stopColor="#81a918"/>
      </linearGradient>
      <pattern id={id+'-weave'} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
        <path d="M0 0H5M0 0V5" stroke="#97f5e7" opacity=".21" strokeWidth="1.3"/>
      </pattern>
    </defs>
    <g stroke="#7de9d8" strokeWidth="1.5">
      <path opacity=".19" d="M22 249L302 14L447 100M100 315L393 65M160 131L359 288M76 204L278 350M269 41L447 155" />
      <path opacity=".32" d="M4 294L147 174M85 321L223 205M232 331L394 195" strokeDasharray="3 6"/>
      <path d="M53 272L143 197M111 303L208 220M296 289L399 202" strokeWidth="3" strokeLinecap="round"/>
    </g>
    <g transform="translate(239 171) rotate(33)" style={{filter:'drop-shadow(8px 13px 11px #040d18aa)'}}>
      <rect x="-17" y="51" width="34" height="135" rx="8" fill="#0d1b27" stroke="#678082" strokeWidth="2"/>
      {Array.from({length:9},(_,n)=><path key={n} d={`M-16 ${78+n*11} l32 12`} stroke="#40525b" strokeWidth="3"/>)}
      <rect x="-20" y="174" width="40" height="14" rx="5" fill={fill('rim')}/>
      <path d={face} transform="translate(6 6)" fill="#081920" stroke="#0d2029" strokeWidth="11"/>
      <path d={face} fill={fill('face')} stroke={fill('rim')} strokeWidth="6"/>
      <path d={face} fill={fill('weave')}/>
      <path d={face} transform="translate(0 -2) scale(.92)" stroke="#c9f7e4" opacity=".35"/>
      <path d="M-66 -28H-24L-12 -57L4 -7L14 -35L20 -28H66" stroke={fill('rim')} strokeWidth="4" strokeLinejoin="round"/>
      <path d="M-20 69H20" stroke={fill('rim')} strokeWidth="10"/>
    </g>
    <g className="skill-art-ball">
      <g transform="translate(132 145) rotate(-17)" style={{filter:'drop-shadow(8px 13px 7px #05141bbb)'}}>
        <circle r="51" fill={fill('ball')} stroke="#e7fa8b" strokeWidth="1"/>
        {holes.map(([x,y,rx,ry,a])=><ellipse key={x} rx={rx} ry={ry} transform={`translate(${x} ${y}) rotate(${a})`} fill={fill('hole')} stroke="#e6f575" strokeWidth="1.4"/>)}
      </g>
    </g>
  </svg>;
}
