/** Turn a stored video URL into something a browser can play. */
export function getEmbedUrl(url: string): string | null {
  if (!url) return null;
  const clean = url.trim();
  const youtube = clean.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]{11})/);
  if (youtube) return `https://www.youtube-nocookie.com/embed/${youtube[1]}`;
  const vimeo = clean.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}`;
  return null;
}

export function isPlayableVideo(url: string): boolean {
  return /^(https?:\/\/|\/|blob:|data:video\/)/i.test(url.trim()) && !getEmbedUrl(url);
}
