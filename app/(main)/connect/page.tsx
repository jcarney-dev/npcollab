import type { Metadata } from 'next';
import ComingSoonSpace from '@/components/ComingSoonSpace';

export const metadata: Metadata = { title: 'Connect', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default function ConnectPage() {
  return (
    <ComingSoonSpace
      space="connect"
      title="Connect"
      lede="Mentors, peers and the NPs shaping the profession. Members are approved NPs, TNPs and NP students."
    />
  );
}
