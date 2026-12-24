/**
 * One admin screen for the content lists: reviews, team, FAQs and community links.
 * Each kind is described by its fields; the table and form are shared.
 */
import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Checkbox, FormField, Input, Select, Textarea } from '@/components/ui/FormField';
import { PageHeader } from '@/components/ui/Misc';
import { Modal } from '@/components/ui/Modal';
import { ErrorState } from '@/components/ui/States';
import { ThumbnailField } from '@/components/admin/ThumbnailField';
import { contentService, type ContentInput } from '@/services/contentService';
import { errorMessage } from '@/services/errors';
import type { ContentKind, ContentMap } from '@/types';
import { notify } from '@/utils/toast';

interface Field {
  name: string;
  label: string;
  type?: 'textarea' | 'rating' | 'tags' | 'platform' | 'url' | 'image';
  required?: boolean;
  maxLength?: number;
  hint?: string;
}

interface Config {
  title: string;
  singular: string;
  description: string;
  /** Field shown as the main table column, and the one shown beneath it. */
  primary: string;
  secondary: string;
  fields: Field[];
}

const PLATFORMS = [
  ['whatsapp', 'WhatsApp'],
  ['youtube', 'YouTube'],
  ['tiktok', 'TikTok'],
  ['instagram', 'Instagram'],
  ['facebook', 'Facebook'],
] as const;

const configs: Record<ContentKind, Config> = {
  community: {
    title: 'Community links',
    singular: 'community link',
    description: 'Channels shown on the Community page of the student and affiliate panels.',
    primary: 'label',
    secondary: 'url',
    fields: [
      { name: 'platform', label: 'Platform', type: 'platform', required: true },
      { name: 'label', label: 'Name', required: true, maxLength: 80 },
      { name: 'url', label: 'Link', type: 'url', maxLength: 500, hint: 'Leave blank to show "Link coming soon".' },
    ],
  },
  reviews: {
    title: 'Reviews',
    singular: 'review',
    description: 'Written and video reviews shown on the Reviews page; written ones also on the homepage.',
    primary: 'name',
    secondary: 'quote',
    fields: [
      { name: 'name', label: 'Name', required: true, maxLength: 120 },
      { name: 'detail', label: 'Course or role', maxLength: 160 },
      { name: 'quote', label: 'Written review', type: 'textarea', maxLength: 2000 },
      {
        name: 'videoUrl',
        label: 'Video link',
        type: 'url',
        maxLength: 500,
        hint: 'For a video review: a YouTube, Vimeo or .mp4 link plays on the page; other links open in a new tab.',
      },
      { name: 'rating', label: 'Rating (1 to 5)', type: 'rating', required: true },
    ],
  },
  team: {
    title: 'Team',
    singular: 'team member',
    description: 'Trainer profiles shown on the homepage.',
    primary: 'name',
    secondary: 'role',
    fields: [
      { name: 'name', label: 'Name', required: true, maxLength: 120 },
      { name: 'role', label: 'Role', required: true, maxLength: 120 },
      { name: 'bio', label: 'Bio', type: 'textarea', maxLength: 2000 },
      { name: 'tags', label: 'Tags', type: 'tags', hint: 'Separate with commas, up to 10.' },
      { name: 'photoKey', label: 'Picture or logo', type: 'image' },
    ],
  },
  faqs: {
    title: 'FAQs',
    singular: 'FAQ',
    description: 'Questions and answers shown on the homepage.',
    primary: 'question',
    secondary: 'answer',
    fields: [
      { name: 'question', label: 'Question', required: true, maxLength: 300 },
      { name: 'answer', label: 'Answer', type: 'textarea', required: true, maxLength: 4000 },
    ],
  },
};

type Item = ContentMap[ContentKind];
type Draft = Record<string, string> & { sortOrder: string };

function toDraft(config: Config, item: Item | null, nextOrder: number): { values: Draft; isActive: boolean } {
  const source = (item ?? {}) as unknown as Record<string, unknown>;
  const values = { sortOrder: String(item?.sortOrder ?? nextOrder) } as Draft;
  for (const field of config.fields) {
    const value = source[field.name];
    values[field.name] = Array.isArray(value) ? value.join(', ') : String(value ?? (field.type === 'rating' ? 5 : field.type === 'platform' ? 'whatsapp' : ''));
  }
  return { values, isActive: item?.isActive ?? true };
}

