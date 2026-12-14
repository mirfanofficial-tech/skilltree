/** Product categories: add, rename, reorder and delete. */
import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FormField, Input } from '@/components/ui/FormField';
import { Modal } from '@/components/ui/Modal';
import { ErrorState } from '@/components/ui/States';
import { errorMessage } from '@/services/errors';
import { productService } from '@/services/productService';
import type { ProductCategory } from '@/types';
import { notify } from '@/utils/toast';

export function ProductCategories() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<{ id: string; name: string; sortOrder: string } | null>(null);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState<ProductCategory | null>(null);
  const query = useQuery({ queryKey: ['admin', 'product-categories'], queryFn: productService.categories });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'product-categories'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
    void queryClient.invalidateQueries({ queryKey: ['products'] });
  };
  const open = (item: ProductCategory | null) => {
    setError('');
    setForm({ id: item?.id ?? '', name: item?.name ?? '', sortOrder: String(item?.sortOrder ?? 0) });
  };

  const save = useMutation({
    mutationFn: (input: { id: string; name: string; sortOrder: number }) =>
      input.id
        ? productService.updateCategory(input.id, input.name, input.sortOrder)
        : productService.createCategory(input.name, input.sortOrder),
    onSuccess: () => {
      notify.success('Category saved.');
      invalidate();
      setForm(null);
    },
    onError: (failure) => setError(errorMessage(failure)),
  });
  const remove = useMutation({
    mutationFn: (item: ProductCategory) => productService.removeCategory(item.id),
    onSuccess: () => {
      notify.success('Category deleted.');
      invalidate();
      setDeleting(null);
    },
    onError: (failure) => notify.error(errorMessage(failure)),
  });

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (!form) return;
    if (form.name.trim().length < 2) return setError('Enter the category name.');
    if (!/^\d{1,4}$/.test(form.sortOrder.trim())) return setError('The order must be a whole number.');
    save.mutate({ id: form.id, name: form.name.trim(), sortOrder: Number(form.sortOrder) });
  };

  const columns: Column<ProductCategory>[] = [
    { key: 'name', header: 'Category', cell: (item) => <span className="font-medium text-slate-900 dark:text-white">{item.name}</span> },
    { key: 'products', header: 'Products', cell: (item) => item.productCount },
    { key: 'order', header: 'Order in shop', cell: (item) => item.sortOrder, hiddenOnMobile: true },
    {
      key: 'actions',
      header: 'Actions',
      cell: (item) => (
        <div className="flex items-center gap-1">
          <Button variant="outline" size="sm" onClick={() => open(item)} aria-label={`Edit ${item.name}`}>
            <Pencil className="h-3.5 w-3.5" /> Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Delete ${item.name}`}
            className="text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
            onClick={() => setDeleting(item)}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <Card>
        <CardHeader
          title="Categories"
          description="Customers filter the shop by these. Lower order numbers come first."
          action={
            <Button size="sm" onClick={() => open(null)}>
              <Plus className="h-4 w-4" /> New category
            </Button>
          }
        />
        <CardBody>
          {query.isError ? (
            <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
          ) : (
            <DataTable
              columns={columns}
              data={query.data ?? []}
              rowKey={(item) => item.id}
              isLoading={query.isLoading}
              caption="Product categories"
              emptyTitle="No categories yet"
              emptyDescription="Add one, then choose it on your products."
            />
          )}
        </CardBody>
      </Card>

      <Modal
        open={Boolean(form)}
        onClose={() => setForm(null)}
        title={form?.id ? 'Edit category' : 'New category'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setForm(null)}>
              Cancel
            </Button>
            <Button onClick={() => submit()} loading={save.isPending}>
              Save category
            </Button>
          </>
        }
      >
        {form && (
          <form className="space-y-4" onSubmit={submit} noValidate>
            <FormField label="Name" htmlFor="category-name" required error={error}>
              <Input
                id="category-name"
                value={form.name}
                maxLength={80}
                onChange={(event) => {
                  setError('');
                  setForm({ ...form, name: event.target.value });
                }}
              />
            </FormField>
            <FormField label="Order in shop" htmlFor="category-order" hint="0 comes first.">
              <Input
                id="category-order"
                inputMode="numeric"
                value={form.sortOrder}
                onChange={(event) => {
                  setError('');
                  setForm({ ...form, sortOrder: event.target.value });
                }}
              />
            </FormField>
            <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true">
              Save
            </button>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete category"
        message={
          deleting
            ? deleting.productCount
              ? `Delete "${deleting.name}"? Its ${deleting.productCount} product(s) stay on sale without a category.`
              : `Delete "${deleting.name}"?`
            : ''
        }
        confirmLabel="Delete"
        tone="danger"
        loading={remove.isPending}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting);
        }}
        onCancel={() => setDeleting(null)}
      />
    </>
  );
}
