import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { PageLoading } from '@/components/ui/States';
import { useAuth } from '@/hooks/useAuth';
import type { Role } from '@/types';

interface ProtectedRouteProps {
  children: ReactNode;
  roles?: Role[];
}

export function ProtectedRoute({ children, roles }: ProtectedRouteProps) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 px-6 py-12 dark:bg-slate-950">
        <PageLoading />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (roles?.length && !roles.some((role) => user.roles.includes(role))) {
    return <Navigate to="/forbidden" replace />;
  }
  return <>{children}</>;
}

/** Affiliate pages for building a network, open only to members who have bought a package. */
export function PackageOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user && user.hasPackage === false && !user.isSuperAdmin) {
    return <Navigate to="/affiliate/upgrade" replace state={{ needPackage: true }} />;
  }
  return <>{children}</>;
}

/** Keeps signed-in users away from the login/register screens. */
export function GuestRoute({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();
  if (isLoading) {
    return (
      <div className="min-h-screen bg-white px-6 py-12 dark:bg-slate-950">
        <PageLoading />
      </div>
    );
  }
  if (user) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}