function toPayload(config: Config, values: Draft, isActive: boolean) {
  const payload: Record<string, unknown> = { sortOrder: Number(values.sortOrder) || 0, isActive };
  for (const field of config.fields) {
    const value = values[field.name].trim();
    if (field.type === 'rating') payload[field.name] = Number(value);
    else if (field.type === 'tags') payload[field.name] = value.split(',').map((tag) => tag.trim()).filter(Boolean);
    else payload[field.name] = value;
  }
  return payload as unknown as ContentInput<ContentKind>;
}

function validate(config: Config, values: Draft): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of config.fields) {
    const value = values[field.name].trim();
    if (field.required && !value) errors[field.name] = `${field.label} is required.`;
    else if (field.type === 'rating' && !/^[1-5]$/.test(value)) errors[field.name] = 'Enter a whole number from 1 to 5.';
    else if (field.type === 'url' && value && !/^https?:\/\/\S+$/.test(value)) {
      errors[field.name] = 'Enter a full address starting with https://';
    } else if (field.type === 'tags') {
      const tags = value.split(',').map((tag) => tag.trim()).filter(Boolean);
      if (tags.length > 10 || tags.some((tag) => tag.length > 40)) {
        errors[field.name] = 'Use at most 10 tags of 40 characters each.';
      }
    }
  }
  if ('videoUrl' in values && !values.quote.trim() && !values.videoUrl.trim()) {
    errors.quote = 'Add the written review or a video link.';
  }
  if (!/^\d{1,5}$/.test(values.sortOrder.trim())) errors.sortOrder = 'Enter a whole number, zero or greater.';
  return errors;
}

