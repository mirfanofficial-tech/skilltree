/** The product catalog affiliates sell from: a table with an add/edit dialog. */
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, ImagePlus, Pencil, Plus, Star, Trash2, X } from 'lucide-react';
import { ProductPhoto } from '@/components/shop/ProductPhoto';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Checkbox, FormField, Input, Select, Textarea } from '@/components/ui/FormField';
import { PageHeader } from '@/components/ui/Misc';
import { Modal } from '@/components/ui/Modal';
import { ErrorState } from '@/components/ui/States';
import { useCurrency } from '@/hooks/useCurrency';
import { errorMessage } from '@/services/errors';
import { productService } from '@/services/productService';
import type { AdminProduct, ProductImage, ProductInput } from '@/types';
import { formatCurrency } from '@/utils/format';
import { resizePhoto } from '@/utils/image';
import { notify } from '@/utils/toast';

const MAX_PHOTOS = 5;

type Draft = {
  name: string;
  category: string;
  description: string;
  returnPolicy: string;
  price: string;
  deliveryFee: string;
  stock: string;
  commissionType: 'percent' | 'fixed';
  commissionValue: string;
  images: ProductImage[];
  isActive: boolean;
};

const toDraft = (item: AdminProduct | null): Draft => ({
  name: item?.name ?? '',
  category: item?.category ?? '',
  description: item?.description ?? '',
  returnPolicy: item?.returnPolicy ?? '',
  price: item ? String(item.price) : '',
  deliveryFee: item ? String(item.deliveryFee) : '0',
  stock: item ? String(item.stock) : '0',
  commissionType: item?.commissionType ?? 'percent',
  commissionValue: item ? String(item.commissionValue) : '10',
  images: item?.images ?? [],
  isActive: item?.isActive ?? true,
});

const isMoney = (value: string) => /^\d{1,8}(\.\d{1,2})?$/.test(value.trim());

/** What an affiliate earns for each unit sold. */
const perUnit = (type: 'percent' | 'fixed', value: number, price: number) =>
  type === 'percent' ? Math.round(price * value) / 100 : value;

function validate(draft: Draft): Record<string, string> {
  const errors: Record<string, string> = {};
  if (draft.name.trim().length < 2) errors.name = 'Enter the product name.';
  if (!isMoney(draft.price) || Number(draft.price) <= 0) errors.price = 'Enter a price above zero.';
  if (!isMoney(draft.deliveryFee)) errors.deliveryFee = 'Enter zero or an amount.';
  if (!/^\d{1,6}$/.test(draft.stock.trim())) errors.stock = 'Enter a whole number.';
  if (!isMoney(draft.commissionValue)) errors.commissionValue = 'Enter zero or a number.';
  else if (draft.commissionType === 'percent' && Number(draft.commissionValue) > 100) {
    errors.commissionValue = 'A percentage cannot be more than 100.';
  } else if (draft.commissionType === 'fixed' && Number(draft.commissionValue) > Number(draft.price)) {
    errors.commissionValue = 'The commission cannot be more than the price.';
  }
  return errors;
}

