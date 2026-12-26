'use client';

import { useState } from 'react';
import { Download, Save, ShieldAlert } from 'lucide-react';
import { portal } from '@/lib/portal-client';
import {
  type PlanRow,
  type ReconciliationSummary,
  formatInrMinor,
  isFreshAuthError,
} from './types';

export function PlansPanel({
  plans,
  onReload,
  onRequireReauth,
}: {
  plans: PlanRow[];
  onReload: () => Promise<void>;
  onRequireReauth: (message: string) => void;
}) {
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function savePlan(
    code: string,
    payload: {
      name: string;
      priceMinor: number;
      commissionBps: number;
      isActive: boolean;
      limits: Record<string, number>;
    },
  ) {
    setBusyCode(code);
    setError('');
    setNotice('');
    try {
      await portal('admin', `admin/plans/${code}`, payload, 'PATCH');
      setNotice(`Saved plan "${code}".`);
      await onReload();
    } catch (err) {
      if (isFreshAuthError(err)) {
        onRequireReauth((err as Error).message);
      } else {
        setError((err as Error).message);
      }
    } finally {
      setBusyCode(null);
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
      {notice && (
        <p
          role="status"
          className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-950"
        >
          {notice}
        </p>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        {plans.map((plan) => (
          <PlanEditorCard
            key={plan.code}
            plan={plan}
            busy={busyCode === plan.code}
            onSave={savePlan}
          />
        ))}
      </div>
    </div>
  );
}

function PlanEditorCard({
  plan,
  busy,
  onSave,
}: {
  plan: PlanRow;
  busy: boolean;
  onSave: (
    code: string,
    payload: {
      name: string;
      priceMinor: number;
      commissionBps: number;
      isActive: boolean;
      limits: Record<string, number>;
    },
  ) => Promise<void>;
}) {
  const [name, setName] = useState(plan.name);
  const [priceInr, setPriceInr] = useState(String(plan.price_minor / 100));
  const [commissionBps, setCommissionBps] = useState(
    String(plan.commission_bps),
  );
  const [isActive, setIsActive] = useState(plan.is_active);
  const [limitsText, setLimitsText] = useState(
    JSON.stringify(plan.limits ?? {}, null, 2),
  );
  const [jsonError, setJsonError] = useState('');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setJsonError('');
    let parsedLimits: Record<string, number>;
    try {
      parsedLimits = JSON.parse(limitsText || '{}');
    } catch {
      setJsonError('Limits must be valid JSON.');
      return;
    }
    const minor = Math.round(Number(priceInr || 0) * 100);
    onSave(plan.code, {
      name: name.trim(),
      priceMinor: Number.isFinite(minor) ? minor : plan.price_minor,
      commissionBps: Number(commissionBps || 0),
      isActive,
      limits: parsedLimits,
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-2xl border border-[#141613]/10 bg-white p-5"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#141613]/10 pb-3">
        <div>
          <span className="font-mono text-xs uppercase tracking-wider text-[#272b22]">
            {plan.code} · {plan.billing_interval}
          </span>
          <h3 className="text-lg font-semibold text-[#141613]">{plan.name}</h3>
        </div>
        <label className="inline-flex min-h-11 items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="h-4 w-4 accent-[#10120f]"
          />
          Active
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block text-xs font-medium">
          Plan name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="mt-1 min-h-11 w-full rounded-xl border border-[#141613]/20 px-3 text-sm"
          />
        </label>
        <label className="block text-xs font-medium">
          Price ({plan.currency})
          <input
            type="number"
            min={0}
            step="1"
            value={priceInr}
            onChange={(e) => setPriceInr(e.target.value)}
            className="mt-1 min-h-11 w-full rounded-xl border border-[#141613]/20 px-3 text-sm tabular-nums"
          />
        </label>
        <label className="block text-xs font-medium">
          Commission (bps)
          <input
            type="number"
            min={0}
            max={5000}
            value={commissionBps}
            onChange={(e) => setCommissionBps(e.target.value)}
            className="mt-1 min-h-11 w-full rounded-xl border border-[#141613]/20 px-3 text-sm tabular-nums"
          />
        </label>
      </div>

      <label className="block text-xs font-medium">
        Quota limits JSON
        <textarea
          rows={3}
          value={limitsText}
          onChange={(e) => setLimitsText(e.target.value)}
          className="mt-1 w-full rounded-xl border border-[#141613]/20 p-2.5 font-mono text-xs"
        />
      </label>
      {jsonError && (
        <p role="alert" className="text-xs text-rose-700">
          {jsonError}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#10120f] px-4 text-sm font-semibold text-white hover:bg-[#272b22] disabled:opacity-50"
      >
        <Save className="h-4 w-4" aria-hidden="true" />
        {busy ? 'Saving…' : 'Save plan'}
      </button>
    </form>
  );
}

export function FinancePanel({
  summary,
  days,
  loading,
  onChangeDays,
}: {
  summary: ReconciliationSummary | null;
  days: number;
  loading: boolean;
  onChangeDays: (nextDays: number) => void;
}) {
  function exportCsv() {
    if (!summary) return;
    const headers = [
      'Business ID',
      'Business Name',
      'Plan',
      'Commission BPS',
      'Paid Orders',
      'Gross INR',
      'Refunded INR',
      'Platform Commission INR',
      'Net Payout INR',
    ];
    const escape = (v: string | number) =>
      `"${String(v).replaceAll('"', '""')}"`;
    const lines = [
      headers.join(','),
      ...summary.businesses.map((b) =>
        [
          b.businessId,
          b.businessName,
          b.planCode,
          b.commissionBps,
          b.paidOrders,
          (b.grossMinor / 100).toFixed(2),
          (b.refundedMinor / 100).toFixed(2),
          (b.platformCommissionMinor / 100).toFixed(2),
          (b.businessNetPayoutMinor / 100).toFixed(2),
        ]
          .map(escape)
          .join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `turno-reconciliation-${summary.windowDays}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#141613]/10 bg-white p-4">
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Time window"
        >
          {[7, 30, 90, 365].map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => onChangeDays(w)}
              disabled={loading}
              className={`min-h-11 rounded-xl px-4 text-sm font-medium transition ${
                days === w
                  ? 'bg-[#10120f] text-white'
                  : 'bg-[#f5f6f3] text-[#141613] hover:bg-[#edf0ea]'
              }`}
            >
              Last {w} days
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={exportCsv}
          disabled={!summary || summary.businesses.length === 0}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#141613]/20 bg-white px-4 text-sm font-semibold text-[#141613] hover:bg-[#f5f6f3] disabled:opacity-50"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Export CSV
        </button>
      </div>

      {summary && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#141613]/10 bg-white p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-[#141613]/60">
                Gross collected ({summary.windowDays}d)
              </p>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-[#141613]">
                {formatInrMinor(summary.totals.grossMinor)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#141613]/10 bg-white p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-[#141613]/60">
                Processed refunds
              </p>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-rose-800">
                {formatInrMinor(summary.totals.refundedMinor)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#141613]/10 bg-[#10120f] p-5 text-white">
              <p className="text-xs font-medium uppercase tracking-wider text-[#d5ff72]">
                Platform commission
              </p>
              <p className="mt-2 text-2xl font-semibold tabular-nums">
                {formatInrMinor(summary.totals.platformCommissionMinor)}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#141613]/10 bg-white">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead className="border-b border-[#141613]/10 bg-[#f5f6f3]/70 text-xs font-semibold uppercase tracking-wider text-[#141613]/70">
                <tr>
                  <th className="px-4 py-3.5">Business</th>
                  <th className="px-4 py-3.5">Plan</th>
                  <th className="px-4 py-3.5 text-right">Orders</th>
                  <th className="px-4 py-3.5 text-right">Gross</th>
                  <th className="px-4 py-3.5 text-right">Refunded</th>
                  <th className="px-4 py-3.5 text-right">Commission</th>
                  <th className="px-4 py-3.5 text-right">Net payout</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#141613]/10">
                {summary.businesses.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-8 text-center text-[#141613]/65"
                    >
                      No businesses recorded in this reconciliation window.
                    </td>
                  </tr>
                ) : (
                  summary.businesses.map((row) => (
                    <tr key={row.businessId} className="hover:bg-[#f5f6f3]/40">
                      <td className="px-4 py-3 font-medium text-[#141613]">
                        {row.businessName}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">
                        {row.planCode} ({row.commissionBps} bps)
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {row.paidOrders}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatInrMinor(row.grossMinor)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-rose-800">
                        {formatInrMinor(row.refundedMinor)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatInrMinor(row.platformCommissionMinor)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#10120f]">
                        {formatInrMinor(row.businessNetPayoutMinor)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
