import clsx from 'clsx';
import { safeHtml } from '@/utils/richText';

/** A description written in the admin editor, shown with simple, consistent formatting. */
export function RichText({ html, className }: { html: string; className?: string }) {
  return (
    <div
      className={clsx(
        'leading-relaxed [&_a]:font-medium [&_a]:text-brand-700 [&_a]:underline dark:[&_a]:text-brand-300',
        '[&_blockquote]:border-l-4 [&_blockquote]:border-slate-300 [&_blockquote]:pl-4 [&_blockquote]:italic dark:[&_blockquote]:border-slate-600',
        '[&_h2]:mt-5 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:mt-4 [&_h3]:text-lg [&_h3]:font-semibold',
        '[&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6 [&_li]:mt-1',
        '[&_p]:mt-3 [&>*:first-child]:mt-0',
        className,
      )}
      dangerouslySetInnerHTML={{ __html: safeHtml(html) }}
    />
  );
}
