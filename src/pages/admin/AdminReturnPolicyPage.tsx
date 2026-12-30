/** The shop-wide return policy page, written in the rich text editor. */
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { RichTextEditor } from '@/components/admin/RichTextEditor';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/Misc';
import { ErrorState, PageLoading } from '@/components/ui/States';
import { errorMessage } from '@/services/errors';
import { productService } from '@/services/productService';
import { formatDate } from '@/utils/format';
import { notify } from '@/utils/toast';

export default function AdminReturnPolicyPage() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['admin', 'shop-return-policy'], queryFn: productService.adminShopReturnPolicy });
  const [html, setHtml] = useState<string | null>(null);

  useEffect(() => {
    if (query.data && html === null) setHtml(query.data.html);
  }, [query.data, html]);

  const save = useMutation({
    mutationFn: (value: string) => productService.saveShopReturnPolicy(value),
    onSuccess: (saved) => {
      notify.success('Return policy saved.');
      setHtml(saved.html);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'shop-return-policy'] });
      void queryClient.invalidateQueries({ queryKey: ['shop-return-policy'] });
    },
    onError: (failure) => notify.error(errorMessage(failure)),
  });

  if (query.isLoading || html === null) {
    return query.isError ? (
      <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
    ) : (
      <PageLoading label="Loading the return policy…" />
    );
  }

  const dirty = html !== query.data?.html;
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Return policy"
        description="The page customers read about returns and exchanges for shop products. Each product can also have its own short return policy."
        actions={
          <Link to="/return-policy" target="_blank" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:underline dark:text-brand-300">
            View the page <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </Link>
        }
      />
      <Card>
        <CardHeader
          title="Shop return policy"
          description={query.data?.updatedAt ? `Last saved ${formatDate(query.data.updatedAt)}` : 'Not published yet. Until you save, visitors see a "coming soon" message.'}
        />
        <CardBody className="space-y-4">
          <RichTextEditor id="shop-return-policy" value={html} onChange={setHtml} placeholder="Write your return policy" />
          <div className="flex justify-end">
            <Button onClick={() => save.mutate(html)} loading={save.isPending} disabled={!dirty}>
              Save policy
            </Button>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
