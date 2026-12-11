// Line icons for the navigation, drawn on a 24-unit grid with a 1.8 stroke.

import type { ReactNode, SVGProps } from 'react';

function Icon({ children, ...props }: SVGProps<SVGSVGElement> & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...props}
    >
      {children}
    </svg>
  );
}

export const OverviewIcon = () => (
  <Icon>
    <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
    <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
    <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
    <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
  </Icon>
);

export const LogIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 8v8M8 12h8" />
  </Icon>
);

export const MatchesIcon = () => (
  <Icon>
    <path d="M8 6h12M8 12h12M8 18h12" />
    <circle cx="4" cy="6" r="0.8" />
    <circle cx="4" cy="12" r="0.8" />
    <circle cx="4" cy="18" r="0.8" />
  </Icon>
);

export const GroundsIcon = () => (
  <Icon>
    <ellipse cx="12" cy="13" rx="9" ry="5" />
    <ellipse cx="12" cy="13" rx="4.5" ry="2" />
    <path d="M3 13V9.5C3 7 7 5 12 5s9 2 9 4.5V13" />
  </Icon>
);

export const StatsIcon = () => (
  <Icon>
    <path d="M4 20h16" />
    <path d="M7 16v-5M12 16V6M17 16v-8" />
  </Icon>
);

export const SettingsIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" />
  </Icon>
);

export const PlusIcon = () => (
  <Icon width="16" height="16" strokeWidth={2.2}>
    <path d="M12 5v14M5 12h14" />
  </Icon>
);

/** Hoplog's mark: a ball's seam inside a ground's oval. */
export function HoplogMark({ size = 36 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden>
      <rect width="64" height="64" rx="16" className="fill-brand-800" />
      <ellipse cx="32" cy="34" rx="20" ry="13" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="3" />
      <circle cx="32" cy="30" r="11" fill="#fff" />
      <path d="M32 23.5l5 3.6-1.9 5.9h-6.2l-1.9-5.9z" className="fill-brand-800" />
      <circle cx="47" cy="17" r="4" className="fill-amber-400" />
    </svg>
  );
}
