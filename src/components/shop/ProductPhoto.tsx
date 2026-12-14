import { useState } from 'react';
import clsx from 'clsx';
import { Package } from 'lucide-react';

/** A product photo, or a plain placeholder when none has been added. */
export function ProductPhoto({ url, alt, className }: { url?: string; alt: string; className?: string }) {
  // A linked picture can vanish from the site that holds it.
  const [broken, setBroken] = useState('');
  if (url && broken !== url) {
    return (
      <img
        src={url}
        alt={alt}
        loading="lazy"
        // Some sites refuse to show their pictures when told which page is asking.
        referrerPolicy="no-referrer"
        onError={() => setBroken(url)}
        className={clsx('object-cover', className)}
      />
    );
  }
  return (
    <span
      role="img"
      aria-label={alt}
      className={clsx('flex items-center justify-center bg-ink-100 text-ink-400 dark:bg-ink-800', className)}
    >
      <Package className="h-1/3 w-1/3 max-h-12 max-w-12" aria-hidden="true" />
    </span>
  );
}
