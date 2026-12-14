/**
 * Illustration de marque : la voiture citron et ses quatre passagers, entre
 * la ville et la brousse (baobab). Décor, ignoré des lecteurs d'écran.
 */
export function RoadScene({ className }: { className?: string }) {
  return (
    <svg viewBox="0 14 698 96" className={className} aria-hidden="true">
      <g fill="#E6E5F3" fillOpacity="0.16">
        <rect x="0" y="50" width="34" height="46" />
        <rect x="38" y="26" width="26" height="70" />
        <rect x="68" y="58" width="40" height="38" />
        <rect x="112" y="38" width="22" height="58" />
        <rect x="140" y="26" width="8" height="70" />
        <circle cx="144" cy="26" r="6" />
        <rect x="152" y="66" width="44" height="30" />
        <rect x="200" y="48" width="24" height="48" />
        <rect x="470" y="78" width="26" height="18" />
        <path d="M465 79L483 62L501 79Z" />
        <rect x="508" y="80" width="22" height="16" />
        <path d="M503 81L519 66L535 81Z" />
        <path d="M586 96Q590 72 588 52L604 52Q602 72 608 96Z" />
        <ellipse cx="566" cy="35" rx="15" ry="6" />
        <ellipse cx="598" cy="27" rx="12" ry="6" />
        <ellipse cx="630" cy="35" rx="16" ry="6" />
      </g>
      <g fill="none" stroke="#E6E5F3" strokeOpacity="0.16" strokeWidth="5" strokeLinecap="round">
        <path d="M591 54Q580 42 566 37" />
        <path d="M596 52Q596 38 598 30" />
        <path d="M601 54Q614 42 630 37" />
        <path d="M650 96L654 84M662 96L662 82M674 96L670 85" />
      </g>
      <line x1="0" y1="96" x2="698" y2="96" stroke="#E6E5F3" strokeOpacity="0.35" strokeWidth="2" />
      <line
        x1="0"
        y1="104"
        x2="698"
        y2="104"
        stroke="#C9F04B"
        strokeOpacity="0.55"
        strokeWidth="3"
        strokeDasharray="14 12"
      />
      <g stroke="#C9F04B" strokeWidth="3" strokeLinecap="round">
        <line x1="236" y1="60" x2="266" y2="60" />
        <line x1="246" y1="72" x2="270" y2="72" />
        <line x1="240" y1="84" x2="268" y2="84" />
      </g>
      <g transform="translate(280 32)">
        <path
          d="M0 44Q0 34 10 32L28 30L44 12Q48 8 56 8L98 8Q106 8 110 14L124 30L134 32Q142 34 142 44L142 50Q142 54 138 54L4 54Q0 54 0 50Z"
          fill="#C9F04B"
        />
        <path d="M48 28L57 14L76 14L76 28Z" fill="#15142C" />
        <path d="M80 14L100 14Q104 14 106 18L113 28L80 28Z" fill="#15142C" />
        <g fill="#F6F6F1">
          <circle cx="61" cy="22" r="4" />
          <circle cx="70" cy="22" r="4" />
          <circle cx="88" cy="22" r="4" />
          <circle cx="99" cy="22" r="4" />
        </g>
        <circle cx="30" cy="54" r="10" fill="#15142C" />
        <circle cx="30" cy="54" r="4" fill="#E6E5F3" />
        <circle cx="112" cy="54" r="10" fill="#15142C" />
        <circle cx="112" cy="54" r="4" fill="#E6E5F3" />
      </g>
    </svg>
  );
}
