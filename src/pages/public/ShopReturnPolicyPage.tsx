import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { buttonClasses } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/Misc';
import { RichText } from '@/components/ui/RichText';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import { errorMessage } from '@/services/errors';
import { productService } from '@/services/productService';
import { formatDate } from '@/utils/format';

/** How returns work for shop products. The text is written by the admin. */
export default function ShopReturnPolicyPage() {
  const query = useQuery({ queryKey: ['shop-return-policy'], queryFn: productService.shopReturnPolicy });
  const policy = query.data;

  return (
    <div className="container-page py-12 sm:py-16">
      <PageHeader
        eyebrow="Shop"
        title="Return policy"
        description="How returns and exchanges work for products bought from our shop."
      />
      {policy?.updatedAt && <p className="mt-3 text-xs text-ink-500 dark:text-ink-400">Last updated {formatDate(policy.updatedAt)}</p>}

      <div className="mt-8 max-w-3xl">
        {query.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-6 w-1/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
          </div>
        ) : query.isError ? (
          <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
        ) : policy?.html ? (
          <RichText html={policy.html} className="text-ink-700 dark:text-ink-200" />
        ) : (
          <EmptyState
            title="Our return policy is coming soon"
            description="Questions about a return in the meantime? Get in touch and we will help."
            action={
              <Link to="/contact" className={buttonClasses('primary', 'md')}>
                Contact us
              </Link>
            }
          />
        )}
      </div>
    </div>
  );
}
