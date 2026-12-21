/** Website enquiries: the popup and contact form land here for staff to call, message and track. */
import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Mail, MessageCircle, Phone, Search, Trash2 } from 'lucide-react';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FormField, Input, Select, Textarea } from '@/components/ui/FormField';
import { PageHeader } from '@/components/ui/Misc';
import { Modal } from '@/components/ui/Modal';
import { Pagination } from '@/components/ui/Pagination';
import { ErrorState } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { errorMessage } from '@/services/errors';
import { leadService } from '@/services/leadService';
import type { Lead, LeadStatus } from '@/types';
import { formatDate } from '@/utils/format';
import { notify } from '@/utils/toast';

const PAGE_SIZE = 20;

const STATUS: Record<LeadStatus, { label: string; variant: BadgeVariant }> = {
  new: { label: 'New', variant: 'warning' },
  contacted: { label: 'Contacted', variant: 'info' },
  interested: { label: 'Interested', variant: 'brand' },
  enrolled: { label: 'Enrolled', variant: 'success' },
  not_interested: { label: 'Not interested', variant: 'neutral' },
};

function whatsappUrl(lead: Lead): string {
  const digits = lead.whatsapp.replace(/\D/g, '');
  // Local numbers are written 03…; WhatsApp needs the country code.
  const number = digits.startsWith('0') ? `92${digits.slice(1)}` : digits;
  const text = `Hello ${lead.name}, this is SkillsTree. Thank you for your interest, how can we help you?`;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

export default function AdminLeadsPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<'all' | LeadStatus>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Lead | null>(null);
  const [note, setNote] = useState('');
  const [next, setNext] = useState<LeadStatus>('new');
  const [deleting, setDeleting] = useState<Lead | null>(null);

  const query = useQuery({
    queryKey: ['admin', 'leads', status, search, page],
    queryFn: () => leadService.list({ status, search, page, pageSize: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['admin', 'leads'] });

  const save = useMutation({
    mutationFn: (lead: Lead) => leadService.update(lead.id, { status: next, staffNote: note }),
    onSuccess: () => {
      notify.success('Lead updated.');
      setOpen(null);
      refresh();
    },
    onError: (failure) => notify.error(errorMessage(failure)),
  });
  const remove = useMutation({
    mutationFn: (lead: Lead) => leadService.remove(lead.id),
    onSuccess: () => {
      notify.success('Lead deleted.');
      setDeleting(null);
      refresh();
    },
    onError: (failure) => notify.error(errorMessage(failure)),
  });

  const show = (lead: Lead) => {
    setOpen(lead);
    setNote(lead.staffNote);
    setNext(lead.status);
  };

  const data = query.data;
  const counts = data?.counts;
  const everything = counts ? Object.values(counts).reduce((sum, value) => sum + value, 0) : undefined;

  const columns: Column<Lead>[] = [
    {
      key: 'name',
      header: 'Lead',
      cell: (lead) => (
        <span>
          <span className="block font-medium text-slate-900 dark:text-white">{lead.name}</span>
          <span className="block text-xs text-slate-500">
            {[lead.profession, lead.age && `${lead.age} years`].filter(Boolean).join(', ') || (lead.source === 'popup' ? 'Website popup' : 'Contact form')}
          </span>
        </span>
      ),
    },
    {
      key: 'contact',
      header: 'Contact',
      cell: (lead) => (
        <span className="block text-sm">
          {lead.whatsapp && <span className="block">{lead.whatsapp}</span>}
          {lead.email && <span className="block text-xs text-slate-500">{lead.email}</span>}
        </span>
      ),
    },
    {
      key: 'message',
      header: 'Message',
      hiddenOnMobile: true,
      cell: (lead) => <span className="line-clamp-2 block max-w-xs text-sm">{lead.subject || lead.message || '—'}</span>,
    },
    { key: 'date', header: 'Received', hiddenOnMobile: true, cell: (lead) => formatDate(lead.createdAt) },
    {
      key: 'status',
      header: 'Status',
      cell: (lead) => <Badge variant={STATUS[lead.status].variant}>{STATUS[lead.status].label}</Badge>,
    },
    {
      key: 'actions',
      header: 'Actions',
      cell: (lead) => (
        <div className="flex items-center gap-1">
          <Button variant="outline" size="sm" onClick={() => show(lead)}>
            Follow up
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Delete ${lead.name}`}
            className="text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
            onClick={() => setDeleting(lead)}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Leads"
        description="People who left their details on the website popup or contact form. Contact them, then record what happened."
      />
      <Tabs
        value={status}
        onChange={(value) => {
          setStatus(value);
          setPage(1);
        }}
        tabs={[
          { id: 'all', label: 'All', count: everything },
          ...(Object.keys(STATUS) as LeadStatus[]).map((key) => ({ id: key, label: STATUS[key].label, count: counts?.[key] })),
        ]}
      />
      <Card>
        <CardBody className="space-y-4">
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <Input
              aria-label="Search leads"
              placeholder="Search name, phone or email"
              className="pl-9"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </div>
          {query.isError ? (
            <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
          ) : (
            <DataTable
              columns={columns}
              data={data?.items ?? []}
              rowKey={(lead) => lead.id}
              isLoading={query.isLoading}
              caption="Leads"
              emptyTitle="No leads yet"
              emptyDescription="Visitors who fill in the website popup or contact form will appear here."
            />
          )}
          <Pagination page={page} pageSize={PAGE_SIZE} total={data?.total ?? 0} onPageChange={setPage} />
        </CardBody>
      </Card>

      <Modal open={Boolean(open)} onClose={() => setOpen(null)} title={open?.name ?? ''} description={open ? `Received ${formatDate(open.createdAt)}` : ''}>
        {open && (
          <div className="space-y-4">
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              {open.whatsapp && <Detail label="WhatsApp" value={open.whatsapp} />}
              {open.email && <Detail label="Email" value={open.email} />}
              {open.age && <Detail label="Age" value={open.age} />}
              {open.profession && <Detail label="Profession" value={open.profession} />}
              {open.subject && <Detail label="Subject" value={open.subject} />}
              <Detail label="From" value={open.source === 'popup' ? 'Website popup' : 'Contact form'} />
            </dl>
            {open.message && (
              <p className="whitespace-pre-line rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800/60">{open.message}</p>
            )}
            <div className="flex flex-wrap gap-2">
              {open.whatsapp && (
                <>
                  <a className={buttonClasses('outline', 'sm')} href={whatsappUrl(open)} target="_blank" rel="noreferrer">
                    <MessageCircle className="h-4 w-4" /> WhatsApp
                  </a>
                  <a className={buttonClasses('outline', 'sm')} href={`tel:${open.whatsapp.replace(/[^\d+]/g, '')}`}>
                    <Phone className="h-4 w-4" /> Call
                  </a>
                </>
              )}
              {open.email && (
                <a className={buttonClasses('outline', 'sm')} href={`mailto:${open.email}`}>
                  <Mail className="h-4 w-4" /> Email
                </a>
              )}
            </div>
            <FormField label="Status" htmlFor="lead-status">
              <Select id="lead-status" value={next} onChange={(event) => setNext(event.target.value as LeadStatus)}>
                {(Object.keys(STATUS) as LeadStatus[]).map((key) => (
                  <option key={key} value={key}>
                    {STATUS[key].label}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Staff notes" htmlFor="lead-note" hint="What was discussed, and what to do next.">
              <Textarea id="lead-note" rows={4} value={note} onChange={(event) => setNote(event.target.value)} />
            </FormField>
            <div className="flex justify-end gap-3">
              <Button type="button" variant="outline" size="sm" onClick={() => setOpen(null)}>
                Close
              </Button>
              <Button type="button" variant="primary" size="sm" loading={save.isPending} onClick={() => save.mutate(open)}>
                Save
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete this lead?"
        tone="danger"
        message={deleting ? `${deleting.name} and the notes on this lead will be removed.` : ''}
        confirmLabel="Delete"
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="font-medium text-slate-900 dark:text-white">{value}</dd>
    </div>
  );
}
