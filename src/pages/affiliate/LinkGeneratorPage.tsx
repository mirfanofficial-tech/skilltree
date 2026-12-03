import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { affiliateService } from '@/services/affiliateService';
import { catalogService } from '@/services/catalogService';
import { errorMessage } from '@/services/errors';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { FormField, Input, Select } from '@/components/ui/FormField';
import { CopyButton, InfoNote, PageHeader } from '@/components/ui/Misc';
import { EmptyState, ErrorState, PageLoading } from '@/components/ui/States';

const PAGES = [
  { path: '/', label: 'Home page' },
  { path: '/packages', label: 'All packages' },
  { path: '/courses', label: 'All courses' },
  { path: '/register', label: 'Sign-up page' },
];

/** Builds a referral link that lands on any public page or package. */
export default function LinkGeneratorPage() {
  const [path, setPath] = useState('/');
  const me = useQuery({ queryKey: ['affiliate', 'me'], queryFn: affiliateService.me });
  const packages = useQuery({
    queryKey: ['packages', 'link-generator'],
    queryFn: () => catalogService.packages({ pageSize: 100 }),
  });

  const profile = me.data;
  const link = profile ? `${window.location.origin}${path}?ref=${encodeURIComponent(profile.code)}` : '';

  return (
    <div className="space-y-6">
      <PageHeader title="Link Generator" description="Choose where visitors should land, then copy your referral link." />
      {me.isLoading ? (
        <PageLoading />
      ) : me.isError ? (
        <ErrorState message={errorMessage(me.error)} onRetry={() => void me.refetch()} />
      ) : !profile ? (
        <EmptyState title="No affiliate profile found" description="Join the affiliate programme from your profile page." />
      ) : (
        <>
          {profile.status !== 'approved' && (
            <InfoNote tone="warning">
              Your affiliate account is not approved, so sales through this link do not earn commission yet.
            </InfoNote>
          )}
          <Card>
            <CardHeader title="Your link" description="The referral cookie stays active for 30 days after a click." />
            <CardBody className="space-y-4">
              <FormField label="Landing page" htmlFor="link-target">
                <Select id="link-target" value={path} onChange={(event) => setPath(event.target.value)}>
                  <optgroup label="Pages">
                    {PAGES.map((page) => (
                      <option key={page.path} value={page.path}>
                        {page.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Packages">
                    {packages.data?.items.map((pkg) => (
                      <option key={pkg.id} value={`/packages/${pkg.slug}`}>
                        {pkg.name}
                      </option>
                    ))}
                  </optgroup>
                </Select>
              </FormField>
              <FormField label="Referral link" htmlFor="link-output">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    id="link-output"
                    value={link}
                    readOnly
                    onFocus={(event) => event.target.select()}
                    className="min-w-0 flex-1 font-mono text-xs"
                  />
                  <CopyButton value={link} label="Copy link" />
                </div>
              </FormField>
            </CardBody>
          </Card>
        </>
      )}
    </div>
  );
}
