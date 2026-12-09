import { notFound } from 'next/navigation';
import { canSeePreviewSpaces } from '@/lib/spaces-server';

interface ComingSoonSpaceProps {
  space: 'record' | 'connect' | 'events';
  title: string;
  lede: string;
}

/**
 * Placeholder for a space that isn't live yet. Admins see it only while the
 * spaces_admin_preview flag is on; everyone else gets a 404.
 */
export default async function ComingSoonSpace({ space, title, lede }: ComingSoonSpaceProps) {
  if (!(await canSeePreviewSpaces())) notFound();

  return (
    <>
      <section className={`coming-soon coming-soon--${space}`}>
        <span className="coming-soon-tag">Coming soon</span>
        <h1>{title}</h1>
        <p className="coming-soon-lede">{lede}</p>
      </section>
      <p className="coming-soon-note">
        Only admins can see this page while the space is in preview. Members don&rsquo;t see it in
        the top bar or the phone tab bar. Turn the preview off in Admin panel → Settings.
      </p>
    </>
  );
}