export default function AdminProductsPage() {
  const currency = useCurrency();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<AdminProduct | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState<AdminProduct | null>(null);

  const query = useQuery({ queryKey: ['admin', 'products'], queryFn: productService.adminList });
  const products = query.data ?? [];
  const categories = [...new Set(products.map((item) => item.category).filter(Boolean))];

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
    void queryClient.invalidateQueries({ queryKey: ['products'] });
  };
  const close = () => {
    setDraft(null);
    setEditing(null);
    setErrors({});
  };
  const open = (item: AdminProduct | null) => {
    setEditing(item);
    setErrors({});
    setDraft(toDraft(item));
  };

  const save = useMutation({
    mutationFn: (input: ProductInput) =>
      editing ? productService.update(editing.id, input) : productService.create(input),
    onSuccess: () => {
      notify.success('Product saved.');
      invalidate();
      close();
    },
    onError: (error) => notify.error(errorMessage(error)),
  });
  const remove = useMutation({
    mutationFn: (item: AdminProduct) => productService.remove(item.id),
    onSuccess: () => {
      notify.success('Product deleted.');
      invalidate();
      setDeleting(null);
    },
    onError: (error) => notify.error(errorMessage(error)),
  });

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((current) => current && { ...current, [key]: value });
    // An error message goes away as soon as its field is changed.
    setErrors((current) => (current[key] ? { ...current, [key]: '' } : current));
  };

  const addPhotos = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    if (!draft || !files.length) return;
    const room = MAX_PHOTOS - draft.images.length;
    if (files.length > room) notify.error(`A product can have ${MAX_PHOTOS} photos.`);
    setUploading(true);
    try {
      for (const file of files.slice(0, room)) {
        const image = await productService.uploadImage(await resizePhoto(file));
        setDraft((current) => current && { ...current, images: [...current.images, image] });
      }
    } catch (error) {
      notify.error(errorMessage(error));
    } finally {
      setUploading(false);
    }
  };

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (!draft || uploading) return;
    const found = validate(draft);
    setErrors(found);
    if (Object.keys(found).length) return;
    save.mutate({
      name: draft.name.trim(),
      category: draft.category.trim(),
      description: draft.description.trim(),
      returnPolicy: draft.returnPolicy.trim(),
      price: Number(draft.price),
      deliveryFee: Number(draft.deliveryFee),
      stock: Number(draft.stock),
      commissionType: draft.commissionType,
      commissionValue: Number(draft.commissionValue),
      images: draft.images.map((image) => image.key),
      isActive: draft.isActive,
    });
  };

  const columns: Column<AdminProduct>[] = [
    {
      key: 'product',
      header: 'Product',
      cell: (item) => (
        <span className="flex items-center gap-3">
          <ProductPhoto url={item.images[0]?.url} alt="" className="h-12 w-12 shrink-0 rounded-lg" />
          <span className="min-w-0">
            <span className="block font-medium text-slate-900 dark:text-white">{item.name}</span>
            <span className="block text-xs text-slate-500 dark:text-slate-400">{item.category || 'No category'}</span>
          </span>
        </span>
      ),
    },
    { key: 'price', header: 'Price', cell: (item) => formatCurrency(item.price, currency) },
    {
      key: 'commission',
      header: 'Commission',
      cell: (item) => (
        <span>
          <span className="block">{formatCurrency(perUnit(item.commissionType, item.commissionValue, item.price), currency)}</span>
          <span className="block text-xs text-slate-500">
            {item.commissionType === 'percent' ? `${item.commissionValue}% of price` : 'Fixed per unit'}
          </span>
        </span>
      ),
    },
    {
      key: 'stock',
      header: 'Stock',
      cell: (item) => <span className={item.stock === 0 ? 'font-semibold text-rose-600' : undefined}>{item.stock}</span>,
      hiddenOnMobile: true,
    },
    { key: 'status', header: 'Status', cell: (item) => <StatusBadge status={item.isActive ? 'active' : 'inactive'} /> },
    {
      key: 'actions',
      header: 'Actions',
      cell: (item) => (
        <div className="flex items-center gap-1">
          {item.isActive && (
            <a
              href={`/shop/${item.slug}`}
              target="_blank"
              rel="noreferrer"
              aria-label={`View ${item.name} in the shop`}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          )}
          <Button variant="outline" size="sm" onClick={() => open(item)}>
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

  const earns =
    draft && isMoney(draft.price) && isMoney(draft.commissionValue)
      ? formatCurrency(perUnit(draft.commissionType, Number(draft.commissionValue), Number(draft.price)), currency)
      : null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Products"
        description="The catalog shown in the shop, with the commission affiliates earn. Inactive products are hidden."
        actions={
          <Button size="sm" onClick={() => open(null)}>
            <Plus className="h-4 w-4" /> New product
          </Button>
        }
      />

      <Card>
        <CardHeader title="All products" />
        <CardBody>
          {query.isError ? (
            <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
          ) : (
            <DataTable
              columns={columns}
              data={products}
              rowKey={(item) => item.id}
              isLoading={query.isLoading}
              caption="Products"
              emptyTitle="No products yet"
              emptyDescription="Add your first product to open the shop."
            />
          )}
        </CardBody>
      </Card>

      <Modal
        open={Boolean(draft)}
        onClose={close}
        size="lg"
        title={editing ? 'Edit product' : 'New product'}
        footer={
          <>
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button onClick={() => submit()} loading={save.isPending} disabled={uploading}>
              Save product
            </Button>
          </>
        }
      >
        {draft && (
          <form className="space-y-4" onSubmit={submit} noValidate>
            <FormField label="Product name" htmlFor="product-name" required error={errors.name}>
              <Input id="product-name" value={draft.name} maxLength={180} onChange={(e) => set('name', e.target.value)} />
            </FormField>
            <FormField label="Category" htmlFor="product-category" hint="Customers can filter the shop by this.">
              <Input
                id="product-category"
                list="product-categories"
                value={draft.category}
                maxLength={80}
                onChange={(e) => set('category', e.target.value)}
              />
              <datalist id="product-categories">
                {categories.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </FormField>

            <div className="grid gap-4 sm:grid-cols-3">
              <FormField label={`Price (${currency})`} htmlFor="product-price" required error={errors.price}>
                <Input id="product-price" inputMode="decimal" value={draft.price} onChange={(e) => set('price', e.target.value)} />
              </FormField>
              <FormField label="Delivery charge" htmlFor="product-delivery" error={errors.deliveryFee} hint="Per order.">
                <Input id="product-delivery" inputMode="decimal" value={draft.deliveryFee} onChange={(e) => set('deliveryFee', e.target.value)} />
              </FormField>
              <FormField label="Stock" htmlFor="product-stock" error={errors.stock} hint="Units available.">
                <Input id="product-stock" inputMode="numeric" value={draft.stock} onChange={(e) => set('stock', e.target.value)} />
              </FormField>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Commission type" htmlFor="product-commission-type">
                <Select
                  id="product-commission-type"
                  value={draft.commissionType}
                  onChange={(e) => set('commissionType', e.target.value as Draft['commissionType'])}
                >
                  <option value="percent">Percentage of price</option>
                  <option value="fixed">Fixed amount per unit</option>
                </Select>
              </FormField>
              <FormField
                label={draft.commissionType === 'percent' ? 'Commission (%)' : `Commission (${currency})`}
                htmlFor="product-commission"
                error={errors.commissionValue}
                hint={earns ? `The affiliate earns ${earns} per unit.` : undefined}
              >
                <Input
                  id="product-commission"
                  inputMode="decimal"
                  value={draft.commissionValue}
                  onChange={(e) => set('commissionValue', e.target.value)}
                />
              </FormField>
            </div>

            <fieldset>
              <legend className="text-sm font-medium text-ink-700 dark:text-ink-200">Photos</legend>
              <div className="mt-2 flex flex-wrap gap-3">
                {draft.images.map((image, index) => (
                  <div key={image.key} className="relative">
                    <img src={image.url} alt={`Photo ${index + 1}`} className="h-20 w-20 rounded-lg object-cover" />
                    <button
                      type="button"
                      aria-label={`Remove photo ${index + 1}`}
                      onClick={() => set('images', draft.images.filter((item) => item.key !== image.key))}
                      className="absolute -right-2 -top-2 rounded-full bg-rose-600 p-1 text-white shadow"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                    {index === 0 ? (
                      <span className="mt-1 block text-center text-xs font-semibold text-brand-700 dark:text-brand-300">Cover</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => set('images', [image, ...draft.images.filter((item) => item.key !== image.key)])}
                        className="mt-1 flex w-full items-center justify-center gap-1 text-xs text-slate-500 hover:text-brand-700"
                      >
                        <Star className="h-3 w-3" aria-hidden="true" /> Cover
                      </button>
                    )}
                  </div>
                ))}
                {draft.images.length < MAX_PHOTOS && (
                  <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-300 text-xs text-slate-500 focus-within:ring-2 focus-within:ring-brand-600 hover:border-brand-500 dark:border-slate-700">
                    <ImagePlus className="h-5 w-5" aria-hidden="true" />
                    {uploading ? 'Adding…' : 'Add'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      multiple
                      disabled={uploading}
                      onChange={(event) => void addPhotos(event)}
                      className="sr-only"
                      aria-label="Add photos"
                    />
                  </label>
                )}
              </div>
              <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">Up to {MAX_PHOTOS}. Square photos look best.</p>
            </fieldset>

            <FormField label="Description" htmlFor="product-description">
              <Textarea id="product-description" rows={4} maxLength={5000} value={draft.description} onChange={(e) => set('description', e.target.value)} />
            </FormField>
            <FormField label="Return policy" htmlFor="product-returns" hint="Shown to customers before they order.">
              <Textarea id="product-returns" rows={2} maxLength={2000} value={draft.returnPolicy} onChange={(e) => set('returnPolicy', e.target.value)} />
            </FormField>
            <Checkbox label="Active (visible in the shop)" checked={draft.isActive} onChange={(e) => set('isActive', e.target.checked)} />
            <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true">
              Save
            </button>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete product"
        message={deleting ? `Delete "${deleting.name}" and its photos? Shared links to it will stop working.` : ''}
        confirmLabel="Delete"
        tone="danger"
        loading={remove.isPending}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting);
        }}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
