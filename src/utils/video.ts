/** Turn a stored video URL into something a browser can play. */
export function getEmbedUrl(url: string): string | null {
  if (!url) return null;
  const clean = url.trim();
  const youtube = clean.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([\w-]{11})/);
  if (youtube) return `https://www.youtube-nocookie.com/embed/${youtube[1]}`;
  const vimeo = clean.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}`;
  return null;
}

/** A link that points straight at a video file. */
export function isVideoFile(url: string): boolean {
  return /^https?:\/\/\S+\.(mp4|webm|ogg)(\?\S*)?$/i.test(url.trim());
}

export function getVideoThumbnail(url: string): string | null {
  const embed = getEmbedUrl(url);
  const id = embed?.match(/youtube-nocookie\.com\/embed\/([\w-]{11})/)?.[1];
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
}

export function isPlayableVideo(url: string): boolean {
  return /^(https?:\/\/|\/|blob:|data:video\/)/i.test(url.trim()) && !getEmbedUrl(url);
}

/** Seconds as m:ss, or h:mm:ss for long videos. */
export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}
