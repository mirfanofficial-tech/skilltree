import { useEffect, useState } from 'react';
import { initials } from '@/utils/format';

/** A member's picture, falling back to initials when there is none or it fails to load. */
export function Avatar({ name, url }: { name: string; url?: string | null }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [url]);

  return url && !broken ? (
    <img
      src={url}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      className="h-10 w-10 shrink-0 rounded-full object-cover"
    />
  ) : (
    <span
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white"
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}
