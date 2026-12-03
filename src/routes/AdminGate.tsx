import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { InfoNote } from '@/components/ui/Misc';
import { EmptyState } from '@/components/ui/States';
import { useAuth } from '@/hooks/useAuth';
import { adminAccess, firstAdminPage } from '@/utils/permissions';

/** Shows an admin page only as far as the signed-in administrator's role allows. */
export function AdminGate({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const path = useLocation().pathname.replace(/\/+$/, '');
  const access = adminAccess(user, path);

  if (access === 'none') {
    const start = firstAdminPage(user);
    if (path === '/admin' && start) return <Navigate to={start} replace />;
    return (
      <EmptyState
        title="No access to this page"
        description="Your admin role does not include it. Ask a super admin if you need it."
        icon={<Lock className="h-6 w-6" aria-hidden="true" />}
      />
    );
  }

  return (
    <div className="space-y-4">
      {access === 'view' && !['/admin', '/admin/audit-log'].includes(path) && (
        <InfoNote tone="warning">You have view-only access here. Changes will be refused.</InfoNote>
      )}
      {children}
    </div>
  );
}
