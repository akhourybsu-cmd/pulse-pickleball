import { useId } from "react";

/** A shot to the opposite service box. No player data is encoded in this illustration. */
export function SkillCourt() {
  const id = useId();
  return (
    <svg className="skill-court" viewBox="0 0 180 128" aria-hidden="true" focusable="false" fill="none">
      <defs>
        <linearGradient id={id + "court"} x2=".8" y2="1">
          <stop stopColor="#37799a" /><stop offset="1" stopColor="#194461" />
        </linearGradient>
        <radialGradient id={id + "ball"} cx=".35" cy=".22" r=".82">
          <stop stopColor="#fff796" /><stop offset=".65" stopColor="#ffcf42" /><stop offset="1" stopColor="#df8712" />
        </radialGradient>
      </defs>
      <g transform="rotate(-11 90 64)" strokeLinejoin="round">
        <path d="M7 52L132 30L174 76L35 108Z" fill="#0d263b" stroke="#0d263b" strokeWidth="7" />
        <path d="M7 48L132 26L174 72L35 104Z" fill={`url(#${id}court)`} />
        <path d="M52 40L92 33L129 82L85 92Z" fill="#32978e" />
        <path d="M7 48L132 26L174 72L35 104ZM52 40L85 92M92 33L129 82M20 74L68 65M109 56L152 48"
          stroke="white" strokeOpacity=".8" strokeWidth="1.8" />
        <path d="M72 36L107 87V74L72 23Z" fill="#0b2c42" fillOpacity=".86" />
        <path d="M72 23L107 74" stroke="#def9fc" strokeWidth="2.4" />
        <path d="M72 21V38M107 72V89" stroke="#0a2739" strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="134" cy="61" rx="11" ry="6.5" stroke="#ffe098" strokeWidth="2" />
        <ellipse cx="134" cy="61" rx="4.5" ry="2.7" fill="#ffdc57" />
        <path d="M44 81Q80-32 134 61" stroke="#122f43" strokeWidth="5" opacity=".25" strokeLinecap="round" />
        <path d="M44 81Q80-32 134 61" stroke="#ffda6f" strokeDasharray="4 7" strokeWidth="3.5" strokeLinecap="round" />
      </g>
      <g transform="translate(49 82)">
        <ellipse cy="24" rx="19" ry="5" fill="#041828" opacity=".45" />
        <g className="skill-court-ball">
          <circle r="22" fill={`url(#${id}ball)`} stroke="#ffce5f" strokeWidth="1.5"/>
          <path d="M-17-8Q-13-17-3-19" stroke="#fffca3" strokeWidth="2" strokeLinecap="round" />
          <g fill="#a35d0b">
            <circle cx="-8" cy="-7" r="3.5" /><circle cx="6" cy="-10" r="3.1" />
            <circle cx="2" cy="4" r="3.9" /><circle cx="-12" cy="8" r="3" />
            <ellipse cx="16" cy="0" rx="2.5" ry="3.6" /><ellipse cx="8" cy="15" rx="3" ry="2.2" />
            <ellipse cx="-19" cy="0" rx="1.4" ry="3.4" /><ellipse cy="-18" rx="3" ry="1.4" />
          </g>
        </g>
      </g>
    </svg>
  );
}
