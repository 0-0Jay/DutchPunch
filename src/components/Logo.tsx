export default function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="logo">
      <rect width="64" height="64" rx="16" fill="#F07A2A" />
      <g transform="translate(30 35)">
        <circle r="19" fill="#FFF3E3" />
        <rect x="-1.5" y="-21" width="3" height="42" fill="#F07A2A" />
        <rect x="-21" y="-1.5" width="42" height="3" fill="#F07A2A" />
        <rect x="0" y="-22" width="23" height="22" fill="#F07A2A" />
        <path d="M4.5 -4.5 L4.5 -23.5 A19 19 0 0 1 23.5 -4.5 Z" fill="#FFD9A8" />
      </g>
    </svg>
  )
}
