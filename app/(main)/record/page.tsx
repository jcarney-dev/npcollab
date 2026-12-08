import type { Metadata } from 'next';
import ComingSoonSpace from '@/components/ComingSoonSpace';

export const metadata: Metadata = { title: 'Record', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default function RecordPage() {
  return (
    <ComingSoonSpace
      space="record"
      title="Record"
      lede="Your private record of CPD, practice hours and documents. Learning you complete on NPCollab will be added automatically."
    />
  );
}
