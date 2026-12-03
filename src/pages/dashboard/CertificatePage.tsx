import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import { userService } from '@/services/userService';
import { errorMessage } from '@/services/errors';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState, PageLoading } from '@/components/ui/States';
import { useAuth } from '@/hooks/useAuth';

/** Printable certificate of completion; "Save as PDF" in the print dialog downloads it. */
export default function CertificatePage() {
  const { courseId = '' } = useParams();
  const { user } = useAuth();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['enrollments', courseId],
    queryFn: () => userService.enrollmentForCourse(courseId),
    staleTime: 0,
  });

  if (isLoading) return <PageLoading label="Loading certificate…" />;
  if (isError) return <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />;
  if (!data || data.progressPercent < 100) {
    return (
      <EmptyState
        title="Certificate not unlocked"
        description="Complete every lesson in this course to unlock its certificate."
        action={
          <Link to="/dashboard/certificates">
            <Button size="sm">Back to certificates</Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between gap-2 print:hidden">
        <Link to="/dashboard/certificates">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" /> Certificates
          </Button>
        </Link>
        <Button size="sm" onClick={() => window.print()}>
          <Printer className="h-4 w-4" /> Print or save as PDF
        </Button>
      </div>
      <article className="mx-auto max-w-3xl rounded-2xl border-8 border-double border-[#20a362] bg-white px-6 py-14 text-center text-slate-900 sm:px-14">
        <div className="flex justify-center [&>a]:!text-[#0f1c2b]">
          <Logo />
        </div>
        <h1 className="mt-10 font-display text-3xl font-semibold sm:text-4xl">Certificate of Completion</h1>
        <p className="mt-8 text-sm text-slate-500">This certifies that</p>
        <p className="mt-2 break-words font-display text-2xl font-bold">{user?.name}</p>
        <p className="mt-6 text-sm text-slate-500">has completed all lessons in the course</p>
        <p className="mt-2 break-words text-xl font-semibold">{data.courseTitle}</p>
      </article>
    </div>
  );
}
