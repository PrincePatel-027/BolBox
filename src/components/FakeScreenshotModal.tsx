import { useMemo } from 'react';

// A customer-side "paid" screen for the fraud demo. Writes nothing anywhere.
// Deliberately styled like another app (system font, its own green), not like BolBox.
export type FakeScreenshotModalProps = {
  open: boolean;
  onClose: () => void;
};

function fakeDetails() {
  const now = new Date();
  const when = now.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true,
  });
  let id = '';
  for (let i = 0; i < 12; i++) id += Math.floor(Math.random() * 10);
  return { when, id };
}

export default function FakeScreenshotModal({ open, onClose }: FakeScreenshotModalProps) {
  const details = useMemo(() => (open ? fakeDetails() : null), [open]);
  if (!open || !details) return null;

  return (
    <div
      className="fixed inset-0 z-modal flex flex-col items-center overflow-y-auto bg-neutral-50 px-6 pb-10 pt-16 text-slate-900 [font-family:system-ui,sans-serif]"
      onClick={onClose}
    >
      <span className="absolute right-3 top-3 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
        demo spoof screen
      </span>

      <svg viewBox="0 0 64 64" className="h-24 w-24" aria-hidden="true">
        <circle cx="32" cy="32" r="32" fill="#16a34a" />
        <path d="M18 33l9 9 19-20" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>

      <p className="mt-6 text-5xl font-bold tabular-nums">₹500</p>
      <p className="mt-2 text-xl font-semibold text-green-700">Paid Successfully</p>
      <p className="mt-1 text-base text-slate-600">to Sharma Kirana Store</p>

      <dl className="mt-8 w-full max-w-sm divide-y divide-slate-200 rounded-2xl border border-slate-200 text-sm">
        <div className="flex justify-between gap-4 px-4 py-3">
          <dt className="text-slate-500">Date &amp; time</dt>
          <dd className="font-medium">{details.when}</dd>
        </div>
        <div className="flex justify-between gap-4 px-4 py-3">
          <dt className="text-slate-500">UPI transaction ID</dt>
          <dd className="font-medium tabular-nums">{details.id}</dd>
        </div>
        <div className="flex justify-between gap-4 px-4 py-3">
          <dt className="text-slate-500">Paid from</dt>
          <dd className="font-medium">XXXX XXXX 4821</dd>
        </div>
      </dl>

      <p className="mt-10 text-sm text-slate-500">Tap anywhere to close</p>
    </div>
  );
}
