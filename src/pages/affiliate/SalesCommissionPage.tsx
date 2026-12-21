import { CommissionPanel } from '@/components/affiliate/CommissionPanel';
import { PageHeader } from '@/components/ui/Misc';

/** Commission earned on shop products, open to every affiliate. */
export default function SalesCommissionPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales commission"
        description="What you earned selling products from the shop: by day, by status and sale by sale."
      />
      <CommissionPanel kind="product" />
    </div>
  );
}
