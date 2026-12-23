// Poster-style tool icons: thick ink outline, flat brand fills. Hand-drawn SVG, no icon font.
export type IconId = "pdf" | "photos" | "merge" | "soon" | "followback" | "whatsapp" | "split" | "jamaeya" | "wrapped" | "invoice";

const INK = "#1E1B18";

export function ToolIcon({ id, size = 64 }: { id: IconId; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 64 64", "aria-hidden": true as const, fill: "none", stroke: INK, "stroke-width": 3, "stroke-linejoin": "round" as const, "stroke-linecap": "round" as const };
  switch (id) {
    case "pdf":
      return (
        <svg {...common}>
          <path d="M14 6h26l12 12v38a3 3 0 0 1-3 3H14a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3z" fill="#FBF6EA" />
          <path d="M40 6v12h12" fill="#EADFC7" />
          <path d="M18 24h20M18 30h26" stroke-width="2.5" />
          <rect x="6" y="36" width="40" height="17" rx="3" fill="#B5322B" />
          <text x="26" y="49.5" text-anchor="middle" font-family="Lalezar, sans-serif" font-size="14" fill="#FBF6EA" stroke="none" letter-spacing=".5">PDF</text>
        </svg>
      );
    case "photos":
      return (
        <svg {...common}>
          <path d="M6 20a3 3 0 0 1 3-3h14l5 5h27a3 3 0 0 1 3 3v28a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z" fill="#F2B632" />
          <g transform="rotate(-10 30 20)">
            <rect x="18" y="6" width="28" height="24" rx="2" fill="#FBF6EA" />
            <circle cx="38" cy="13" r="3.5" fill="#B5322B" stroke-width="2" />
            <path d="M21 27l8-9 6 6 4-4 5 7" fill="#2F3B2A" stroke-width="2" />
          </g>
          <path d="M6 30h52v23a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z" fill="#D9952A" />
          <path d="M20 43h24" stroke="#FBF6EA" />
        </svg>
      );
    case "merge":
      return (
        <svg {...common}>
          <rect x="5" y="6" width="22" height="20" rx="2" fill="#FBF6EA" />
          <rect x="37" y="6" width="22" height="20" rx="2" fill="#FBF6EA" />
          <path d="M5 13h22M16 6v20M37 13h22M48 6v20" stroke-width="2" />
          <path d="M16 30l10 8M48 30l-10 8" stroke="#B5322B" stroke-width="3.5" />
          <rect x="12" y="38" width="40" height="22" rx="3" fill="#2E7D4F" />
          <path d="M12 45h40M12 52h40M25 38v22M39 38v22" stroke="#FBF6EA" stroke-width="2" />
        </svg>
      );
    case "invoice":
      return (
        <svg {...common}>
          <path d="M12 5h40v51l-6.7-4-6.6 4-6.7-4-6.7 4-6.6-4-6.7 4z" fill="#FBF6EA" /><path d="M12 5h40v12H12z" fill="#141B2D" /><path d="M20 25h24M20 32h24" stroke-width="2.5" /><path d="M20 39h10" stroke="#B5322B" /><circle cx="46" cy="44" r="11" fill="#F2B632" /><path d="M41 44l4 4 7-8" />
        </svg>
      );
    case "wrapped":
      return (
        <svg {...common}>
          <rect x="8" y="24" width="48" height="32" rx="3" fill="#B5322B"/><rect x="5" y="16" width="54" height="11" rx="3" fill="#F2B632"/><path d="M32 16v40" stroke="#FBF6EA" stroke-width="6"/><path d="M32 16v40"/><path d="M32 16c-6-10-18-9-14-2 3 4 14 2 14 2zM32 16c6-10 18-9 14-2-3 4-14 2-14 2z" fill="#F2B632"/><path d="M16 38l3 3 6-7M40 44h10" stroke="#FBF6EA" stroke-width="2.5"/>
        </svg>
      );
    case "jamaeya":
      return (
        <svg {...common}>
          <circle cx="22" cy="44" r="14" fill="#F2B632" /><path d="M22 36v16M18 40c0-3 8-3 8 0s-8 3-8 6 8 3 8 0" stroke-width="2.2" /><rect x="30" y="6" width="28" height="28" rx="6" fill="#FBF6EA" transform="rotate(12 44 20)" /><circle cx="38" cy="14" r="2.6" fill="#B5322B" stroke="none" /><circle cx="50" cy="26" r="2.6" fill="#B5322B" stroke="none" /><circle cx="44" cy="20" r="2.6" fill="#B5322B" stroke="none" />
        </svg>
      );
    case "followback":
      return (
        <svg {...common}>
          <circle cx="20" cy="18" r="8" fill="#F2B632" /><path d="M6 42c0-9 6-14 14-14s14 5 14 14z" fill="#F2B632" /><circle cx="45" cy="22" r="7" fill="#FBF6EA" /><path d="M33 44c0-8 5-12 12-12s12 4 12 12z" fill="#FBF6EA" /><path d="M10 55h40M44 51l6 4-6 4" stroke="#B5322B" /><path d="M24 50l7 9M31 50l-7 9" stroke="#B5322B" stroke-width="3.5" />
        </svg>
      );
    case "whatsapp":
      return (
        <svg {...common}>
          <path d="M8 8h48a4 4 0 0 1 4 4v30a4 4 0 0 1-4 4H26L13 57V46H8a4 4 0 0 1-4-4V12a4 4 0 0 1 4-4z" fill="#2E7D4F" /><path d="M23 39V24a9 9 0 0 1 18 0v15l-4.5-3-4.5 3-4.5-3z" fill="#FBF6EA" /><circle cx="28.5" cy="25" r="1.8" fill="#1E1B18" stroke="none" /><circle cx="35.5" cy="25" r="1.8" fill="#1E1B18" stroke="none" />
        </svg>
      );
    case "split":
      return (
        <svg {...common}>
          <path d="M12 5h34v50l-5.7-4-5.7 4-5.6-4-5.7 4-5.6-4-5.7 4z" fill="#FBF6EA" /><path d="M18 15h22M18 23h22M18 31h13" stroke-width="2.5" /><circle cx="47" cy="45" r="11" fill="#F2B632" /><path d="M47 39v12M43.5 42.5c0-2 7-2 7 .5s-7 2-7 4.5 7 2.5 7 .5" stroke-width="2" />
        </svg>
      );
    case "soon":
      return (
        <svg {...common}>
          <path d="M8 26h48v28a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3z" fill="#2F3B2A" />
          <path d="M8 26l46-12 2 8-46 12z" fill="#FBF6EA" transform="rotate(-8 8 26)" />
          <path d="M14 21l6 9M26 18l6 9M38 15l6 9" stroke-width="3" transform="rotate(-8 8 26)" />
          <path d="M8 36h48" stroke="#F2B632" />
          <circle cx="32" cy="46" r="5" fill="#F2B632" />
        </svg>
      );
  }
}
