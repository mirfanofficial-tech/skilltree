/** A course or package cover image: paste a link to a picture kept elsewhere, or upload one. */
import { useRef, useState, type ChangeEvent } from 'react';
import { ImagePlus, Info, X } from 'lucide-react';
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
  noun = 'course',
}: {
  /** What is stored: an https link or an uploaded file name. */
  value: string;
  /** What to show for it. */
  preview: string;
  onChange: (key: string, url: string) => void;
  onBusy: (busy: boolean) => void;
  /** What the picture belongs to, for the wording. */
  noun?: 'course' | 'package' | 'team member';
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
        <div className={`relative w-full ${noun === 'team member' ? 'max-w-[10rem]' : 'max-w-xs'}`}>
          <img
            src={preview}
            alt={`${noun} thumbnail preview`}
            referrerPolicy="no-referrer"
            className={`w-full rounded-xl border border-slate-200 object-cover dark:border-slate-700 ${noun === 'team member' ? 'aspect-square max-w-[10rem]' : 'aspect-video'}`}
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
        <p className="text-sm text-slate-500">No thumbnail yet. The {noun} shows generated artwork until you add one.</p>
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
      <details className="group rounded-xl border border-slate-200 bg-slate-50 text-sm dark:border-slate-700 dark:bg-slate-900/50">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-2.5 font-medium text-slate-700 dark:text-slate-200">
          <Info className="h-4 w-4 text-brand-600" aria-hidden="true" />
          How to add a thumbnail
          <span className="ml-auto text-xs font-normal text-slate-500 group-open:hidden">Show</span>
          <span className="ml-auto hidden text-xs font-normal text-slate-500 group-open:inline">Hide</span>
        </summary>
        <div className="space-y-3 border-t border-slate-200 px-4 py-3 text-slate-600 dark:border-slate-700 dark:text-slate-300">
          <div>
            <p className="font-semibold text-slate-800 dark:text-slate-100">Picture to use</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li>
                {noun === 'team member'
                  ? 'A square picture of the face or logo, for example 600 × 600 pixels. Other shapes are cropped to a square.'
                  : 'Wide, 16:9 shape, for example 1280 × 720 pixels. Other shapes are cropped to fit the cards.'}
              </li>
              <li>JPG, PNG or WebP, up to 2 MB. Uploaded pictures are shrunk to web size for you.</li>
              <li>Keep the main subject and any text in the middle, because card edges are trimmed.</li>
              <li>Use only pictures you own or have the right to use.</li>
            </ul>
          </div>
          <div>
            <p className="font-semibold text-slate-800 dark:text-slate-100">Option 1: upload</p>
            <ol className="mt-1 list-decimal space-y-1 pl-5">
              <li>Press Upload and choose the picture from your computer or phone.</li>
              <li>Wait for the preview to appear above.</li>
              <li>Press Save changes (or Create {noun}) at the bottom of the page.</li>
            </ol>
          </div>
          <div>
            <p className="font-semibold text-slate-800 dark:text-slate-100">Option 2: paste a link</p>
            <ol className="mt-1 list-decimal space-y-1 pl-5">
              <li>Open the picture where it is stored, right-click it and choose Copy image address.</li>
              <li>Paste the link into the box and press Use link. It must start with https:// and open as a picture on its own, not as a web page.</li>
              <li>Press Save changes at the bottom of the page.</li>
            </ol>
            <p className="mt-1 text-xs text-slate-500">
              If the picture is later removed from the other website, the {noun} shows its plain artwork again. Uploading keeps a copy on this site.
            </p>
          </div>
          <div>
            <p className="font-semibold text-slate-800 dark:text-slate-100">Change or remove</p>
            <p className="mt-1">Press the red × on the preview to remove it, then add a new one and save. A {noun} with no thumbnail shows colourful generated artwork.</p>
          </div>
        </div>
      </details>
    </div>
  );
}
