/** Reviews on products: written by hand or by buyers. */
import { ProductReviewsDesk } from '@/components/shop/ProductReviewsDesk';
import { PageHeader } from '@/components/ui/Misc';

export default function AdminProductReviewsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Product reviews"
        description="Add reviews to products, or hide and delete the ones buyers have written."
      />
      <ProductReviewsDesk />
    </div>
  );
}
