/** A simple WhatsApp-style mark: a speech bubble with a handset. Drawn here because the icon set has no brand icons. */
export function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none">
      <path d="M3.6 20.4l1.25-4.1A8.6 8.6 0 1 1 8 19.3z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path
        d="M9.1 7.6c.25-.1.5-.05.65.2l.85 1.6c.12.24.08.5-.1.7l-.5.55c.55 1.15 1.4 2 2.6 2.6l.55-.5c.2-.18.46-.22.7-.1l1.6.85c.25.15.3.4.2.65-.35.9-1.15 1.4-2.05 1.25-2.7-.45-4.95-2.7-5.4-5.4-.15-.9.35-1.7 1.25-2.05z"
        fill="currentColor"
      />
    </svg>
  );
}
