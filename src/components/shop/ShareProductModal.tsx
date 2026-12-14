/** Everything an affiliate needs to share one product: link, caption, QR code and photos. */
import { useEffect, useState } from 'react';
import { Copy, Download, Facebook, MessageCircle } from 'lucide-react';
import QRCode from 'qrcode';
import { Button, buttonClasses } from '@/components/ui/Button';
import { FormField, Input, Textarea } from '@/components/ui/FormField';
import { Modal } from '@/components/ui/Modal';
import type { AffiliateProduct } from '@/types';
import { formatCurrency } from '@/utils/format';
import { notify } from '@/utils/toast';

const copy = (text: string, what: string) =>
  navigator.clipboard
    .writeText(text)
    .then(() => notify.success(`${what} copied.`))
    .catch(() => notify.error('Copy did not work. Select the text and copy it yourself.'));

async function downloadPhoto(url: string, filename: string) {
  try {
    // A fresh request: the cached copy used by the page cannot be read by scripts.
    const blob = await (await fetch(url, { cache: 'reload' })).blob();
    const address = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = address;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(address);
  } catch {
    notify.error('The photo could not be downloaded.');
  }
}

export function ShareProductModal({
  product,
  code,
  currency,
  onClose,
}: {
  product: AffiliateProduct | null;
  code: string;
  currency: string;
  onClose: () => void;
}) {
  const link = product ? `${window.location.origin}/shop/${product.slug}?ref=${code}` : '';
  const [qr, setQr] = useState('');

  useEffect(() => {
    setQr('');
    if (link) void QRCode.toDataURL(link, { width: 512, margin: 2 }).then(setQr);
  }, [link]);

  if (!product) return <Modal open={false} onClose={onClose} title="" />;

  const caption = [
    product.name,
    `Price: ${formatCurrency(product.price, currency)}`,
    product.deliveryFee > 0 ? `Delivery: ${formatCurrency(product.deliveryFee, currency)}` : 'Free delivery',
    `Order here: ${link}`,
  ].join('\n');

  return (
    <Modal open onClose={onClose} size="lg" title={`Share ${product.name}`}>
      <div className="space-y-5">
        <FormField label="Your link" htmlFor="share-link" hint="Orders placed from this link are credited to you for 30 days.">
          <div className="flex gap-2">
            <Input id="share-link" readOnly value={link} onFocus={(event) => event.target.select()} />
            <Button onClick={() => void copy(link, 'Link')} aria-label="Copy link">
              <Copy className="h-4 w-4" /> Copy
            </Button>
          </div>
        </FormField>

        <div className="flex flex-wrap gap-2">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(caption)}`}
            target="_blank"
            rel="noreferrer"
            className={buttonClasses('outline', 'md')}
          >
            <MessageCircle className="h-4 w-4" /> WhatsApp
          </a>
          <a
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`}
            target="_blank"
            rel="noreferrer"
            className={buttonClasses('outline', 'md')}
          >
            <Facebook className="h-4 w-4" /> Facebook
          </a>
        </div>

        <div className="grid gap-5 sm:grid-cols-[1fr_180px]">
          <FormField label="Ready-made caption" htmlFor="share-caption">
            <Textarea id="share-caption" rows={6} readOnly value={caption} />
            <Button variant="outline" size="sm" onClick={() => void copy(caption, 'Caption')}>
              <Copy className="h-3.5 w-3.5" /> Copy caption
            </Button>
          </FormField>
          <div className="text-center">
            <p className="mb-1.5 text-sm font-medium">QR code</p>
            {qr && (
              <>
                <img src={qr} alt={`QR code for ${product.name}`} className="mx-auto h-40 w-40 rounded-lg bg-white" />
                <a href={qr} download={`${product.slug}-qr.png`} className={buttonClasses('outline', 'sm', 'mt-2')}>
                  <Download className="h-3.5 w-3.5" /> Download
                </a>
              </>
            )}
          </div>
        </div>

        {product.images.length > 0 && (
          <div>
            <p className="mb-2 text-sm font-medium">Photos to post (click to download or open)</p>
            <div className="flex flex-wrap gap-2">
              {product.images.map((image, index) => (
                <button
                  key={image.key}
                  type="button"
                  onClick={() => {
                    // Another site's picture cannot be read by this page, so it opens in a new tab to save.
                    if (image.key === image.url && image.url.startsWith('https://')) window.open(image.url, '_blank', 'noopener,noreferrer');
                    else void downloadPhoto(image.url, `${product.slug}-${index + 1}.${image.key.split('.').pop()}`);
                  }}
                  aria-label={`Download photo ${index + 1}`}
                  className="group relative overflow-hidden rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
                >
                  <img src={image.url} alt="" referrerPolicy="no-referrer" className="h-20 w-20 object-cover" />
                  <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-white opacity-0 transition group-hover:opacity-100">
                    <Download className="h-5 w-5" aria-hidden="true" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
