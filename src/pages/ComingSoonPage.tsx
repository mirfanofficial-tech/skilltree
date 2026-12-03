import { Hourglass } from 'lucide-react';
import { PageHeader } from '@/components/ui/Misc';
import { EmptyState } from '@/components/ui/States';

/** Placeholder for menu sections that do not have a feature behind them yet. */
export default function ComingSoonPage({ title, description }: { title: string; description: string }) {
  return (
    <div className="space-y-6">
      <PageHeader title={title} description={description} />
      <EmptyState
        title="Coming soon"
        description="This section is not available yet. Please check back later."
        icon={<Hourglass className="h-6 w-6" aria-hidden="true" />}
      />
    </div>
  );
}
