/** The lessons of a course: a table with view, edit, reorder and delete, plus an add/edit dialog. */
import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Eye, Pencil, Plus, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Checkbox, FormField, Input, Textarea } from '@/components/ui/FormField';
import { Modal } from '@/components/ui/Modal';
import type { LessonDraft } from '@/types';
import { formatDuration } from '@/utils/format';
import { getEmbedUrl, isPlayableVideo } from '@/utils/video';

type Row = LessonDraft & { key: string; position: number };
type Form = { title: string; description: string; videoUrl: string; minutes: string; isFree: boolean };

function LessonVideo({ lesson }: { lesson: LessonDraft }) {
  const frame = 'aspect-video w-full rounded-xl bg-black';
  const embed = getEmbedUrl(lesson.videoUrl);
  if (!lesson.videoUrl) return <p className="text-sm text-slate-500 dark:text-slate-400">No video added yet.</p>;
  if (embed) {
    return (
      <iframe
        src={embed}
        title={lesson.title}
        className={frame}
        allow="encrypted-media; picture-in-picture"
        allowFullScreen
      />
    );
  }
  if (isPlayableVideo(lesson.videoUrl)) {
    return <video src={lesson.videoUrl} controls preload="metadata" className={frame} aria-label={lesson.title} />;
  }
  return <p className="break-all text-sm">{lesson.videoUrl}</p>;
}

