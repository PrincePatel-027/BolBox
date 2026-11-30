import type { ReactElement, SVGProps } from 'react';
import type { TxnStatus } from '../types';

type IconProps = { className?: string };

const stroke: SVGProps<SVGSVGElement> = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
};

export function TickIcon({ className = 'h-5 w-5' }: IconProps) {
  return <svg {...stroke} className={className}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
}

export function ClockIcon({ className = 'h-5 w-5' }: IconProps) {
  return <svg {...stroke} className={className}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>;
}

export function CrossIcon({ className = 'h-5 w-5' }: IconProps) {
  return <svg {...stroke} className={className}><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg>;
}

export function SpeakerOnIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg {...stroke} className={className}>
      <path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" /><path d="M15.5 9a4 4 0 010 6" /><path d="M18 6.5a7.5 7.5 0 010 11" />
    </svg>
  );
}

export function SpeakerOffIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg {...stroke} className={className}>
      <path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" /><path d="M16 9.5l5 5M21 9.5l-5 5" />
    </svg>
  );
}

export function ChevronUpIcon({ className = 'h-5 w-5' }: IconProps) {
  return <svg {...stroke} className={className}><path d="M6 15l6-6 6 6" /></svg>;
}

const STATUS_STYLE: Record<TxnStatus, { cls: string; Icon: (p: IconProps) => ReactElement }> = {
  RECEIVED: { cls: 'bg-got-tint text-got', Icon: TickIcon },
  PENDING: { cls: 'bg-wait-tint text-wait', Icon: ClockIcon },
  FAILED: { cls: 'bg-no-tint text-no', Icon: CrossIcon },
};

// Icon + the stored status word, so status reads without colour.
export function StatusMark({ status }: { status: TxnStatus }) {
  const { cls, Icon } = STATUS_STYLE[status];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-sm font-bold ${cls}`}>
      <Icon className="h-4 w-4" />
      {status}
    </span>
  );
}
