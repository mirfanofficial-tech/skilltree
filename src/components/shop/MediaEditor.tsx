/** A product's photos or videos: paste links to files kept elsewhere, or upload from this device. */
import { useState, type ChangeEvent } from 'react';
import { Film, ImagePlus, Link2, Star, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/FormField';
import { errorMessage } from '@/services/errors';
import { productService } from '@/services/productService';
import type { ProductImage } from '@/types';
import { resizePhoto } from '@/utils/image';
import { notify } from '@/utils/toast';
import { getEmbedUrl, getVideoThumbnail, isVideoFile } from '@/utils/video';

const MAX_VIDEO_MB = 50;

/** Whether a link really is a picture; a page that merely shows one is not. */
const loadsAsImage = (url: string) =>
  new Promise<boolean>((resolve) => {
    const image = new Image();
    const timer = window.setTimeout(() => resolve(false), 15_000);
    const done = (ok: boolean) => () => {
      window.clearTimeout(timer);
      resolve(ok);
    };
    image.referrerPolicy = 'no-referrer';
    image.onload = done(true);
    image.onerror = done(false);
    image.src = url;
  });

/** Why a pasted link cannot be used, or nothing when it can. */
async function refusal(kind: 'image' | 'video', url: string): Promise<string> {
  if (!/^https:\/\/[^\s"'<>\\]+$/.test(url) || url.length > 1000) return 'is not an https:// link';
  if (kind === 'video') {
    return getEmbedUrl(url) || isVideoFile(url) ? '' : 'is not a YouTube, Vimeo, .mp4 or .webm link';
  }
  return (await loadsAsImage(url)) ? '' : 'does not open as a picture';
}

export function MediaEditor({
  kind,
  items,
  max,
  onChange,
  onBusy,
}: {
  kind: 'image' | 'video';
  items: ProductImage[];
  max: number;
  onChange: (update: (current: ProductImage[]) => ProductImage[]) => void;
  onBusy: (busy: boolean) => void;
}) {
  const [links, setLinks] = useState('');
  const [working, setWorking] = useState('');
  const image = kind === 'image';
  const noun = image ? 'photo' : 'video';
  const room = max - items.length;

  const busy = (text: string) => {
    setWorking(text);
    onBusy(Boolean(text));
  };
  const add = (item: ProductImage) =>
    onChange((current) =>
      current.length >= max || current.some((other) => other.key === item.key) ? current : [...current, item],
    );

  const addLinks = async () => {
    const typed = [...new Set(links.split(/\s+/).filter(Boolean))];
    if (!typed.length || working) return;
    busy('Checking…');
    const rejected: string[] = [];
    let free = room;
    for (const url of typed) {
      if (items.some((item) => item.key === url)) continue;
      const why = free > 0 ? await refusal(kind, url) : `was left out: only ${max} ${noun}s are allowed`;
      if (why) {
        rejected.push(url);
        notify.error(`${url.slice(0, 60)}${url.length > 60 ? '…' : ''} ${why}.`);
      } else {
        add({ key: url, url });
        free -= 1;
      }
    }
    // Anything refused stays in the box to be corrected.
    setLinks(rejected.join('\n'));
    busy('');
  };

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    if (!files.length) return;
    if (files.length > room) notify.error(`A product can have ${max} ${noun}s.`);
    try {
      for (const file of files.slice(0, room)) {
        if (image) {
          busy('Uploading…');
          add(await productService.uploadImage(await resizePhoto(file)));
        } else if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
          notify.error(`${file.name} is larger than ${MAX_VIDEO_MB} MB.`);
        } else {
          busy('Uploading…');
          add(await productService.uploadVideo(file, (percent) => busy(`Uploading ${percent}%`)));
        }
      }
    } catch (error) {
      notify.error(errorMessage(error));
    } finally {
      busy('');
    }
  };

  const tile = (item: ProductImage, index: number) => {
    const picture = image ? item.url : getVideoThumbnail(item.url);
    return (
      <div key={item.key} className="relative w-20">
        {picture ? (
          <img src={picture} alt={`${noun} ${index + 1}`} referrerPolicy="no-referrer" className="h-20 w-20 rounded-lg object-cover" />
        ) : (
          <span title={item.url} className="flex h-20 w-20 flex-col items-center justify-center rounded-lg bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <Film className="h-6 w-6" aria-hidden="true" />
            <span className="text-xs">Video {index + 1}</span>
          </span>
        )}
        <button
          type="button"
          aria-label={`Remove ${noun} ${index + 1}`}
          onClick={() => onChange((current) => current.filter((other) => other.key !== item.key))}
          className="absolute -right-2 -top-2 rounded-full bg-rose-600 p-1 text-white shadow"
        >
          <X className="h-3 w-3" aria-hidden="true" />
        </button>
        {image &&
          (index === 0 ? (
            <span className="mt-1 block text-center text-xs font-semibold text-brand-700 dark:text-brand-300">Cover</span>
          ) : (
            <button
              type="button"
              onClick={() => onChange((current) => [item, ...current.filter((other) => other.key !== item.key)])}
              className="mt-1 flex w-full items-center justify-center gap-1 text-xs text-slate-500 hover:text-brand-700"
            >
              <Star className="h-3 w-3" aria-hidden="true" /> Cover
            </button>
          ))}
      </div>
    );
  };

  const Icon = image ? ImagePlus : Upload;

  return (
    <fieldset className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
      <legend className="px-1 text-sm font-medium text-ink-700 dark:text-ink-200">
        {image ? 'Photos' : 'Videos'} ({items.length}/{max})
      </legend>
      {items.length > 0 && <div className="flex flex-wrap gap-3 pt-2">{items.map(tile)}</div>}
      {room > 0 && (
        <>
          <Textarea
            id={`product-${noun}-links`}
            rows={2}
            value={links}
            onChange={(event) => setLinks(event.target.value)}
            placeholder={image ? 'Paste picture links, one per line' : 'Paste video links (YouTube, Vimeo or .mp4), one per line'}
            aria-label={`Paste ${noun} links`}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => void addLinks()} disabled={!links.trim() || Boolean(working)}>
              <Link2 className="h-3.5 w-3.5" /> Add {noun} links
            </Button>
            <label className="relative inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-300 px-3 py-1.5 text-xs font-semibold focus-within:ring-2 focus-within:ring-brand-600 hover:border-brand-500 dark:border-slate-700">
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              Upload {noun}s
              <input
                type="file"
                accept={image ? 'image/png,image/jpeg,image/webp' : 'video/mp4,video/webm'}
                multiple
                disabled={Boolean(working)}
                onChange={(event) => void upload(event)}
                className="sr-only"
                aria-label={`Upload ${noun}s`}
              />
            </label>
            <span role="status" className="text-xs text-slate-500">
              {working}
            </span>
          </div>
        </>
      )}
      <p className="text-xs text-ink-500 dark:text-ink-400">
        {image
          ? 'Square pictures look best. A linked picture disappears from your shop if it is removed from the other site.'
          : `Uploaded videos: MP4 or WebM, up to ${MAX_VIDEO_MB} MB each.`}
      </p>
    </fieldset>
  );
}
