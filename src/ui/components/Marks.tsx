import type { SVGProps } from 'react';

interface MarkProps extends SVGProps<SVGSVGElement> {
  size?: number;
}

const base = (size = 18): SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'square',
  strokeLinejoin: 'miter',
  'aria-hidden': true,
});

export const MarkBrand = ({ size = 26, ...rest }: MarkProps) => (
  <svg {...base(size)} {...rest}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 3v4M12 17v4M3 12h4M17 12h4" />
    <path d="M12 12 17.5 6.5" className="brand-signal" />
    <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
  </svg>
);

export const MarkArrow = ({ size, ...rest }: MarkProps) => (
  <svg {...base(size)} {...rest}>
    <path d="M4 12h15" />
    <path d="m14 7 5 5-5 5" />
  </svg>
);

export const MarkTick = ({ size, ...rest }: MarkProps) => (
  <svg {...base(size)} {...rest}>
    <path d="m5 12.5 4.5 4.5L19 7" />
  </svg>
);

export const MarkCross = ({ size, ...rest }: MarkProps) => (
  <svg {...base(size)} {...rest}>
    <path d="m6 6 12 12M18 6 6 18" />
  </svg>
);

export const MarkTarget = ({ size, ...rest }: MarkProps) => (
  <svg {...base(size)} {...rest}>
    <circle cx="12" cy="12" r="7" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
  </svg>
);
