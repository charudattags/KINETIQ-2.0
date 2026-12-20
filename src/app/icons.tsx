import type { SVGProps } from 'react';

interface IconProps extends SVGProps<SVGSVGElement> {
  size?: number;
}

const base = (size = 22): SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
});

export const IconCamera = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h1.3a2 2 0 0 0 1.6-.8l.7-1A2 2 0 0 1 10.8 3h2.4a2 2 0 0 1 1.6.8l.7 1a2 2 0 0 0 1.6.8h1.4A2.5 2.5 0 0 1 21 8.5v9A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5Z" />
    <circle cx="12" cy="13" r="3.6" />
  </svg>
);

export const IconPlay = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <path d="M8 5.5v13l11-6.5Z" fill="currentColor" stroke="none" />
  </svg>
);

export const IconPause = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <rect x="7" y="5" width="3.6" height="14" rx="1.4" fill="currentColor" stroke="none" />
    <rect x="13.4" y="5" width="3.6" height="14" rx="1.4" fill="currentColor" stroke="none" />
  </svg>
);

export const IconMirror = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <path d="M12 3v18" strokeDasharray="2.4 3.2" />
    <path d="M9 7 4 12l5 5Z" />
    <path d="M15 7l5 5-5 5Z" />
  </svg>
);

export const IconLayers = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <path d="m12 3 8 4.5-8 4.5-8-4.5Z" />
    <path d="m4 12 8 4.5 8-4.5" />
    <path d="m4 16.5 8 4.5 8-4.5" />
  </svg>
);

export const IconGhost = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <path d="M6 20V10a6 6 0 0 1 12 0v10l-2-1.6L14 20l-2-1.6L10 20l-2-1.6Z" />
    <path d="M9.5 9.5h.01M14.5 9.5h.01" strokeWidth="2.6" />
  </svg>
);

export const IconChat = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l2.1-3.2A8.5 8.5 0 1 1 21 11.5Z" />
    <path d="M8.5 11.5h7M8.5 8.5h4.5" />
  </svg>
);

export const IconChart = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <path d="M4 20V5" />
    <path d="M4 20h16" />
    <path d="M7.5 16.5v-4M12 16.5V8M16.5 16.5v-6.5" />
  </svg>
);

export const IconPulse = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <path d="M2 12h4l2.4-6 3.2 12 2.6-8 1.8 2h6" />
  </svg>
);

export const IconUser = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <circle cx="12" cy="8" r="3.6" />
    <path d="M5 20.5c.9-3.6 3.6-5.5 7-5.5s6.1 1.9 7 5.5" />
  </svg>
);

export const IconPlus = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const IconClose = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <path d="m6 6 12 12M18 6 6 18" />
  </svg>
);

export const IconMic = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6" />
  </svg>
);

export const IconVolume = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <path d="M4 10v4h3l4 3.5v-11L7 10Z" />
    <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />
  </svg>
);

export const IconVolumeOff = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <path d="M4 10v4h3l4 3.5v-11L7 10Z" />
    <path d="m15.5 10 4 4M19.5 10l-4 4" />
  </svg>
);

export const IconDownload = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <path d="M12 3v12M7.5 10.5 12 15l4.5-4.5" />
    <path d="M4 20h16" />
  </svg>
);

export const IconSettings = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2.5v3M12 18.5v3M4.2 7l2.6 1.5M17.2 15.5l2.6 1.5M4.2 17l2.6-1.5M17.2 8.5l2.6-1.5" />
  </svg>
);

export const IconCheck = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <path d="m4.5 12.5 5 5 10-11" />
  </svg>
);

export const IconAlert = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <path d="M12 3.5 21 19.5H3Z" />
    <path d="M12 9v4.5M12 16.6h.01" />
  </svg>
);

export const IconChevron = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <path d="m9 5 7 7-7 7" />
  </svg>
);

export const IconRotate = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <path d="M20 12a8 8 0 1 1-2.6-5.9" />
    <path d="M20 4v4.5h-4.5" />
  </svg>
);

export const IconSun = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2M12 19.5v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M2.5 12h2M19.5 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4" />
  </svg>
);

export const IconMoon = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" />
  </svg>
);

export const IconSparkle = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <path d="M12 3.5 13.6 9 19 10.5 13.6 12 12 17.5 10.4 12 5 10.5 10.4 9Z" />
    <path d="M18.5 16.5 19.2 18.8 21.5 19.5 19.2 20.2 18.5 22.5 17.8 20.2 15.5 19.5 17.8 18.8Z" />
  </svg>
);

export const IconTarget = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="3.4" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
  </svg>
);

export const IconArrow = ({ size, ...rest }: IconProps) => (
  <svg {...base(size)} {...rest}>
    <path d="M4 12h15M13.5 6l6 6-6 6" />
  </svg>
);

export const BrandMark = ({ size = 30 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
    <path
      d="M7 31c0-7 4.5-12 11-12h4"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      opacity="0.55"
    />
    <path d="M7 31c0-10 6.5-17 15.5-17H33" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="22.5" cy="19" r="3.4" fill="currentColor" />
    <circle cx="33" cy="14" r="2.1" fill="currentColor" opacity="0.7" />
    <circle cx="7" cy="31" r="2.1" fill="currentColor" opacity="0.7" />
  </svg>
);