export function LessonManager({
  lessons,
  onChange,
  saving,
}: {
  lessons: LessonDraft[];
  /** Receives the whole list in its new order; resolves false if it could not be saved. */
  onChange: (next: LessonDraft[], message: string) => Promise<boolean>;
  saving: boolean;
}) {
  const [viewing, setViewing] = useState<Row | null>(null);
  const [removing, setRemoving] = useState<Row | null>(null);
  /** Index being edited, -1 for a new lesson, null when the dialog is closed. */
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState<Form>({ title: '', description: '', videoUrl: '', minutes: '0', isFree: false });
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});

  const rows: Row[] = lessons.map((lesson, index) => ({
    ...lesson,
    key: lesson.id ?? `new-${index}`,
    position: index + 1,
  }));

  const open = (index: number) => {
    const lesson = lessons[index];
    setForm({
      title: lesson?.title ?? '',
      description: lesson?.description ?? '',
      videoUrl: lesson?.videoUrl ?? '',
      minutes: String(Math.round((lesson?.durationSeconds ?? 0) / 60)),
      isFree: lesson?.isFree ?? false,
    });
    setErrors({});
    setViewing(null);
    setEditing(index);
  };

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    const url = form.videoUrl.trim();
    const minutes = Number(form.minutes || 0);
    const found: Partial<Record<keyof Form, string>> = {};
    if (!form.title.trim()) found.title = 'Lesson title is required.';
    if (url && !/^https?:\/\//i.test(url) && !url.startsWith('/')) found.videoUrl = 'Enter a valid video URL.';
    if (!Number.isFinite(minutes) || minutes < 0) found.minutes = 'Enter the duration in minutes.';
    setErrors(found);
    if (Object.keys(found).length || editing === null) return;

    const previous = lessons[editing];
    // Keep the exact seconds when the shown minutes were not changed.
    const unchanged = previous && Math.round(previous.durationSeconds / 60) === minutes;
    const lesson: LessonDraft = {
      id: previous?.id,
      title: form.title.trim(),
      description: form.description.trim(),
      videoUrl: url,
      durationSeconds: unchanged ? previous.durationSeconds : Math.round(minutes * 60),
      isFree: form.isFree,
      sortOrder: 0,
    };
    const next = previous ? lessons.map((item, i) => (i === editing ? lesson : item)) : [...lessons, lesson];
    if (await onChange(next, previous ? 'Lesson updated.' : 'Lesson added.')) setEditing(null);
  };

  const move = (from: number, to: number) => {
    const next = [...lessons];
    next.splice(to, 0, ...next.splice(from, 1));
    void onChange(next, 'Lesson order updated.');
  };

  const iconButton = (label: string, icon: JSX.Element, onClick: () => void, disabled = false) => (
    <Button type="button" variant="ghost" size="sm" aria-label={label} title={label} onClick={onClick} disabled={disabled}>
      {icon}
    </Button>
  );

  const columns: Column<Row>[] = [
    { key: 'position', header: '#', cell: (row) => row.position },
    {
      key: 'title',
      header: 'Lesson',
      cell: (row) => (
        <span className="block max-w-xs">
          <span className="block font-medium text-slate-900 dark:text-white">{row.title}</span>
          <span className="line-clamp-1 text-xs text-slate-500 dark:text-slate-400">{row.description}</span>
        </span>
      ),
    },
    {
      key: 'duration',
      header: 'Duration',
      cell: (row) => (row.durationSeconds ? formatDuration(row.durationSeconds) : '—'),
      hiddenOnMobile: true,
    },
    {
      key: 'video',
      header: 'Video',
      cell: (row) => <Badge variant={row.videoUrl ? 'success' : 'neutral'}>{row.videoUrl ? 'Added' : 'Missing'}</Badge>,
      hiddenOnMobile: true,
    },
    {
      key: 'access',
      header: 'Access',
      cell: (row) => <Badge variant={row.isFree ? 'brand' : 'neutral'}>{row.isFree ? 'Free preview' : 'Paid'}</Badge>,
      hiddenOnMobile: true,
    },
    {
      key: 'actions',
      header: 'Actions',
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-1">
          <Button type="button" variant="outline" size="sm" onClick={() => setViewing(row)}>
            <Eye className="h-3.5 w-3.5" /> View
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => open(row.position - 1)} disabled={saving}>
            <Pencil className="h-3.5 w-3.5" /> Edit
          </Button>
          {iconButton(`Move ${row.title} up`, <ArrowUp className="h-4 w-4" />, () => move(row.position - 1, row.position - 2), saving || row.position === 1)}
          {iconButton(`Move ${row.title} down`, <ArrowDown className="h-4 w-4" />, () => move(row.position - 1, row.position), saving || row.position === lessons.length)}
          {iconButton(`Delete ${row.title}`, <Trash2 className="h-4 w-4 text-rose-500" />, () => setRemoving(row), saving)}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button type="button" size="sm" onClick={() => open(-1)} disabled={saving}>
          <Plus className="h-4 w-4" /> Add lesson
        </Button>
      </div>

      <DataTable
        columns={columns}
        data={rows}
        rowKey={(row) => row.key}
        caption="Course lessons"
        emptyTitle="No lessons yet"
        emptyDescription="Use Add lesson to create the first one."
      />

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        size="lg"
        title={editing === -1 ? 'Add lesson' : 'Edit lesson'}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button type="button" onClick={() => void submit()} loading={saving}>
              {editing === -1 ? 'Add lesson' : 'Save lesson'}
            </Button>
          </>
        }
      >
        <form className="space-y-4" onSubmit={submit} noValidate>
          <FormField label="Title" htmlFor="lesson-title" required error={errors.title}>
            <Input id="lesson-title" maxLength={180} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </FormField>
          <FormField label="Description" htmlFor="lesson-description">
            <Textarea id="lesson-description" rows={3} maxLength={4000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </FormField>
          <FormField
            label="Video URL"
            htmlFor="lesson-video"
            error={errors.videoUrl}
            hint="Optional while drafting. YouTube or other embeddable URLs work."
          >
            <Input id="lesson-video" type="url" maxLength={500} placeholder="https://…" value={form.videoUrl} onChange={(e) => setForm({ ...form, videoUrl: e.target.value })} />
          </FormField>
          <FormField label="Duration (minutes)" htmlFor="lesson-duration" error={errors.minutes}>
            <Input id="lesson-duration" type="number" min="0" step="1" value={form.minutes} onChange={(e) => setForm({ ...form, minutes: e.target.value })} />
          </FormField>
          <Checkbox label="Free preview lesson" checked={form.isFree} onChange={(e) => setForm({ ...form, isFree: e.target.checked })} />
          <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true">
            Save
          </button>
        </form>
      </Modal>

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        size="lg"
        title={viewing?.title ?? ''}
        footer={
          viewing && (
            <Button type="button" variant="outline" onClick={() => open(viewing.position - 1)}>
              <Pencil className="h-3.5 w-3.5" /> Edit lesson
            </Button>
          )
        }
      >
        {viewing && (
          <div className="space-y-4">
            <LessonVideo lesson={viewing} />
            <div className="flex flex-wrap gap-2">
              <Badge variant="neutral">Lesson {viewing.position}</Badge>
              <Badge variant="neutral">{viewing.durationSeconds ? formatDuration(viewing.durationSeconds) : 'No duration'}</Badge>
              <Badge variant={viewing.isFree ? 'brand' : 'neutral'}>{viewing.isFree ? 'Free preview' : 'Paid'}</Badge>
            </div>
            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {viewing.description || 'No description.'}
            </p>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(removing)}
        title="Delete lesson"
        message={removing ? `Delete "${removing.title}"? Students' progress on this lesson is removed too.` : ''}
        confirmLabel="Delete"
        tone="danger"
        loading={saving}
        onConfirm={() => {
          if (!removing) return;
          void onChange(
            lessons.filter((_, index) => index !== removing.position - 1),
            'Lesson deleted.',
          ).then((ok) => ok && setRemoving(null));
        }}
        onCancel={() => setRemoving(null)}
      />
    </div>
  );
}
