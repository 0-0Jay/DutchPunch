/** 더치펀치 로고 — 막대그래프 주먹 (흰 바탕, 손가락마다 다른 색) (public/favicon.svg·scripts/gen-icons.mjs 와 같은 모양) */
export default function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="logo">
      <rect width="64" height="64" rx="16" fill="#FFFFFF" />
      <g>
        <rect x="10.5" y="13" width="9" height="31.5" rx="4.5" fill="#FF5A5F" />
        <rect x="22" y="10" width="11" height="34.5" rx="5.5" fill="#FFB400" />
        <rect x="35.5" y="14" width="8.5" height="30.5" rx="4.25" fill="#2EC27E" />
        <rect x="46.5" y="20.5" width="7" height="22" rx="3.5" fill="#3D8BFD" />
        <rect x="14" y="47" width="29" height="8" rx="4" fill="#9B5DE5" />
      </g>
    </svg>
  )
}
