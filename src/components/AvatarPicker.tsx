/** A person's picture with a button to change it. */
import { useRef, useState, type ChangeEvent } from 'react';
import { Camera } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { errorMessage } from '@/services/errors';
import { userService } from '@/services/userService';
import { initials } from '@/utils/format';
import { resizePhoto } from '@/utils/image';
import { notify } from '@/utils/toast';

export function AvatarPicker({ size = 'lg' }: { size?: 'md' | 'lg' }) {
  const { user, setUser } = useAuth();
  const input = useRef<HTMLInputElement>(null);
  const [working, setWorking] = useState(false);
  if (!user) return null;
  const box = size === 'lg' ? 'h-20 w-20 text-2xl sm:h-24 sm:w-24' : 'h-14 w-14 text-lg';

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setWorking(true);
    try {
      setUser(await userService.uploadAvatar(await resizePhoto(file, 480, 0.85)));
      notify.success('Your picture is updated.');
    } catch (error) {
      notify.error(errorMessage(error));
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="relative w-fit shrink-0">
      {user.avatarUrl ? (
        <img
          src={user.avatarUrl}
          alt={`${user.name}'s picture`}
          referrerPolicy="no-referrer"
          className={`${box} rounded-full object-cover ring-4 ring-brand-100 dark:ring-brand-900`}
        />
      ) : (
        <span className={`${box} flex items-center justify-center rounded-full bg-brand-600 font-bold text-white ring-4 ring-brand-100 dark:ring-brand-900`}>
          {initials(user.name)}
        </span>
      )}
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={working}
        aria-label="Change your picture"
        title="Change your picture"
        className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-slate-900 text-white shadow transition hover:bg-brand-600 disabled:opacity-60 dark:border-slate-900"
      >
        <Camera className="h-4 w-4" aria-hidden="true" />
      </button>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => void choose(event)} />
    </div>
  );
}
