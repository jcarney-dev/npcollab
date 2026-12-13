// The NPCollab logo: the four-colour ring mark plus the "NPCollab" wordmark.
// Use this component wherever the logo appears in the app. It is inlined from
// brand-kit/ so the wordmark renders in the page's own Playfair Display.
// Originals: brand-kit/npcollab-*.svg (copies served from public/brand/).

/** "dark" is for navy backgrounds (#0B1829), "light" for white or pale ones. */
export type LogoBackground = 'dark' | 'light';

const COLOURS: Record<LogoBackground, { gold: string; teal: string; indigo: string; rose: string; dot: string; text: string }> = {
  dark:  { gold: '#C9A84C', teal: '#4FB3AE', indigo: '#9AA6F0', rose: '#E07C9B', dot: '#E8C97A', text: '#FFFFFF' },
  light: { gold: '#C9A84C', teal: '#2A9D98', indigo: '#3B4BA0', rose: '#8A2B4A', dot: '#0B1829', text: '#0B1829' },
};

// The brand-kit file is 260 wide, but the Playfair wordmark ends at about
// x=188. 196 leaves the same small margin on the right as the ring has on the
// left, so the logo looks centred when it is centred. overflow="visible" keeps
// a wider fallback font (Georgia) from being clipped.
const WORDMARK_VIEWBOX_WIDTH = 196;
const WORDMARK_VIEWBOX_HEIGHT = 56;

function MarkPaths({ background }: { background: LogoBackground }) {
  const c = COLOURS[background];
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

type LogoProps = {
  /** Height in pixels. The width follows from it. */
  size?: number;
  /** The background the logo sits on. */
  background?: LogoBackground;
  /** false shows the ring mark alone, for tight spaces. */
  wordmark?: boolean;
  /** Hide it from screen readers, when "NPCollab" is already written beside it. */
  decorative?: boolean;
  className?: string;
};

export function Logo({ size = 36, background = 'dark', wordmark = true, decorative = false, className }: LogoProps) {
  const a11y = decorative
    ? { 'aria-hidden': true as const, focusable: 'false' as const }
    : { role: 'img', 'aria-label': 'NPCollab' };

  if (!wordmark) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 48 48"
        width={size}
        height={size}
        fill="none"
        className={className}
        {...a11y}
      >
        <MarkPaths background={background} />
      </svg>
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${WORDMARK_VIEWBOX_WIDTH} ${WORDMARK_VIEWBOX_HEIGHT}`}
      height={size}
      width={(size * WORDMARK_VIEWBOX_WIDTH) / WORDMARK_VIEWBOX_HEIGHT}
      fill="none"
      overflow="visible"
      className={className}
      {...a11y}
    >
      <g transform="translate(4 4)">
        <MarkPaths background={background} />
      </g>
      <text
        x="62"
        y="38"
        fontFamily="Playfair Display, Georgia, serif"
        fontWeight="700"
        fontSize="30"
        letterSpacing="-0.6"
        fill={COLOURS[background].text}
      >
        NPCollab
      </text>
    </svg>
  );
}
