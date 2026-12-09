// NPCollab brand marks, inlined from brand-kit/ so the wordmark renders in the
// page's own Playfair Display. Originals: brand-kit/npcollab-*.svg
// (copies served from public/brand/).

type Tone = 'dark' | 'light';

// "dark" is for navy backgrounds, "light" for white or pale backgrounds.
const ARCS: Record<Tone, { gold: string; teal: string; indigo: string; rose: string; dot: string; text: string }> = {
  dark:  { gold: '#C9A84C', teal: '#4FB3AE', indigo: '#9AA6F0', rose: '#E07C9B', dot: '#E8C97A', text: '#FFFFFF' },
  light: { gold: '#C9A84C', teal: '#2A9D98', indigo: '#3B4BA0', rose: '#8A2B4A', dot: '#0B1829', text: '#0B1829' },
};

function MarkPaths({ tone }: { tone: Tone }) {
  const c = ARCS[tone];
  return (
    <>
      <path d="M27.24 7.31A17 17 0 0 1 40.69 20.76" stroke={c.gold} strokeWidth="6" strokeLinecap="round" fill="none" />
      <path d="M40.69 27.24A17 17 0 0 1 27.24 40.69" stroke={c.teal} strokeWidth="6" strokeLinecap="round" fill="none" />
      <path d="M20.76 40.69A17 17 0 0 1 7.31 27.24" stroke={c.indigo} strokeWidth="6" strokeLinecap="round" fill="none" />
      <path d="M7.31 20.76A17 17 0 0 1 20.76 7.31" stroke={c.rose} strokeWidth="6" strokeLinecap="round" fill="none" />
      <circle cx="24" cy="24" r="4.5" fill={c.dot} />
    </>
  );
}

/** Horizontal logo: mark plus "NPCollab" wordmark. Width follows height (260:56). */
export function LogoHorizontal({ tone = 'dark', height = 36, className }: { tone?: Tone; height?: number; className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 260 56"
      height={height}
      width={(height * 260) / 56}
      fill="none"
      role="img"
      aria-label="NPCollab"
      className={className}
    >
      <g transform="translate(4 4)">
        <MarkPaths tone={tone} />
      </g>
      <text
        x="62"
        y="38"
        fontFamily="Playfair Display, Georgia, serif"
        fontWeight="700"
        fontSize="30"
        letterSpacing="-0.6"
        fill={ARCS[tone].text}
      >
        NPCollab
      </text>
    </svg>
  );
}

/** The four-arc mark on its own. */
export function LogoMark({ tone = 'dark', size = 28, className }: { tone?: Tone; size?: number; className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      width={size}
      height={size}
      fill="none"
      role="img"
      aria-label="NPCollab"
      className={className}
    >
      <MarkPaths tone={tone} />
    </svg>
  );
}
