// A few SF Symbols–style line icons, drawn at 1.75 stroke to match the system weight.
type P = { size?: number; className?: string };
const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
});

export const ChevronRight = ({ size = 14, className }: P) => (
  <svg {...base(size)} className={className} strokeWidth={2.25}>
    <path d="M9 5l7 7-7 7" />
  </svg>
);
export const ChevronLeft = ({ size = 18, className }: P) => (
  <svg {...base(size)} className={className} strokeWidth={2.25}>
    <path d="M15 5l-7 7 7 7" />
  </svg>
);
export const ChevronDown = ({ size = 12, className }: P) => (
  <svg {...base(size)} className={className} strokeWidth={2.5}>
    <path d="M5 9l7 7 7-7" />
  </svg>
);
export const Close = ({ size = 14, className }: P) => (
  <svg {...base(size)} className={className} strokeWidth={2.5}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);
export const Calendar = ({ size = 16, className }: P) => (
  <svg {...base(size)} className={className}>
    <rect x="3.5" y="5" width="17" height="15" rx="3" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </svg>
);
export const Court = ({ size = 16, className }: P) => (
  <svg {...base(size)} className={className}>
    <rect x="4" y="3.5" width="16" height="17" rx="1.5" />
    <path d="M4 12h16M8 3.5v17M16 3.5v17M8 7.5h8M8 16.5h8" />
  </svg>
);
export const People = ({ size = 16, className }: P) => (
  <svg {...base(size)} className={className}>
    <circle cx="9" cy="8" r="3.2" />
    <path d="M3 19c.6-3.3 3-5 6-5s5.4 1.7 6 5" />
    <circle cx="17" cy="9" r="2.4" />
    <path d="M16.5 14.2c2.4.2 4 1.7 4.5 4.3" />
  </svg>
);
export const Trophy = ({ size = 16, className }: P) => (
  <svg {...base(size)} className={className}>
    <path d="M7 4h10v5a5 5 0 01-10 0V4zM7 6H4.5a2.5 2.5 0 002.7 3.5M17 6h2.5a2.5 2.5 0 01-2.7 3.5M12 14v3M8.5 20h7M9.5 17h5" />
  </svg>
);
export const ExternalLink = ({ size = 13, className }: P) => (
  <svg {...base(size)} className={className} strokeWidth={2}>
    <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5" />
  </svg>
);
