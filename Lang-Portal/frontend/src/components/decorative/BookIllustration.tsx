// Flat open-book + pen illustration — shared brand graphic used on the
// homepage hero and the auth split-screen brand panel.
export default function BookIllustration({ className = 'w-full max-w-md' }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 320" className={className} aria-hidden="true">
      <path d="M20 60 C120 20 180 20 200 60 L200 260 C180 220 120 220 20 260 Z" fill="#ffffff" />
      <path d="M380 60 C280 20 220 20 200 60 L200 260 C220 220 280 220 380 260 Z" fill="#e0f2fe" />
      <g stroke="#7dd3fc" strokeWidth="5" strokeLinecap="round">
        <line x1="40" y1="92" x2="176" y2="72" />
        <line x1="40" y1="122" x2="176" y2="102" />
        <line x1="40" y1="152" x2="176" y2="132" />
        <line x1="40" y1="182" x2="176" y2="162" />
      </g>
      <g stroke="#7dd3fc" strokeWidth="5" strokeLinecap="round">
        <line x1="224" y1="72" x2="360" y2="92" />
        <line x1="224" y1="102" x2="360" y2="122" />
        <line x1="224" y1="132" x2="360" y2="152" />
        <line x1="224" y1="162" x2="360" y2="182" />
      </g>
      <g transform="translate(255,30) rotate(35)">
        <rect x="0" y="28" width="18" height="140" rx="9" fill="#FF9600" />
        <polygon points="0,168 18,168 9,196" fill="#44403c" />
        <rect x="0" y="0" width="18" height="34" rx="9" fill="#0284c7" />
      </g>
    </svg>
  );
}
