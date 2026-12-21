import DOMPurify from 'dompurify';

/** Descriptions are saved as simple HTML from the admin editor; older ones are plain text. */
const HAS_TAGS = /<\/?[a-z][\s\S]*>/i;

const ALLOWED_TAGS = ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'ul', 'ol', 'li', 'h2', 'h3', 'blockquote', 'a', 'hr'];

/** Safe HTML for display. Links open in a new tab without handing over the page. */
export function safeHtml(value: string): string {
  const source = HAS_TAGS.test(value) ? value : plainToHtml(value);
  const clean = DOMPurify.sanitize(source, { ALLOWED_TAGS, ALLOWED_ATTR: ['href', 'target', 'rel'] });
  return clean.replace(/<a /g, '<a target="_blank" rel="noopener noreferrer nofollow" ');
}

/** Turns old plain-text descriptions into paragraphs so the editor and page show them the same way. */
export function plainToHtml(value: string): string {
  const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return value
    .trim()
    .split(/\n{2,}/)
    .filter(Boolean)
    .map((block) => `<p>${escape(block).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

/** The words of a description without formatting, for cards, search and link previews. */
export function plainText(value: string | undefined | null): string {
  if (!value) return '';
  if (!HAS_TAGS.test(value)) return value.replace(/\s+/g, ' ').trim();
  const withBreaks = value.replace(/<\/(p|li|h2|h3|blockquote)>|<br\s*\/?>/gi, ' ');
  const doc = new DOMParser().parseFromString(withBreaks, 'text/html');
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();
}
