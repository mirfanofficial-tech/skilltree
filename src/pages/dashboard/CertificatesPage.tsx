import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Award } from 'lucide-react';
import { userService } from '@/services/userService';
import { errorMessage } from '@/services/errors';
import { Button } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import { PageHeader, ProgressBar } from '@/components/ui/Misc';
import { EmptyState, ErrorState, PageLoading } from '@/components/ui/States';

/** A certificate unlocks for every enrolled course whose lessons are all complete. */
export default function CertificatesPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['enrollments'],
    queryFn: userService.enrollments,
  });
  const enrollments = [...(data ?? [])].sort((a, b) => b.progressPercent - a.progressPercent);

  return (
    <div className="space-y-6">
      <PageHeader title="Certificates" description="Finish every lesson in a course to unlock its certificate." />
      {isLoading ? (
        <PageLoading label="Loading certificates…" />
      ) : isError ? (
        <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
      ) : enrollments.length === 0 ? (
        <EmptyState
          title="No courses yet"
          description="Buy a package to start learning and earn certificates."
          action={
            <Link to="/packages">
              <Button size="sm">Browse packages</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {enrollments.map((enrollment) => {
            const done = enrollment.progressPercent >= 100;
            const target = done
              ? `/dashboard/certificates/${enrollment.courseId}`
              : `/dashboard/courses/${enrollment.courseId}`;
            return (
              <Card key={enrollment.id}>
                <CardBody className="space-y-4">
                  <Award
                    className={done ? 'h-8 w-8 text-emerald-600' : 'h-8 w-8 text-slate-300 dark:text-slate-600'}
                    aria-hidden="true"
                  />
                  <h2 className="font-semibold text-slate-900 dark:text-white">{enrollment.courseTitle}</h2>
                  <ProgressBar value={enrollment.progressPercent} showLabel />
                  <Link to={target} className="inline-block">
                    <Button size="sm" variant={done ? 'primary' : 'outline'}>
                      {done ? 'View certificate' : 'Continue course'}
                    </Button>
                  </Link>
                </CardBody>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
