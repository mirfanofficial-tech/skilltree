import { useRef, useState } from 'react';
import { FileImage, Trash2, UploadCloud } from 'lucide-react';
import clsx from 'clsx';
import { notify } from '@/utils/toast';

/** Demo-friendly upload: reads the image as a data URL and hands it to the form. */
export function FileUpload({
  value,
  onChange,
  error,
  hint = 'PNG or JPG, up to 3 MB',
  label = 'Payment proof',
  maxMegabytes = 3,
}: {
  value?: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  label?: string;
  maxMegabytes?: number;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleFile = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify.error('Please choose an image file.');
      return;
    }
    if (file.size > maxMegabytes * 1024 * 1024) {
      notify.error(`That file is larger than ${maxMegabytes} MB.`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => onChange(String(reader.result || ''));
    reader.onerror = () => notify.error('We could not read that file.');
    reader.readAsDataURL(file);
  };

  return (
    <div>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          handleFile(event.dataTransfer.files[0]);
        }}
        className={clsx(
          'flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition',
          dragging
            ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/40'
            : 'border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-950/40',
          error && 'border-rose-400',
        )}
      >
        {value ? (
          <div className="flex w-full items-center gap-3">
            <img src={value} alt={`${label} preview`} className="h-14 w-14 rounded-lg object-cover" />
            <div className="min-w-0 flex-1 text-left">
              <p className="flex items-center gap-1.5 text-sm font-medium text-slate-800 dark:text-slate-100">
                <FileImage className="h-4 w-4" /> {label} attached
              </p>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">{hint}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                onChange('');
                if (inputRef.current) inputRef.current.value = '';
              }}
              className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950"
              aria-label={`Remove ${label}`}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <>
            <UploadCloud className="h-8 w-8 text-brand-500" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-200">
              Drag and drop the image here
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{hint}</p>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="mt-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            >
              Browse files
            </button>
          </>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          onChange={(event) => handleFile(event.target.files?.[0])}
        />
      </div>
      {error && <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>}
    </div>
  );
}
