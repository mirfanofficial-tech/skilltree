/** Reviews on products: add one by hand, edit, hide or delete. Buyers' own reviews show here too. */
import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react';
import { StarInput, StarRating } from '@/components/shop/StarRating';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Checkbox, FormField, Input, Select, Textarea } from '@/components/ui/FormField';
import { Modal } from '@/components/ui/Modal';
import { ErrorState } from '@/components/ui/States';
import { errorMessage } from '@/services/errors';
import { productService } from '@/services/productService';
import type { AdminProductReview, AdminReviewInput } from '@/types';
import { formatDate } from '@/utils/format';
import { notify } from '@/utils/toast';

const EMPTY: AdminReviewInput = { productId: '', reviewer: '', rating: 5, comment: '', isHidden: false };

export function ProductReviewsDesk() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<AdminProductReview | 'new' | null>(null);
  const [form, setForm] = useState<AdminReviewInput>(EMPTY);
  const [day, setDay] = useState('');
  const [problem, setProblem] = useState('');
  const products = useQuery({ queryKey: ['admin', 'products'], queryFn: productService.adminList });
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
  const openForm = (item: AdminProductReview | 'new') => {
    setEditing(item);
    setProblem('');
    if (item === 'new') {
      setForm(EMPTY);
      setDay('');
    } else {
      setForm({
        productId: item.productId,
        reviewer: item.reviewer,
        rating: item.rating,
        comment: item.comment,
        isHidden: item.isHidden,
      });
      setDay(item.createdAt.slice(0, 10));
    }
  };
  const save = useMutation({
    mutationFn: (input: AdminReviewInput) =>
      editing && editing !== 'new' ? productService.updateReview(editing.id, input) : productService.createReview(input),
    onSuccess: () => {
      notify.success(editing === 'new' ? 'Review added.' : 'Review saved.');
      changed();
      setEditing(null);
    },
    onError: (failure) => setProblem(errorMessage(failure)),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!form.productId) return setProblem('Choose the product.');
    if (!form.reviewer.trim()) return setProblem('Enter the reviewer name.');
    setProblem('');
    // Keep the original time when the day was not changed.
    const keep = editing && editing !== 'new' && editing.createdAt.slice(0, 10) === day;
    save.mutate({ ...form, reviewer: form.reviewer.trim(), createdAt: !day || keep ? undefined : `${day}T12:00:00Z` });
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
          {item.orderNumber && <span className="block font-mono text-xs text-slate-500">{item.orderNumber}</span>}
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
            {!item.orderNumber && ' · added by admin'}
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
          <Button variant="outline" size="sm" aria-label="Edit review" onClick={() => openForm(item)}>
            <Pencil className="h-3.5 w-3.5" />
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
        <CardHeader
          title="Product reviews"
          description="Add your own reviews, or manage the ones buyers write after delivery. Hidden reviews do not count in the stars."
          action={
            <Button size="sm" onClick={() => openForm('new')}>
              <Plus className="h-4 w-4" />
              Add review
            </Button>
          }
        />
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

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Add a review' : 'Edit review'}
        description="It shows on the product page with this name, rating and date."
      >
        <form onSubmit={submit} className="space-y-4" noValidate>
          <FormField label="Product" htmlFor="review-product" required>
            <Select
              id="review-product"
              value={form.productId}
              disabled={editing !== null && editing !== 'new' && Boolean(editing.orderNumber)}
              onChange={(event) => setForm({ ...form, productId: event.target.value })}
            >
              <option value="">Choose a product</option>
              {(products.data ?? []).map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Reviewer name" htmlFor="review-name" required hint="Shown publicly, so a first name is enough.">
            <Input
              id="review-name"
              maxLength={60}
              value={form.reviewer}
              onChange={(event) => setForm({ ...form, reviewer: event.target.value })}
            />
          </FormField>
          <FormField label="Rating" required>
            <StarInput value={form.rating} onChange={(rating) => setForm({ ...form, rating })} label="Rating" />
          </FormField>
          <FormField label="Review" htmlFor="review-comment" hint={`${form.comment.length}/1000`}>
            <Textarea
              id="review-comment"
              rows={4}
              maxLength={1000}
              value={form.comment}
              onChange={(event) => setForm({ ...form, comment: event.target.value })}
            />
          </FormField>
          <FormField label="Date" htmlFor="review-date" hint="Leave empty to use today.">
            <Input id="review-date" type="date" value={day} onChange={(event) => setDay(event.target.value)} />
          </FormField>
          <Checkbox
            label="Hide this review from the shop"
            checked={form.isHidden}
            onChange={(event) => setForm({ ...form, isHidden: event.target.checked })}
          />
          {problem && (
            <p role="alert" className="text-sm text-rose-600">
              {problem}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending}>
              {editing === 'new' ? 'Add review' : 'Save'}
            </Button>
          </div>
        </form>
      </Modal>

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
