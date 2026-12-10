import { notFound } from 'next/navigation';
import { previewSpacesUser } from '@/lib/spaces-server';
import RecordTabs from '@/components/record/RecordTabs';

export const dynamic = 'force-dynamic';

// Record is an admin preview: approved, active admins only, and only while
// spaces_admin_preview is on. Everyone else gets a 404. Each page and server
// action checks again, because a layout check alone doesn't cover them.
export default async function RecordLayout({ children }: { children: React.ReactNode }) {
  if (!(await previewSpacesUser())) notFound();

  return (
    <div className="record-space">
      <RecordTabs />
      {children}
      <p className="record-disclaimer">
        Educational and record-keeping purposes only. Check your CPD requirements with the Nursing
        and Midwifery Board of Australia.
      </p>
    </div>
  );
}
