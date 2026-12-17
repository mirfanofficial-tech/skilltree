/** Reviews buyers have written: hide the ones that should not be public, or delete them. */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, Trash2 } from 'lucide-react';
import { StarRating } from '@/components/shop/StarRating';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { ErrorState } from '@/components/ui/States';
import { errorMessage } from '@/services/errors';
import { productService } from '@/services/productService';
import type { AdminProductReview } from '@/types';
import { formatDate } from '@/utils/format';
import { notify } from '@/utils/toast';

export function ProductReviewsDesk() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [deleting, setDeleting] = useState<AdminProductReview | null>(null);
  const query = useQuery({
    queryKey: ['admin', 'product-reviews', page],
    queryFn: () => productService.adminReviews(page),
  });

  const changed = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'product-reviews'] });
    void queryClient.invalidateQueries({ queryKey: ['products'] });
  };
  const hide = useMutation({
    mutationFn: (item: AdminProductReview) => productService.hideReview(item.id, !item.isHidden),
    onSuccess: (_, item) => {
      notify.success(item.isHidden ? 'The review is public again.' : 'The review is hidden.');
      changed();
    },
    onError: (failure) => notify.error(errorMessage(failure)),
  });
  const remove = useMutation({
    mutationFn: (item: AdminProductReview) => productService.removeReview(item.id),
    onSuccess: () => {
      notify.success('Review deleted.');
      changed();
      setDeleting(null);
    },
    onError: (failure) => notify.error(errorMessage(failure)),
  });

  const columns: Column<AdminProductReview>[] = [
    {
      key: 'product',
      header: 'Product',
      cell: (item) => (
        <span>
          <span className="block font-medium text-slate-900 dark:text-white">{item.productName}</span>
          <span className="block font-mono text-xs text-slate-500">{item.orderNumber}</span>
        </span>
      ),
    },
    {
      key: 'review',
      header: 'Review',
      cell: (item) => (
        <span className="block max-w-md">
          <StarRating value={item.rating} />
          {item.comment && <span className="mt-1 block whitespace-pre-line text-sm">{item.comment}</span>}
          <span className="mt-1 block text-xs text-slate-500">
            {item.reviewer}, {formatDate(item.createdAt)}
          </span>
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Shown',
      hiddenOnMobile: true,
      cell: (item) => <Badge variant={item.isHidden ? 'neutral' : 'success'}>{item.isHidden ? 'Hidden' : 'Public'}</Badge>,
    },
    {
      key: 'actions',
      header: 'Actions',
      cell: (item) => (
        <div className="flex items-center gap-1">
          <Button variant="outline" size="sm" onClick={() => hide.mutate(item)} loading={hide.isPending && hide.variables?.id === item.id}>
            {item.isHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            {item.isHidden ? 'Show' : 'Hide'}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Delete review"
            className="text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
            onClick={() => setDeleting(item)}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  const data = query.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <>
      <Card>
        <CardHeader title="Product reviews" description="Buyers can rate a product after their order is delivered. Hidden reviews do not count in the stars." />
        <CardBody className="space-y-4">
          {query.isError ? (
            <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
          ) : (
            <DataTable
              columns={columns}
              data={data?.items ?? []}
              rowKey={(item) => item.id}
              isLoading={query.isLoading}
              caption="Product reviews"
              emptyTitle="No reviews yet"
              emptyDescription="Reviews appear here once buyers rate delivered orders."
            />
          )}
          {pages > 1 && (
            <div className="flex items-center justify-between text-sm">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <span className="text-slate-500">
                Page {page} of {pages}
              </span>
              <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                Next
              </Button>
            </div>
          )}
        </CardBody>
      </Card>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete this review?"
        message="It disappears for good. Hide it instead if you may want it back."
        confirmLabel="Delete"
        tone="danger"
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
        onCancel={() => setDeleting(null)}
      />
    </>
  );
}
