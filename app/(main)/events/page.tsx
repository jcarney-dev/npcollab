import type { Metadata } from 'next';
import ComingSoonSpace from '@/components/ComingSoonSpace';

export const metadata: Metadata = { title: 'Events', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default function EventsPage() {
  return (
    <ComingSoonSpace
      space="events"
      title="Events"
      lede="Conferences, workshops, webinars and meet-ups for Australian nurse practitioners, in one calendar."
    />
  );
}
