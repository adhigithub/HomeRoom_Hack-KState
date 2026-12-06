// HomeRoom mark: a chalk house with two classmates inside; the yellow one is helping.
// Same drawing as docs/logo.svg.

export function LogoMark({ size = 96, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 512 512"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label="HomeRoom logo"
    >
      <rect width="512" height="512" rx="116" fill="#1E3A32" />
      <path
        d="M128 250 L256 140 L384 250 V384 H128 Z"
        fill="none"
        stroke="#F2EFE6"
        strokeWidth="26"
        strokeLinejoin="round"
      />
      <circle cx="206" cy="282" r="24" fill="#F2EFE6" />
      <path d="M164 371 a42 42 0 0 1 84 0 Z" fill="#F2EFE6" />
      <circle cx="306" cy="282" r="24" fill="#E8A317" />
      <path d="M264 371 a42 42 0 0 1 84 0 Z" fill="#E8A317" />
    </svg>
  );
}
