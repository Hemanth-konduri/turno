'use client';

import { useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  Megaphone,
  MessageSquare,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { portal } from '@/lib/portal-client';
import {
  type AnnouncementItem,
  type ReviewRow,
  type SupportTicketRow,
  type SupportTicketThread,
  formatIst,
  isFreshAuthError,
} from './types';

export function SupportDeskPanel({
  tickets,
  focus,
  onReload,
  onRequireReauth,
}: {
  tickets: SupportTicketRow[];
  focus: string;
  onReload: () => Promise<void>;
  onRequireReauth: (message: string) => void;
}) {
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedId, setSelectedId] = useState<string>(
    focus || tickets[0]?.id || '',
  );
  const [thread, setThread] = useState<SupportTicketThread | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const filtered = tickets.filter((t) =>
    statusFilter === 'all' ? true : t.status === statusFilter,
  );
  const activeTicket =
    filtered.find((t) => t.id === selectedId) ?? filtered[0] ?? null;

  const activeId = activeTicket?.id ?? '';

  useEffect(() => {
    setThread(null);
    setReplyBody('');
    if (!activeId) {
      setThread(null);
      return;
    }
    let cancelled = false;
    portal<SupportTicketThread>('admin', `support/tickets/${activeId}`)
      .then((data) => {
        if (!cancelled) setThread(data);
      })
      .catch((err) => {
        if (!cancelled) setError((err as Error).message);
      });
    return () => {
      cancelled = true;
    };
  }, [activeId]);

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTicket || !replyBody.trim()) return;
    setBusy(true);
    setError('');
    try {
      await portal(
        'admin',
        `support/tickets/${activeTicket.id}/messages`,
        { body: replyBody.trim() },
        'POST',
      );
      setReplyBody('');
      const updated = await portal<SupportTicketThread>(
        'admin',
        `support/tickets/${activeTicket.id}`,
      );
      setThread(updated);
      await onReload();
    } catch (err) {
      if (isFreshAuthError(err)) {
        onRequireReauth((err as Error).message);
      } else {
        setError((err as Error).message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function updateTicketMeta(patch: {
    status?: SupportTicketRow['status'];
    priority?: SupportTicketRow['priority'];
  }) {
    if (!activeTicket) return;
    setBusy(true);
    setError('');
    try {
      await portal(
        'admin',
        `admin/support/tickets/${activeTicket.id}`,
        patch,
        'PATCH',
      );
      const updated = await portal<SupportTicketThread>(
        'admin',
        `support/tickets/${activeTicket.id}`,
      );
      setThread(updated);
      await onReload();
    } catch (err) {
      if (isFreshAuthError(err)) {
        onRequireReauth((err as Error).message);
      } else {
        setError((err as Error).message);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-950"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      )}

      <div className="flex flex-wrap gap-2 rounded-2xl border border-[#141613]/10 bg-white p-4">
        {[
          ['all', 'All'],
          ['open', 'Open'],
          ['in_progress', 'In progress'],
          ['waiting_customer', 'Waiting'],
          ['resolved', 'Resolved'],
          ['closed', 'Closed'],
        ].map(([code, label]) => (
          <button
            key={code}
            type="button"
            onClick={() => setStatusFilter(code)}
            className={`min-h-11 rounded-xl px-3.5 text-sm font-medium ${
              statusFilter === code
                ? 'bg-[#10120f] text-white'
                : 'bg-[#f5f6f3] text-[#141613] hover:bg-[#edf0ea]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(280px,0.9fr)_minmax(0,1.4fr)]">
        <div className="space-y-2.5">
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#141613]/20 bg-white p-8 text-center text-sm text-[#141613]/70">
              No support tickets in this queue.
            </div>
          ) : (
            filtered.map((ticket) => {
              const selected = activeTicket?.id === ticket.id;
              return (
                <button
                  key={ticket.id}
                  type="button"
                  onClick={() => setSelectedId(ticket.id)}
                  className={`w-full rounded-2xl border p-4 text-left transition ${
                    selected
                      ? 'border-[#272b22] bg-white shadow-sm ring-1 ring-[#272b22]'
                      : 'border-[#141613]/10 bg-white/80 hover:bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-[#141613]">
                      {ticket.subject}
                    </p>
                    <span className="rounded-full bg-[#f5f6f3] px-2.5 py-0.5 text-xs font-medium capitalize">
                      {ticket.priority}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#141613]/70">
                    {ticket.raised_by_name}
                    {ticket.business_name ? ` · ${ticket.business_name}` : ''}
                  </p>
                  <p className="mt-1 text-xs font-medium text-[#272b22]">
                    {ticket.status.replace('_', ' ')} · {ticket.category}
                  </p>
                </button>
              );
            })
          )}
        </div>

        {activeTicket && (
          <div className="flex flex-col justify-between space-y-5 rounded-2xl border border-[#141613]/10 bg-white p-5">
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#141613]/10 pb-4">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#272b22]">
                    {activeTicket.category}
                  </span>
                  <h3 className="mt-1 text-lg font-semibold text-[#141613]">
                    {activeTicket.subject}
                  </h3>
                  <p className="text-xs text-[#141613]/65">
                    Opened {formatIst(activeTicket.created_at)} by{' '}
                    {activeTicket.raised_by_name}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <select
                    aria-label="Ticket status"
                    disabled={busy}
                    value={thread?.ticket.status ?? activeTicket.status}
                    onChange={(e) =>
                      updateTicketMeta({
                        status: e.target.value as SupportTicketRow['status'],
                      })
                    }
                    className="min-h-11 rounded-xl border border-[#141613]/20 bg-[#f5f6f3]/60 px-3 text-xs font-medium"
                  >
                    <option value="open">Open</option>
                    <option value="in_progress">In progress</option>
                    <option value="waiting_customer">Waiting customer</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </select>
                  <select
                    aria-label="Ticket priority"
                    disabled={busy}
                    value={thread?.ticket.priority ?? activeTicket.priority}
                    onChange={(e) =>
                      updateTicketMeta({
                        priority: e.target
                          .value as SupportTicketRow['priority'],
                      })
                    }
                    className="min-h-11 rounded-xl border border-[#141613]/20 bg-[#f5f6f3]/60 px-3 text-xs font-medium"
                  >
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div className="max-h-[340px] space-y-3 overflow-y-auto pr-1">
                {!thread ? (
                  <p className="text-sm text-[#141613]/65">Loading messages…</p>
                ) : (
                  thread.messages.map((msg) => (
                    <div
                      key={msg.id}
                      className="rounded-xl border border-[#141613]/10 bg-[#f5f6f3]/50 p-3.5 text-sm"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-[#141613]/65">
                        <span className="font-semibold text-[#141613]">
                          {msg.author_name}
                        </span>
                        <span>{formatIst(msg.created_at)}</span>
                      </div>
                      <p className="mt-1.5 whitespace-pre-wrap leading-relaxed">
                        {msg.body}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <form
              onSubmit={sendReply}
              className="space-y-3 border-t border-[#141613]/10 pt-4"
            >
              <label className="block text-xs font-medium">
                Staff reply
                <textarea
                  rows={3}
                  required
                  value={replyBody}
                  onChange={(e) => setReplyBody(e.target.value)}
                  placeholder="Write an official update to the requester…"
                  className="mt-1 w-full rounded-xl border border-[#141613]/20 p-3 text-sm"
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#10120f] px-5 text-sm font-semibold text-white hover:bg-[#252823] disabled:opacity-50"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                Send reply
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

export function ModerationAnnouncementsPanel({
  reviews,
  announcements,
  publishing,
  onReload,
  onRequireReauth,
}: {
  reviews: ReviewRow[];
  announcements: AnnouncementItem[];
  publishing: boolean;
  onReload: () => Promise<void>;
  onRequireReauth: (message: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<'all' | 'businesses' | 'customers'>(
    'all',
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function publishAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await portal(
        'admin',
        'admin/announcements',
        { title: title.trim(), body: body.trim(), audience },
        'POST',
      );
      setTitle('');
      setBody('');
      setNotice('Announcement published.');
      await onReload();
    } catch (err) {
      if (isFreshAuthError(err)) {
        onRequireReauth((err as Error).message);
      } else {
        setError((err as Error).message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function moderate(
    reviewId: string,
    nextStatus: 'published' | 'hidden',
  ) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await portal(
        'admin',
        `admin/reviews/${reviewId}/moderation`,
        {
          status: nextStatus,
          reason: `Moderated to ${nextStatus} by super admin`,
        },
        'PATCH',
      );
      setNotice(`Review marked ${nextStatus}.`);
      await onReload();
    } catch (err) {
      if (isFreshAuthError(err)) {
        onRequireReauth((err as Error).message);
      } else {
        setError((err as Error).message);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-950"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-950"
        >
          {notice}
        </p>
      )}

      {publishing ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={publishAnnouncement}
            className="space-y-4 rounded-2xl border border-[#141613]/10 bg-white p-5"
          >
            <div className="flex items-center gap-2">
              <Megaphone
                className="h-4 w-4 text-[#272b22]"
                aria-hidden="true"
              />
              <h3 className="text-base font-semibold text-[#141613]">
                Publish platform announcement
              </h3>
            </div>
            <label className="block text-xs font-medium">
              Headline
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Scheduled maintenance or policy update"
                className="mt-1 min-h-11 w-full rounded-xl border border-[#141613]/20 px-3 text-sm"
              />
            </label>
            <label className="block text-xs font-medium">
              Target audience
              <select
                value={audience}
                onChange={(e) =>
                  setAudience(
                    e.target.value as 'all' | 'businesses' | 'customers',
                  )
                }
                className="mt-1 min-h-11 w-full rounded-xl border border-[#141613]/20 bg-white px-3 text-sm"
              >
                <option value="all">All users & businesses</option>
                <option value="businesses">Businesses & staff only</option>
                <option value="customers">Customers only</option>
              </select>
            </label>
            <label className="block text-xs font-medium">
              Message
              <textarea
                required
                rows={3}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write clear details for recipients…"
                className="mt-1 w-full rounded-xl border border-[#141613]/20 p-3 text-sm"
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="min-h-11 rounded-xl bg-[#10120f] px-5 text-sm font-semibold text-white hover:bg-[#272b22] disabled:opacity-50"
            >
              Publish announcement
            </button>
          </form>

          <div className="space-y-3 rounded-2xl border border-[#141613]/10 bg-white p-5">
            <div className="flex items-center gap-2">
              <MessageSquare
                className="h-4 w-4 text-[#10120f]"
                aria-hidden="true"
              />
              <h3 className="text-base font-semibold text-[#141613]">
                Recent announcements ({announcements.length})
              </h3>
            </div>
            {announcements.length === 0 ? (
              <p className="text-sm text-[#141613]/65">
                No announcements published yet.
              </p>
            ) : (
              <ul className="max-h-[300px] space-y-2.5 overflow-y-auto pr-1">
                {announcements.map((a) => (
                  <li
                    key={a.id}
                    className="rounded-xl border border-[#141613]/10 bg-[#f5f6f3]/60 p-3 text-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#141613]">
                        {a.title}
                      </span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-xs capitalize text-[#272b22]">
                        {a.audience}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#141613]/80">{a.body}</p>
                    <p className="mt-1 text-[11px] text-[#141613]/55">
                      {formatIst(a.publishedAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#141613]/10 bg-white p-5">
          <h3 className="text-base font-semibold text-[#141613]">
            Customer review moderation ({reviews.length})
          </h3>
          {reviews.length === 0 ? (
            <p className="mt-3 text-sm text-[#141613]/65">
              No customer reviews submitted yet.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[#141613]/10">
              {reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="flex flex-wrap items-start justify-between gap-4 py-3.5 text-sm"
                >
                  <div className="max-w-2xl space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#141613]">
                        {rev.business_name}
                      </span>
                      <span className="tabular-nums text-xs font-semibold text-amber-800">
                        ★ {rev.rating}/5
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          rev.status === 'published'
                            ? 'bg-emerald-100 text-emerald-950'
                            : 'bg-rose-100 text-rose-900'
                        }`}
                      >
                        {rev.status}
                      </span>
                    </div>
                    <p className="text-xs text-[#141613]/65">
                      By {rev.customer_name} · {formatIst(rev.created_at)}
                    </p>
                    <p className="text-[#141613]/85">
                      {rev.comment || '(Rating only, no written comment)'}
                    </p>
                  </div>

                  <div className="flex gap-2">
                    {rev.status === 'published' ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => moderate(rev.id, 'hidden')}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 text-xs font-semibold text-rose-900 hover:bg-rose-100 disabled:opacity-50"
                      >
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        Hide review
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => moderate(rev.id, 'published')}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 text-xs font-semibold text-emerald-950 hover:bg-emerald-100 disabled:opacity-50"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Restore review
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
