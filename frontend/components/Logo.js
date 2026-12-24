// Logo GYMCHAIN: lambang rantai + tulisan. Parameter light=true untuk latar gelap.
export default function Logo({ light = false }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
        <defs>
          <linearGradient id="logo-gradient" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#14b8c6" />
            <stop offset="1" stopColor="#1b5fd6" />
          </linearGradient>
        </defs>
        <rect width="36" height="36" rx="11" fill="url(#logo-gradient)" />
        <g fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round">
          <rect x="7" y="13.5" width="14" height="9" rx="4.5" transform="rotate(-35 14 18)" />
          <rect x="15" y="13.5" width="14" height="9" rx="4.5" transform="rotate(-35 22 18)" />
        </g>
      </svg>
      <span className={`text-xl font-extrabold tracking-tight ${light ? "text-white" : "text-navy"}`}>
        GYM<span className={light ? "text-sun" : "text-aqua"}>CHAIN</span>
      </span>
    </span>
  );
}
