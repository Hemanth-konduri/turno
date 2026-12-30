'use client';

import { useMemo, useState, useEffect } from 'react';
import {
  CheckCircle2,
  Copy,
  FileText,
  Mail,
  Search,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { portal } from '@/lib/portal-client';
import {
  type ApplicationRow,
  type DecisionResult,
  type PlanRow,
  formatIst,
  isFreshAuthError,
} from './types';

type ReviewView = 'overview' | 'documents' | 'decision' | 'subscription';

function reviewStatus(row: ApplicationRow) {
  if (row.status === 'draft') return row.detailsRequested ? 'Waiting for documents' : 'New application';
  if (row.status === 'pending_review') return 'Ready for review';
  if (row.status === 'rejected') return 'Corrections requested';
  return row.status === 'approved' ? 'Approved' : 'Suspended';
}

function matchesQueue(row: ApplicationRow, queue: string) {
  if (queue === 'all') return true;
  if (queue === 'incoming') return row.status === 'pending_review' || (row.status === 'draft' && !row.detailsRequested);
  if (queue === 'waiting') return row.status === 'rejected' || (row.status === 'draft' && !!row.detailsRequested);
  return row.status === queue;
}

const STATUS_BADGE: Record<ApplicationRow['status'], string> = {
  pending_review: 'bg-amber-100 text-amber-950 border-amber-300',
  approved: 'bg-emerald-100 text-emerald-950 border-emerald-300',
  rejected: 'bg-rose-100 text-rose-950 border-rose-300',
  suspended: 'bg-slate-200 text-slate-900 border-slate-300',
  draft: 'bg-stone-100 text-stone-800 border-stone-300',
};

export function ApplicationsPanel({
  rows,
  focus,
  plans,
  onReload,
  onRequireReauth,
}: {
  rows: ApplicationRow[];
  focus: string;
  plans: PlanRow[];
  onReload: () => Promise<void>;
  onRequireReauth: (message: string) => void;
}) {
  const [filterStatus, setFilterStatus] = useState<string>(
    focus === 'pending_review' ? 'pending_review' : focus ? 'all' : 'incoming',
  );
  const [category, setCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(
    focus || rows[0]?.id || '',
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [decisionResult, setDecisionResult] = useState<DecisionResult | null>(
    null,
  );
  const [requestResult, setRequestResult] = useState<{ id: string; delivery: string; email: string; link?: string } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const [subPlanCode, setSubPlanCode] = useState<string>(
    plans[0]?.code ?? 'starter',
  );
  const [subStatus, setSubStatus] = useState<
    'active' | 'trialing' | 'past_due' | 'cancelled'
  >('active');
  const [subDays, setSubDays] = useState(30);
  const [subNotice, setSubNotice] = useState('');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      if (!matchesQueue(r, filterStatus)) return false;
      if (category !== 'all' && r.categoryCode !== category) return false;
      if (!q) return true;
      return (
        (r.branch?.city ?? '').toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.slug.toLowerCase().includes(q) ||
        r.ownerName.toLowerCase().includes(q) ||
        (r.ownerEmail ?? '').toLowerCase().includes(q) ||
        (r.contactEmail ?? '').toLowerCase().includes(q)
      );
    });
  }, [rows, filterStatus, searchQuery, category]);

  const active =
    filtered.find((r) => r.id === selectedId) ?? filtered[0] ?? null;

  useEffect(() => {
    const current = active?.subscription;
    setSubPlanCode(
      plans.find((p) => p.code === current?.plan)?.code ?? plans[0]?.code ?? '',
    );
    const status = current?.status;
    setSubStatus(
      status === 'trialing' || status === 'past_due' || status === 'cancelled'
        ? status
        : 'active',
    );
    setSubDays(30);
    setSubNotice('');
  }, [
    active?.id,
    active?.subscription?.plan,
    active?.subscription?.status,
    plans[0]?.code,
  ]);
  async function downloadDocument(docId: string) {
    setError('');
    try {
      const res = await fetch('/api/portal/admin/admin/documents/' + docId, {
        cache: 'no-store',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message || 'Document download failed.');
      }
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const body = await res.json();
        if (body.url) {
          window.open(body.url, '_blank', 'noopener,noreferrer');
          return;
        }
        throw new Error(body.message || 'Document preview unavailable.');
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function reviewDocument(businessId: string, documentId: string, status: string, reason?: string, expiresOn?: string) {
    setBusyId(businessId);
    setError('');
    try {
      await portal('admin', `admin/applications/${businessId}/documents/${documentId}/review`, { status, reason, expiresOn });
      await onReload();
    } catch (err) {
      if (isFreshAuthError(err)) onRequireReauth((err as Error).message);
      else setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  async function requestDetails(id: string, instructions: string) {
    setError('');
    setRequestResult(null);
    setBusyId(id);
    try {
      const result = await portal<{delivery:string;email:string;link?:string}>('admin','admin/applications/' + id + '/request-details',{ instructions });
      setRequestResult({ id, ...result });
      await onReload();
      if (filterStatus === 'incoming') setFilterStatus('waiting');
      setSelectedId(id);
    } catch (err) {
      if (isFreshAuthError(err)) onRequireReauth((err as Error).message);
      else setError((err as Error).message);
    } finally { setBusyId(null); }
  }

  async function submitDecision(
    business: ApplicationRow,
    decision: 'approved' | 'rejected' | 'suspended',
    subdomain: string,
    reason: string,
  ) {
    if (decision !== 'approved' && !reason.trim()) {
      setError(
        'Enter a reason before requesting corrections or suspending access.',
      );
      return;
    }
    if (
      decision === 'suspended' &&
      !confirm('Suspend access for ' + business.name + '?')
    )
      return;
    setBusyId(business.id);
    setError('');
    setSubNotice('');
    try {
      const res = await portal<DecisionResult>(
        'admin',
        `admin/applications/${business.id}/decision`,
        {
          decision,
          subdomain: subdomain.trim(),
          reason: reason.trim() || undefined,
        },
        'POST',
      );
      setDecisionResult({
        ...res,
        email: res.email || business.ownerEmail || business.contactEmail || '',
      });
      await onReload();
    } catch (err) {
      if (isFreshAuthError(err)) {
        onRequireReauth((err as Error).message);
      } else {
        setError((err as Error).message);
      }
    } finally {
      setBusyId(null);
    }
  }

  async function assignPlan(businessId: string) {
    if (
      !active ||
      !subPlanCode ||
      !confirm(
        'Apply ' +
          subPlanCode +
          ' (' +
          subStatus +
          ') to ' +
          active.name +
          ' for ' +
          subDays +
          ' days?',
      )
    )
      return;
    setBusyId(businessId);
    setError('');
    setSubNotice('');
    try {
      await portal(
        'admin',
        `admin/businesses/${businessId}/subscription`,
        {
          planCode: subPlanCode,
          status: subStatus,
          periodDays: Number(subDays) || 30,
        },
        'PUT',
      );
      await onReload();
      setSubNotice(
        `Assigned plan "${subPlanCode}" (${subStatus}, ${subDays} days).`,
      );
    } catch (err) {
      if (isFreshAuthError(err)) {
        onRequireReauth((err as Error).message);
      } else {
        setError((err as Error).message);
      }
    } finally {
      setBusyId(null);
    }
  }

  async function copyText(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      /* Clipboard can be restricted in some browsers. */
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-950"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      )}

      {decisionResult && (
        <section
          role="status"
          className="rounded-2xl border border-emerald-300 bg-emerald-50/90 p-5 text-sm text-emerald-950"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>Decision saved — {decisionResult.status}</span>
            </div>
            <button
              type="button"
              onClick={() => setDecisionResult(null)}
              className="min-h-11 px-3 text-xs font-medium underline"
            >
              Dismiss
            </button>
          </div>
          {decisionResult.delivery === 'sent' && (
            <p className="mt-2">
              Owner activation invitation was emailed to {decisionResult.email}.
            </p>
          )}
          {decisionResult.activationUrl && (
            <div className="mt-3 space-y-2">
              <p className="font-medium">
                Email was unavailable. Share this single-use activation link with {decisionResult.email}. It expires in 24 hours.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  readOnly
                  aria-label="Owner activation link"
                  value={decisionResult.activationUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="min-h-11 flex-1 rounded-xl border border-emerald-300 bg-white px-3 font-mono text-xs text-[#141613]"
                />
                <button
                  type="button"
                  onClick={() => copyText(decisionResult.activationUrl!)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#10120f] px-4 text-xs font-semibold text-white hover:bg-[#252823]"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  {copiedUrl ? 'Copied' : 'Copy link'}
                </button>
              </div>
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs">
            <span>Customer site: {decisionResult.website}</span>
            <span>Staff login: {decisionResult.staffUrl}</span>
          </div>
        </section>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#141613]/10 bg-white p-4">
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Status filter"
        >
          {[
            ['incoming', 'Needs action'],
            ['waiting', 'Waiting for owner'],
            ['pending_review', 'Ready for review'],
            ['approved', 'Approved'],
            ['all', 'All applications'],
          ].map(([code, label]) => {
            const count = rows.filter((row) => matchesQueue(row, code)).length;
            const selected = filterStatus === code;
            return (
              <button
                key={code}
                type="button"
                aria-pressed={selected}
                onClick={() => setFilterStatus(code)}
                className={`min-h-11 rounded-xl px-3.5 text-sm font-medium transition ${
                  selected
                    ? 'bg-[#10120f] text-white'
                    : 'bg-[#f5f6f3] text-[#141613] hover:bg-[#edf0ea]'
                }`}
              >
                {label}{' '}
                <span className="ml-1 tabular-nums opacity-80">({count})</span>
              </button>
            );
          })}
        </div>

        <select aria-label="Business category" value={category} onChange={(event) => setCategory(event.target.value)}
          className="min-h-11 rounded-xl border border-neutral-300 bg-white px-3 text-sm">
          <option value="all">All categories</option>
          <option value="hospital">Clinic or hospital</option>
          <option value="salon">Salon</option>
          <option value="gym">Gym</option>
        </select>
        <label className="relative flex min-w-[min(100%,240px)] flex-1 max-w-sm items-center">
          <Search
            className="pointer-events-none absolute left-3 h-4 w-4 text-[#141613]/50"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search business, owner, or city…"
            aria-label="Search business applications"
            className="min-h-11 w-full rounded-xl border border-[#141613]/15 bg-[#f5f6f3]/60 pl-9 pr-3 text-sm text-[#141613] placeholder:text-[#141613]/50 focus:outline-2 focus:outline-offset-2 focus:outline-[#272b22]"
          />
        </label>
      </div>

      {/* Master-Detail Workspace */}
      <div className="ad-appgrid grid gap-5 lg:grid-cols-[minmax(300px,0.95fr)_minmax(0,1.35fr)]">
        <div className="ad-review-queue space-y-2.5">
          <h2>Application queue <span>{filtered.length}</span></h2>
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#141613]/20 bg-white p-8 text-center text-sm text-[#141613]/70">
              No businesses match this filter.
            </div>
          ) : (
            filtered.map((item) => {
              const isSelected = active?.id === item.id;
              return (
                <button
                  key={item.id}
                  aria-pressed={isSelected}
                  type="button"
                  onClick={() => {
                    setSelectedId(item.id);
                    setSubNotice('');
                  }}
                  className={`w-full rounded-2xl border p-4 text-left transition ${
                    isSelected
                      ? 'border-[#272b22] bg-white shadow-sm ring-1 ring-[#272b22]'
                      : 'border-[#141613]/10 bg-white/80 hover:bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#141613]">
                        {item.name}
                      </p>
                      <p className="mt-0.5 text-xs text-[#141613]/65">
                        /{item.slug} · {item.categoryCode}
                      </p>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE[item.status]}`}
                    >
                      {reviewStatus(item)}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-[#141613]/75">
                    Owner · {item.ownerName}{' '}
                    {item.ownerEmail && '(' + item.ownerEmail + ')'}
                  </p>
                </button>
              );
            })
          )}
        </div>

        {/* Selected Application Detail */}
        {active && (
          <BusinessDetailCard
            key={active.id}
            business={active}
            plans={plans}
            busy={busyId === active.id}
            subPlanCode={subPlanCode}
            setSubPlanCode={setSubPlanCode}
            subStatus={subStatus}
            setSubStatus={setSubStatus}
            subDays={subDays}
            setSubDays={setSubDays}
            subNotice={subNotice}
            onDownloadDoc={downloadDocument}
            onReviewDocument={reviewDocument}
            onDecision={submitDecision}
            onRequestDetails={requestDetails}
            requestResult={requestResult?.id === active.id ? requestResult : null}
            onCopyLink={copyText}
            copiedUrl={copiedUrl}
            onAssignPlan={assignPlan}
          />
        )}
      </div>
    </div>
  );
}

function BusinessDetailCard({
  business,
  plans,
  busy,
  subPlanCode,
  setSubPlanCode,
  subStatus,
  setSubStatus,
  subDays,
  setSubDays,
  subNotice,
  onDownloadDoc,
  onReviewDocument,
  onDecision,
  onRequestDetails,
  requestResult,
  onCopyLink,
  copiedUrl,
  onAssignPlan,
}: {
  business: ApplicationRow;
  plans: PlanRow[];
  busy: boolean;
  subPlanCode: string;
  setSubPlanCode: (v: string) => void;
  subStatus: 'active' | 'trialing' | 'past_due' | 'cancelled';
  setSubStatus: (v: 'active' | 'trialing' | 'past_due' | 'cancelled') => void;
  subDays: number;
  setSubDays: (v: number) => void;
  subNotice: string;
  onDownloadDoc: (docId: string) => Promise<void>;
  onReviewDocument: (businessId: string, documentId: string, status: string, reason?: string, expiresOn?: string) => Promise<void>;
  onRequestDetails: (id: string, instructions: string) => Promise<void>;
  onDecision: (
    business: ApplicationRow,
    decision: 'approved' | 'rejected' | 'suspended',
    subdomain: string,
    reason: string,
  ) => Promise<void>;
  onAssignPlan: (businessId: string) => Promise<void>;
  requestResult: { delivery: string; email: string; link?: string } | null;
  onCopyLink: (value: string) => Promise<void>;
  copiedUrl: boolean;
}) {
  const [subdomain, setSubdomain] = useState(business.slug);
  const [reason, setReason] = useState('');
  const [instructions, setInstructions] = useState('');
  const [view, setView] = useState<ReviewView>(
    business.status === 'pending_review' || (business.status === 'draft' && business.assistedOnboarding) ? 'documents' : 'overview',
  );
  const views: [ReviewView, string][] = [['overview', 'Business details'], ['documents', 'Documents'], ['decision', 'Decision']];
  if (business.status === 'approved' || business.subscription) views.push(['subscription', 'Subscription']);
  const lat = business.branch?.latitude;
  const lon = business.branch?.longitude;
  const map = lat != null && lon != null && Number.isFinite(Number(lat)) && Number.isFinite(Number(lon))
    ? 'https://www.openstreetmap.org/?mlat=' + Number(lat) + '&mlon=' + Number(lon) + '#map=17/' + Number(lat) + '/' + Number(lon)
    : null;
  const typeLabel = { hospital: 'Clinic or hospital', salon: 'Salon', gym: 'Gym' }[business.categoryCode];

  return (
    <div className="ad-review-detail space-y-5 rounded-2xl border border-[#141613]/10 bg-white p-6">
      <div className="ad-review-heading flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#272b22]">
            {typeLabel}
          </p>
          <h3 className="mt-1 text-xl font-semibold text-[#141613]">
            {business.name}
          </h3>
          <p className="text-sm text-[#141613]/70">
            {business.legalName || 'Legal name pending'} · Created{' '}
            {formatIst(business.createdAt)}
          </p>
        </div>
        <span
          className={`rounded-full border px-3 py-1 text-xs font-semibold ${STATUS_BADGE[business.status]}`}
        >
          {reviewStatus(business)}
        </span>
      </div>

      <div className="ad-review-tabs" role="group" aria-label="Application views">
        {views.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>
        ))}
      </div>
      {view === 'overview' && <>
      {business.status === 'approved' && <p className="text-sm text-neutral-700">{business.published ? 'Published in the marketplace' : 'Awaiting publication by owner'}</p>}
      {business.description && <p className="text-sm text-neutral-700">{business.description}</p>}

      <dl className="grid gap-4 rounded-xl bg-[#f5f6f3]/70 p-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs font-medium text-[#141613]/60">Owner</dt>
          <dd className="mt-0.5 font-medium">{business.ownerName}</dd>
          <dd className="text-xs text-[#141613]/75">{business.ownerEmail}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-[#141613]/60">
            Public support contact
          </dt>
          <dd className="mt-0.5">{business.contactEmail || '—'}</dd>
          <dd className="text-xs text-[#141613]/75">
            {business.contactPhone || '—'}{business.mobileVerified ? ' · SMS verified' : ''}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-neutral-600">Reported team size</dt>
          <dd className="mt-0.5">{business.teamSize === '1' ? 'Just the owner' : business.teamSize ? business.teamSize + ' people' : 'Not provided'}</dd>
        </div>
        {business.branch && (
          <div className="sm:col-span-2">
            <dt className="text-xs font-medium text-[#141613]/60">
              Primary branch address
            </dt>
            <dd className="mt-0.5">
              {[
                business.branch.address_line1,
                business.branch.city,
                business.branch.state,
                business.branch.postal_code,
              ]
                .filter(Boolean)
                .join(', ') || '—'}
              {map && <a className="mt-2 block w-fit font-semibold text-blue-700 underline" href={map} target="_blank" rel="noreferrer">View map pin</a>}
            </dd>
          </div>
        )}
      </dl>
      </>}

      {view === 'documents' && business.status === 'draft' && business.assistedOnboarding && (
        <section className="ad-review-action space-y-3">
          <h4><Mail size={17} aria-hidden="true" /> Request verification documents</h4>
          <p className="text-sm">Send a secure upload link to <strong>{business.ownerEmail || business.contactEmail || 'the owner'}</strong>.</p>
          <label className="block text-sm">Instructions for the owner <span className="text-neutral-600">(optional)</span>
            <textarea className="mt-1 block w-full rounded-xl border p-3" maxLength={1500} value={instructions}
              onChange={(event) => setInstructions(event.target.value)} placeholder="Add any details you want the owner to include." />
          </label>
          <button type="button" disabled={busy} onClick={() => void onRequestDetails(business.id, instructions)}
            className="min-h-11 rounded-xl bg-[#10120f] px-4 text-sm font-semibold text-white disabled:opacity-50">
            {busy ? 'Saving request…' : business.detailsRequested ? 'Resend document request' : 'Email document request'}
          </button>
          {requestResult && <div role="status" className={requestResult.delivery === 'sent' ? 'ad-delivery ad-delivery-sent' : 'ad-delivery'}>
            {requestResult.delivery === 'sent' ? <p><strong>Accepted by email provider</strong><br />Sent to {requestResult.email}.</p> : <>
              <p><strong>Request saved. Email was unavailable.</strong><br />Copy the secure upload link and share it with {requestResult.email}.</p>
              {requestResult.link && <div className="ad-delivery-link">
                <input readOnly aria-label="Secure document upload link" value={requestResult.link} onFocus={(event) => event.currentTarget.select()} />
                <button type="button" className="ad-btn" onClick={() => void onCopyLink(requestResult.link!)}><Copy size={15} /> {copiedUrl ? 'Copied' : 'Copy link'}</button>
              </div>}
            </>}
          </div>}
        </section>
      )}

      {/* Verification Documents */}
      {view === 'documents' && <div>
        <h4 className="text-sm font-semibold text-[#141613]">
          Verification centre · {business.documents.length} documents
        </h4>
        {business.documents.length === 0 ? (
          <p className="mt-2 text-sm text-[#141613]/65">
            No documents uploaded yet.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {business.documents.map((doc, index) => (
              <li
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#141613]/10 px-3.5 py-2.5 text-sm"
              >
                <div className="flex items-center gap-2.5">
                  <FileText
                    className="h-4 w-4 text-[#272b22]"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-medium">{doc.docType.replaceAll('_', ' ')} · {doc.status}</p>
                    {doc.createdAt && <p className="text-xs">Uploaded {formatIst(doc.createdAt)}</p>}
                    {doc.reviewedAt && <p className="text-xs">Reviewed {formatIst(doc.reviewedAt)}</p>}
                    {doc.expiresOn && <p className="text-xs">Expires {doc.expiresOn}</p>}
                    {doc.rejectionReason && <p className="text-xs text-rose-800">{doc.rejectionReason}</p>}
                    {doc.notes && (
                      <p className="text-xs text-[#141613]/65">{doc.notes}</p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDownloadDoc(doc.id)}
                  className="min-h-11 rounded-lg px-3 text-xs font-semibold text-[#272b22] underline hover:bg-[#f5f6f3]"
                >
                  Open file
                </button>
                {business.status === 'pending_review' && business.documents.findIndex((item) => item.docType === doc.docType) === index && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (doc.status === 'approved') {
                        void onReviewDocument(business.id, doc.id, 'pending');
                        return;
                      }
                      const expiresOn = window.prompt('Expiry date (YYYY-MM-DD). Leave blank if this document has no expiry.', doc.expiresOn || '');
                      if (expiresOn !== null) void onReviewDocument(business.id, doc.id, 'approved', undefined, expiresOn.trim());
                    }}
                    className="min-h-11 rounded-lg border px-3 text-xs font-semibold disabled:opacity-50"
                  >
                    {doc.status === 'approved' ? 'Undo verification' : 'Verify document'}
                  </button>
                )}
                {business.status === 'pending_review' && business.documents.findIndex((item) => item.docType === doc.docType) === index && (
                  <button type="button" disabled={busy} className="min-h-11 rounded-lg border px-3 text-xs font-semibold"
                    onClick={() => {
                      const reason = window.prompt('Why does this document need to be replaced?', doc.rejectionReason || '');
                      if (reason?.trim()) void onReviewDocument(business.id, doc.id, 'rejected', reason.trim());
                    }}>
                    Reject document
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>}

      {view === 'subscription' && <div className="ad-review">
        <div>
          <small>Current plan</small>
          <strong>
            {business.subscription?.plan || 'Unassigned'} ·{' '}
            {business.subscription?.status || 'No subscription'}
          </strong>
        </div>
        <div>
          <small>Branches</small>
          <strong>{business.metrics?.branches ?? '—'}</strong>
        </div>
        <div>
          <small>Appointments</small>
          <strong>{business.metrics?.appointments ?? '—'}</strong>
        </div>
      </div>}
      {/* Review Decision Form */}
      {view === 'decision' && <div className="space-y-4">
        <h4 className="text-sm font-semibold text-[#141613]">
          Verification decision
        </h4>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="font-medium">Official subdomain</span>
            <input
              value={subdomain}
              onChange={(e) => setSubdomain(e.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-[#141613]/20 px-3 text-sm"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium">
              Reviewer note (required for reject/suspend)
            </span>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Optional note or correction instructions"
              className="mt-1.5 min-h-11 w-full rounded-xl border border-[#141613]/20 px-3 text-sm"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busy || (business.status !== 'approved' && (
              business.status !== 'pending_review' || !business.documents.length ||
              business.documents.some((doc, index) =>
                business.documents.findIndex((item) => item.docType === doc.docType) === index && doc.status !== 'approved',
              )
            ))}
            onClick={() => onDecision(business, 'approved', subdomain, reason)}
            className="min-h-11 rounded-xl bg-[#10120f] px-5 text-sm font-semibold text-white hover:bg-[#252823] disabled:opacity-50"
          >
            {business.status === 'approved'
              ? 'Re-issue activation link'
              : 'Approve & issue link'}
          </button>
          <button
            type="button"
            disabled={busy || business.status !== 'pending_review'}
            onClick={() => onDecision(business, 'rejected', subdomain, reason)}
            className="min-h-11 rounded-xl border border-amber-400 bg-amber-50 px-4 text-sm font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-50"
          >
            Request corrections
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onDecision(business, 'suspended', subdomain, reason)}
            className="min-h-11 rounded-xl border border-rose-300 bg-rose-50 px-4 text-sm font-semibold text-rose-900 hover:bg-rose-100 disabled:opacity-50"
          >
            Suspend business
          </button>
        </div>
      </div>}

      {/* Assign SaaS Plan */}
      {view === 'subscription' && <div className="space-y-3 border-t border-[#141613]/10 pt-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#272b22]" aria-hidden="true" />
          <h4 className="text-sm font-semibold text-[#141613]">
            Assign subscription plan
          </h4>
        </div>
        {subNotice && (
          <p role="status" className="text-xs font-medium text-emerald-800">
            {subNotice}
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-4">
          <label className="text-xs font-medium">
            Plan
            <select
              value={subPlanCode}
              onChange={(e) => setSubPlanCode(e.target.value)}
              className="mt-1 min-h-11 w-full rounded-xl border border-[#141613]/20 bg-white px-2.5 text-sm"
            >
              {plans.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name} ({p.code})
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium">
            Status
            <select
              value={subStatus}
              onChange={(e) =>
                setSubStatus(
                  e.target.value as
                    'active' | 'trialing' | 'past_due' | 'cancelled',
                )
              }
              className="mt-1 min-h-11 w-full rounded-xl border border-[#141613]/20 bg-white px-2.5 text-sm"
            >
              <option value="active">Active</option>
              <option value="trialing">Trialing</option>
              <option value="past_due">Past due</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </label>
          <label className="text-xs font-medium">
            Period (days)
            <input
              type="number"
              min={1}
              max={3650}
              value={subDays}
              onChange={(e) => setSubDays(Number(e.target.value))}
              className="mt-1 min-h-11 w-full rounded-xl border border-[#141613]/20 px-2.5 text-sm tabular-nums"
            />
          </label>
          <div className="flex items-end">
            <button
              type="button"
              disabled={busy}
              onClick={() => onAssignPlan(business.id)}
              className="min-h-11 w-full rounded-xl bg-[#272b22] px-4 text-sm font-semibold text-white hover:bg-[#333730] disabled:opacity-50"
            >
              Apply plan
            </button>
          </div>
        </div>
      </div>}
    </div>
  );
}
