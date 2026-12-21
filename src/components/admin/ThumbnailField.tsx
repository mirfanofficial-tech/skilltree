/** A course's cover image: paste a link to a picture kept elsewhere, or upload one. */
import { useRef, useState, type ChangeEvent } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/FormField';
import { adminService } from '@/services/adminService';
import { errorMessage } from '@/services/errors';
import { resizePhoto } from '@/utils/image';
import { notify } from '@/utils/toast';

export function ThumbnailField({
  value,
  preview,
  onChange,
  onBusy,
}: {
  /** What is stored: an https link or an uploaded file name. */
  value: string;
  /** What to show for it. */
  preview: string;
  onChange: (key: string, url: string) => void;
  onBusy: (busy: boolean) => void;
}) {
  const [link, setLink] = useState('');
  const [working, setWorking] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const busy = (state: boolean) => {
    setWorking(state);
    onBusy(state);
  };

  const useLink = () => {
    const url = link.trim();
    if (!url) return;
    if (!/^https:\/\/[^\s"'<>\\]+$/.test(url) || url.length > 500) {
      notify.error('Paste a link that starts with https://');
      return;
    }
    busy(true);
    const image = new Image();
    image.referrerPolicy = 'no-referrer';
    image.onload = () => {
      onChange(url, url);
      setLink('');
      busy(false);
    };
    image.onerror = () => {
      notify.error('That link does not open as a picture.');
      busy(false);
    };
    image.src = url;
  };

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0];
    event.target.value = '';
    if (!chosen) return;
    busy(true);
    try {
      const saved = await adminService.uploadCourseImage(await resizePhoto(chosen, 1280));
      onChange(saved.key, saved.url);
    } catch (error) {
      notify.error(errorMessage(error));
    } finally {
      busy(false);
    }
  };

  return (
    <div className="space-y-3">
      {value ? (
        <div className="relative w-full max-w-xs">
          <img
            src={preview}
            alt="Course thumbnail preview"
            referrerPolicy="no-referrer"
            className="aspect-video w-full rounded-xl border border-slate-200 object-cover dark:border-slate-700"
          />
          <button
            type="button"
            aria-label="Remove thumbnail"
            onClick={() => onChange('', '')}
            className="absolute -right-2 -top-2 rounded-full bg-rose-600 p-1 text-white shadow"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <p className="text-sm text-slate-500">No thumbnail yet. The course shows generated artwork until you add one.</p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          aria-label="Thumbnail link"
          placeholder="https://… link to a picture"
          value={link}
          onChange={(event) => setLink(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              useLink();
            }
          }}
        />
        <Button type="button" variant="outline" size="sm" onClick={useLink} disabled={working || !link.trim()}>
          Use link
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => file.current?.click()} disabled={working}>
          <ImagePlus className="h-4 w-4" aria-hidden="true" /> {working ? 'Working…' : 'Upload'}
        </Button>
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => void upload(event)} />
      </div>
      <p className="text-xs text-slate-500">Wide pictures about 16:9 look best. JPG, PNG or WebP.</p>
    </div>
  );
}
