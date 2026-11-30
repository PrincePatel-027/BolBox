import { useMemo } from 'react';

// A customer-side "paid" screen for the fraud demo. Writes nothing anywhere.
// Deliberately styled like a generic payment app's success screen (system font, its own
// green tick), not like BolBox.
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
      className="fixed inset-0 z-modal flex flex-col items-center overflow-y-auto bg-card px-6 pb-10 pt-16 text-fg [font-family:system-ui,sans-serif]"
      onClick={onClose}
    >
      <span className="absolute right-3 top-3 rounded-full bg-raised px-2 py-0.5 text-caption text-muted">
        demo spoof screen
      </span>

      <svg viewBox="0 0 64 64" className="h-24 w-24 text-spoof" aria-hidden="true">
        <circle cx="32" cy="32" r="32" fill="currentColor" />
        <path d="M19 33l9 9 18-19" fill="none" stroke="rgb(var(--card))" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>

      <p className="mt-6 text-hero font-medium">₹500</p>
      <p className="mt-2 text-title font-medium text-spoof">Paid Successfully</p>
      <p className="mt-1 text-body text-muted">to Sharma Kirana Store</p>

      <dl className="mt-8 w-full max-w-sm divide-y divide-line rounded-card border border-line text-body">
        <div className="flex justify-between gap-4 px-4 py-3">
          <dt className="text-muted">Date &amp; time</dt>
          <dd className="font-medium">{details.when}</dd>
        </div>
        <div className="flex justify-between gap-4 px-4 py-3">
          <dt className="text-muted">UPI transaction ID</dt>
          <dd className="font-medium">{details.id}</dd>
        </div>
        <div className="flex justify-between gap-4 px-4 py-3">
          <dt className="text-muted">Paid from</dt>
          <dd className="font-medium">XXXX XXXX 4821</dd>
        </div>
      </dl>

      <p className="mt-10 text-label text-muted">Tap anywhere to close</p>
    </div>
  );
}
