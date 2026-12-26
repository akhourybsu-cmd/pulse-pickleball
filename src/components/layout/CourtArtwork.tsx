/** A single court and ball, clipped to the title band even on tall scoreboards. */
export function CourtArtwork() {
  return (
    <svg className="player-court" aria-hidden="true" focusable="false" viewBox="0 0 340 108" fill="none">
      <g transform="translate(213 50) rotate(-24)">
        <rect x="-154" y="-70" width="308" height="140" fill="#367dc2" fillOpacity=".23" />
        <path d="M-49-70H49V70H-49Z" fill="#66d6cb" fillOpacity=".17" />
        <path d="M-154-70H154V70H-154Z M-49-70V70 M49-70V70 M-154 0H-49 M49 0H154"
          stroke="white" strokeOpacity=".32" strokeWidth="2" />
        <path d="M0-80V80" stroke="#102134" strokeWidth="8" />
        <path d="M-3-80V80" stroke="white" strokeOpacity=".55" strokeWidth="2" />
      </g>
      <g className="player-court-shot">
        <path d="M114 98Q190 -28 248 64Q268 30 295 44" stroke="#ffe5a1" strokeWidth="2"
          strokeLinecap="round" strokeDasharray="4 7" opacity=".76" />
        <g transform="translate(301 46)">
          <g className="player-court-ball">
            <circle r="15" fill="#df931e" />
            <circle cx="-.6" cy="-1.4" r="14" fill="#ffdb55" />
            <path d="M-12-5Q-7-15 4-13" stroke="#fff6c1" strokeWidth="2" strokeLinecap="round" />
            <g fill="#9c6113">
              <circle cx="-3" cy="-3" r="2.6" />
              <circle cx="6" cy="1" r="2.4" />
              <circle cx="-4" cy="7" r="2.4" />
              <ellipse cx="-11" cy="0" rx="1.3" ry="2.5" />
              <ellipse cx="3" cy="-10" rx="2.5" ry="1.5" transform="rotate(24 3 -10)" />
              <ellipse cx="6" cy="10" rx="2.5" ry="1.3" transform="rotate(-28 6 10)" />
              <ellipse cx="12" cy="-4" rx="1" ry="2.3" transform="rotate(-24 12 -4)" />
            </g>
          </g>
        </g>
      </g>
    </svg>
  );
}