export default function AdminContentPage({ kind }: { kind: ContentKind }) {
  const config = configs[kind];
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<Item | null>(null);
  const [form, setForm] = useState<{ values: Draft; isActive: boolean } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [photoPreview, setPhotoPreview] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [deleting, setDeleting] = useState<Item | null>(null);

  const itemsQuery = useQuery({
    queryKey: ['admin', 'content', kind],
    queryFn: () => contentService.adminList(kind),
  });
  const items: Item[] = itemsQuery.data ?? [];

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'content', kind] });
    void queryClient.invalidateQueries({ queryKey: ['content', kind] });
  };

  const close = () => {
    setForm(null);
    setEditing(null);
    setErrors({});
  };

  const saveMutation = useMutation({
    mutationFn: (payload: ContentInput<ContentKind>) =>
      editing ? contentService.update(kind, editing.id, payload) : contentService.create(kind, payload),
    onSuccess: () => {
      notify.success('Saved.');
      invalidate();
      close();
    },
    onError: (error) => notify.error(errorMessage(error)),
  });

  const deleteMutation = useMutation({
    mutationFn: (item: Item) => contentService.remove(kind, item.id),
    onSuccess: () => {
      notify.success('Deleted.');
      invalidate();
      setDeleting(null);
    },
    onError: (error) => notify.error(errorMessage(error)),
  });

  const open = (item: Item | null) => {
    const nextOrder = Math.max(0, ...items.map((row) => row.sortOrder)) + 1;
    setEditing(item);
    setErrors({});
    setPhotoPreview(String((item as unknown as Record<string, unknown> | null)?.photo ?? ''));
    setForm(toDraft(config, item, nextOrder));
  };

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (!form) return;
    const found = validate(config, form.values);
    setErrors(found);
    if (photoBusy) return;
    if (Object.keys(found).length === 0) {
      const payload = toPayload(config, form.values, form.isActive) as unknown as Record<string, unknown>;
      // The address too, so the demo backend can show the picture; the server works it out itself.
      if (config.fields.some((field) => field.type === 'image')) payload.photo = photoPreview;
      saveMutation.mutate(payload as unknown as ContentInput<ContentKind>);
    }
  };

  const setValue = (name: string, value: string) =>
    setForm((current) => current && { ...current, values: { ...current.values, [name]: value } });

  const text = (item: Item, name: string) => String((item as unknown as Record<string, unknown>)[name] ?? '');

  const columns: Column<Item>[] = [
    {
      key: 'content',
      header: config.title,
      cell: (item) => (
        <span className="block max-w-md">
          <span className="block font-medium text-slate-900 dark:text-white">{text(item, config.primary)}</span>
          <span className="line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{text(item, config.secondary) || text(item, 'videoUrl')}</span>
        </span>
      ),
    },
    { key: 'sortOrder', header: 'Order', cell: (item) => item.sortOrder, hiddenOnMobile: true },
    {
      key: 'status',
      header: 'Status',
      cell: (item) => <StatusBadge status={item.isActive ? 'active' : 'inactive'} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      cell: (item) => (
        <div className="flex flex-wrap items-center gap-1">
          <Button variant="outline" size="sm" onClick={() => open(item)}>
            <Pencil className="h-3.5 w-3.5" /> Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
            onClick={() => setDeleting(item)}
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title={config.title}
        description={`${config.description} Inactive items are hidden.`}
        actions={
          <Button size="sm" onClick={() => open(null)}>
            <Plus className="h-4 w-4" /> New {config.singular}
          </Button>
        }
      />

      <Card>
        <CardHeader title={`All ${config.title === 'FAQs' ? 'FAQs' : config.title.toLowerCase()}`} />
        <CardBody>
          {itemsQuery.isError ? (
            <ErrorState message={errorMessage(itemsQuery.error)} onRetry={() => void itemsQuery.refetch()} />
          ) : (
            <DataTable
              columns={columns}
              data={items}
              rowKey={(item) => item.id}
              isLoading={itemsQuery.isLoading}
              caption={config.title}
              emptyTitle="Nothing here yet"
              emptyDescription="Add an item to show it to your visitors."
            />
          )}
        </CardBody>
      </Card>

      <Modal
        open={Boolean(form)}
        onClose={close}
        title={`${editing ? 'Edit' : 'New'} ${config.singular}`}
        footer={
          <>
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button onClick={() => submit()} loading={saveMutation.isPending} disabled={photoBusy}>
              Save
            </Button>
          </>
        }
      >
        {form && (
          <form className="space-y-4" onSubmit={submit} noValidate>
            {config.fields.map((field) => {
              const id = `${kind}-${field.name}`;
              const props = {
                id,
                value: form.values[field.name],
                maxLength: field.maxLength,
              };
              return (
                <FormField
                  key={field.name}
                  label={field.label}
                  htmlFor={id}
                  required={field.required}
                  hint={field.hint}
                  error={errors[field.name]}
                >
                  {field.type === 'image' ? (
                    <ThumbnailField
                      noun="team member"
                      value={form.values[field.name]}
                      preview={photoPreview}
                      onChange={(key, url) => {
                        setValue(field.name, key);
                        setPhotoPreview(url);
                      }}
                      onBusy={setPhotoBusy}
                    />
                  ) : field.type === 'platform' ? (
                    <Select {...props} onChange={(event) => setValue(field.name, event.target.value)}>
                      {PLATFORMS.map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </Select>
                  ) : field.type === 'textarea' ? (
                    <Textarea {...props} rows={4} onChange={(event) => setValue(field.name, event.target.value)} />
                  ) : (
                    <Input
                      {...props}
                      type={field.type === 'rating' ? 'number' : 'text'}
                      min={field.type === 'rating' ? 1 : undefined}
                      max={field.type === 'rating' ? 5 : undefined}
                      onChange={(event) => setValue(field.name, event.target.value)}
                    />
                  )}
                </FormField>
              );
            })}
            <FormField label="Sort order" htmlFor={`${kind}-order`} error={errors.sortOrder} hint="Lower numbers show first.">
              <Input
                id={`${kind}-order`}
                type="number"
                min={0}
                value={form.values.sortOrder}
                onChange={(event) => setValue('sortOrder', event.target.value)}
              />
            </FormField>
            <Checkbox
              label="Active (visible on the website)"
              checked={form.isActive}
              onChange={(event) => setForm({ ...form, isActive: event.target.checked })}
            />
            <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true">
              Save
            </button>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title={`Delete ${config.singular}`}
        message={deleting ? `Delete "${text(deleting, config.primary)}"? This cannot be undone.` : ''}
        confirmLabel="Delete"
        tone="danger"
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleting) deleteMutation.mutate(deleting);
        }}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
