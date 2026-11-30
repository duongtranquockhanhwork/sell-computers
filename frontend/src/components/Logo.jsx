// TechHaven logo: a processor (tech) with a house on its die (haven).
// `inverted` draws it for dark backgrounds (footer, admin sidebar).
const PINS = [18, 29.5, 41];

export function LogoMark({ size = 32, inverted = false, className = '' }) {
  const body = inverted ? '#ffffff' : 'var(--ink, #151515)';
  const house = inverted ? 'var(--ink, #151515)' : '#ffffff';
  return (
    <svg className={`logo-mark ${className}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <g fill={body}>
        {PINS.map((p) => (
          <g key={p}>
            <rect x={p} y="3" width="5" height="7" />
            <rect x={p} y="54" width="5" height="7" />
            <rect x="3" y={p} width="7" height="5" />
            <rect x="54" y={p} width="7" height="5" />
          </g>
        ))}
        <rect x="10" y="10" width="44" height="44" rx="8" />
      </g>
      <path d="M21 43V31.5L32 21.5L43 31.5V43Z" fill={house} />
      <rect x="28.5" y="34" width="7" height="9" fill="var(--accent, #e4471b)" />
    </svg>
  );
}

export default function Logo({ size = 32, inverted = false }) {
  return (
    <>
      <LogoMark size={size} inverted={inverted} />
      <span className="brand-word">Tech<span className="brand-word-2">Haven</span></span>
    </>
  );
}
