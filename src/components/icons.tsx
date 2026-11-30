import type { ReactElement, SVGProps } from 'react';
import type { PspApp, TxnStatus } from '../types';

// One line set: 24 px grid, 1.5 px stroke, round caps and joins.
type IconProps = { className?: string };

const line: SVGProps<SVGSVGElement> = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
};

const DEFAULT = 'h-6 w-6';

export function TickIcon({ className = DEFAULT }: IconProps) {
  return <svg {...line} className={className}><path d="M5.5 12.5l4 4 9-9" /></svg>;
}

export function ClockIcon({ className = DEFAULT }: IconProps) {
  return <svg {...line} className={className}><circle cx="12" cy="12" r="8.25" /><path d="M12 7.75V12l2.75 1.75" /></svg>;
}

export function CrossIcon({ className = DEFAULT }: IconProps) {
  return <svg {...line} className={className}><path d="M7 7l10 10M17 7L7 17" /></svg>;
}

export function CloseIcon({ className = DEFAULT }: IconProps) {
  return <svg {...line} className={className}><path d="M7.5 7.5l9 9M16.5 7.5l-9 9" /></svg>;
}

export function SpeakerOnIcon({ className = DEFAULT }: IconProps) {
  return (
    <svg {...line} className={className}>
      <path d="M4.75 9.75h3l4.5-3.75v12l-4.5-3.75h-3z" /><path d="M15.5 9.25a3.75 3.75 0 010 5.5" /><path d="M17.75 7a7 7 0 010 10" />
    </svg>
  );
}

export function SpeakerOffIcon({ className = DEFAULT }: IconProps) {
  return (
    <svg {...line} className={className}>
      <path d="M4.75 9.75h3l4.5-3.75v12l-4.5-3.75h-3z" /><path d="M16 10l4 4M20 10l-4 4" />
    </svg>
  );
}

export function ChevronUpIcon({ className = DEFAULT }: IconProps) {
  return <svg {...line} className={className}><path d="M7 14.5l5-5 5 5" /></svg>;
}

export function HomeIcon({ className = DEFAULT }: IconProps) {
  return <svg {...line} className={className}><path d="M4.75 10.5L12 4.75l7.25 5.75v8a1 1 0 01-1 1h-4.5v-5.5h-3.5v5.5h-4.5a1 1 0 01-1-1z" /></svg>;
}

export function PaymentsIcon({ className = DEFAULT }: IconProps) {
  return (
    <svg {...line} className={className}>
      <path d="M6.75 4.75h10.5v14.5l-2.25-1.5-1.75 1.5-1.25-1.5-1.25 1.5-1.75-1.5-2.25 1.5z" /><path d="M9.5 9h5M9.5 12.5h5" />
    </svg>
  );
}

export function SimulatorIcon({ className = DEFAULT }: IconProps) {
  return (
    <svg {...line} className={className}>
      <path d="M5 7.5h9M18 7.5h1M5 16.5h1M10 16.5h9" /><circle cx="16" cy="7.5" r="2" /><circle cx="8" cy="16.5" r="2" />
    </svg>
  );
}

export function MoreIcon({ className = DEFAULT }: IconProps) {
  return (
    <svg {...line} className={className}>
      <circle cx="6.5" cy="12" r="1.25" /><circle cx="12" cy="12" r="1.25" /><circle cx="17.5" cy="12" r="1.25" />
    </svg>
  );
}

export function SunIcon({ className = DEFAULT }: IconProps) {
  return (
    <svg {...line} className={className}>
      <circle cx="12" cy="12" r="3.75" />
      <path d="M12 3.75v1.5M12 18.75v1.5M3.75 12h1.5M18.75 12h1.5M6.2 6.2l1.05 1.05M16.75 16.75l1.05 1.05M6.2 17.8l1.05-1.05M16.75 7.25l1.05-1.05" />
    </svg>
  );
}

export function MoonIcon({ className = DEFAULT }: IconProps) {
  return <svg {...line} className={className}><path d="M18.75 14.25A7.25 7.25 0 019.75 5.25a7.25 7.25 0 109 9z" /></svg>;
}

export function GlobeIcon({ className = DEFAULT }: IconProps) {
  return (
    <svg {...line} className={className}>
      <circle cx="12" cy="12" r="8.25" /><path d="M3.75 12h16.5M12 3.75c2.25 2.4 3.25 5.15 3.25 8.25S14.25 17.85 12 20.25C9.75 17.85 8.75 15.1 8.75 12S9.75 6.15 12 3.75z" />
    </svg>
  );
}

const STATUS: Record<TxnStatus, { cls: string; Icon: (p: IconProps) => ReactElement }> = {
  RECEIVED: { cls: 'bg-ok/10 text-ok', Icon: TickIcon },
  PENDING: { cls: 'bg-wait/10 text-wait', Icon: ClockIcon },
  FAILED: { cls: 'bg-no/10 text-no', Icon: CrossIcon },
};

// Small icon chip plus the stored status word, so status reads without colour.
export function StatusMark({ status }: { status: TxnStatus }) {
  const { cls, Icon } = STATUS[status];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full py-0.5 pl-1 pr-2 text-caption font-medium ${cls}`}>
      <Icon className="h-4 w-4" />
      {status}
    </span>
  );
}

const MONOGRAM: Record<PspApp, string> = { PhonePe: 'Pe', GPay: 'G', Paytm: 'P', BHIM: 'B' };

// Neutral circular monogram for a payment app. Not a brand logo.
export function AppMark({ psp, size = 'md' }: { psp: PspApp; size?: 'sm' | 'md' }) {
  const dims = size === 'sm' ? 'h-8 w-8 text-caption' : 'h-10 w-10 text-label';
  return (
    <span
      role="img"
      aria-label={psp}
      className={`inline-flex shrink-0 items-center justify-center rounded-full border border-line bg-raised font-medium text-muted ${dims}`}
    >
      {MONOGRAM[psp]}
    </span>
  );
}
