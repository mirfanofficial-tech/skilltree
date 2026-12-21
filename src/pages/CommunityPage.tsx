import { useQuery } from '@tanstack/react-query';
import { UsersRound } from 'lucide-react';
import { SocialIcon } from '@/components/SocialIcon';
import { Card, CardBody } from '@/components/ui/Card';
import { EmptyState, ErrorState, PageLoading } from '@/components/ui/States';
import { contentService } from '@/services/contentService';
import { errorMessage } from '@/services/errors';

/** Official community channels, managed from the admin panel. */
export default function CommunityPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['content', 'community'],
    queryFn: () => contentService.list('community'),
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardBody>
          <h1 className="flex items-center justify-center gap-3 font-display text-2xl font-semibold text-slate-900 dark:text-white">
            <UsersRound className="h-7 w-7" strokeWidth={1.6} aria-hidden="true" /> Community
          </h1>
        </CardBody>
      </Card>

      {isLoading ? (
        <PageLoading label="Loading community links…" />
      ) : isError ? (
        <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
      ) : !data?.length ? (
        <EmptyState title="No community links yet" description="Please check back later." />
      ) : (
        <Card>
          <CardBody className="space-y-8">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Follow SkillsTree Official Community Links
            </h2>
            <ul className="flex flex-wrap justify-center gap-x-8 gap-y-6">
              {data.map((link) => {
                const tile = (
                  <>
                    <SocialIcon platform={link.platform} />
                    <span className="text-sm text-slate-700 dark:text-slate-200">{link.label}</span>
                  </>
                );
                return (
                  <li key={link.id} className="w-36 text-center">
                    {link.url ? (
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex flex-col items-center gap-3 rounded-2xl p-1 transition hover:-translate-y-1 motion-reduce:transform-none"
                      >
                        {tile}
                      </a>
                    ) : (
                      <div className="flex flex-col items-center gap-3 p-1 opacity-50">
                        {tile}
                        <span className="-mt-2 text-xs text-slate-500 dark:text-slate-400">Link coming soon</span>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
