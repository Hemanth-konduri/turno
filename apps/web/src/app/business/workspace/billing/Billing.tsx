'use client';

import Script from 'next/script';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { openCheckout } from './actions';

type Plan = { code: string; name: string; price_minor: number; currency: string; billing_interval: string; limits: Record<string, number>; features: Record<string, unknown> };
type Order = { id: string; amount_minor: number; currency: string; status: string; created_at: string; paid_at?: string; invoice_number?: string; plan_code: string };
export type BillingData = {
  plans: Plan[];
  subscription: { plan_code: string; name: string; current_period_end: string | null; status: string; entitled: boolean } | null;
  orders: Order[];
  checkoutAvailable: boolean;
};

type RazorpayCheckout = new (options: {
  key: string; order_id: string; amount: number; currency: string; name: string;
  description: string; handler: () => void; modal: { ondismiss: () => void };
}) => { open: () => void; on: (event: string, handler: () => void) => void };
const money = (amount: number, currency: string) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: currency.trim() }).format(amount / 100);
const date = (value: string) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(value));
const box = 'rounded-xl border border-neutral-200 bg-white p-5';
const button = 'inline-flex min-h-11 items-center rounded-lg border border-neutral-300 px-3 py-2 font-semibold disabled:opacity-50';

export function Billing({ data }: { data: BillingData }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean }>();
  const subscription = data.subscription;
  const effective = subscription?.entitled ? subscription : null;
  const effectiveCode = effective?.plan_code ?? 'free';
  const term = subscription?.current_period_end;
  const dueSoon = Boolean(term && new Date(term).getTime() - Date.now() <= 7 * 86400000);
  useEffect(() => {
    if (!waiting) return;
    const interval = window.setInterval(() => router.refresh(), 3000);
    const timeout = window.setTimeout(() => setWaiting(false), 30000);
    return () => { window.clearInterval(interval); window.clearTimeout(timeout); };
  }, [router, waiting]);

  async function pay(plan: Plan) {
    if (busy || !ready) return;
    if (effective && effective.plan_code !== 'free' && effective.plan_code !== plan.code &&
        !window.confirm('Switch plans now? The new plan starts when payment is confirmed and replaces the current term.')) return;
    setBusy(true);
    setMessage(undefined);
    try {
      const result = await openCheckout(plan.code);
      if ('error' in result) throw new Error(result.error);
      const Razorpay = (window as Window & { Razorpay?: RazorpayCheckout }).Razorpay;
      if (!Razorpay) throw new Error('Checkout could not load. Reload and try again.');
      const checkout = new Razorpay({
        key: result.keyId, order_id: result.orderId, amount: result.amount, currency: result.currency,
        name: 'Turno', description: plan.name + ' subscription',
        handler: () => {
          setBusy(false);
          setWaiting(true);
          setMessage({ error: false, text: 'Payment submitted. Turno updates your plan and invoice after Razorpay confirms capture.' });
          router.refresh();
        },
        modal: { ondismiss: () => setBusy(false) },
      });
      checkout.on('payment.failed', () => {
        setBusy(false);
        setMessage({ error: true, text: 'Payment was unsuccessful. You can retry checkout.' });
        router.refresh();
      });
      checkout.open();
    } catch (error) {
      setBusy(false);
      setMessage({ error: true, text: (error as Error).message });
    }
  }

  return (
    <div className="space-y-5">
      {data.checkoutAvailable && <Script src="https://checkout.razorpay.com/v1/checkout.js" onReady={() => setReady(true)}
        onError={() => setMessage({ error: true, text: 'Razorpay Checkout could not load.' })} />}
      {message && <p role={message.error ? 'alert' : 'status'} className={box}>{message.text}</p>}
      <section className={box}>
        <h2 className="text-xl font-semibold">{effective?.name ?? 'Free'} plan</h2>
        {subscription && term && <p className="mt-2 text-sm text-neutral-700">
          {subscription.entitled ? 'Current term ends ' : subscription.name + ' billing term ended or is past due. Last term date '}
          {date(term)}.
        </p>}
        {dueSoon && effective?.plan_code !== 'free' && <p className="mt-2 font-medium">{effective ? 'Renew soon to keep your paid features.' : 'Renew to restore paid features.'}</p>}
        <p className="mt-2 text-sm text-neutral-600">Renewals are paid manually. If a paid term lapses, Free plan limits and features apply.</p>
        {!data.checkoutAvailable && <p className="mt-2 text-sm">Online checkout is unavailable in this environment.</p>}
      </section>
      <section>
        <h2 className="mb-3 text-xl font-semibold">Plans</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {data.plans.map((plan) => <article className={box} key={plan.code}>
            <h3 className="font-semibold">{plan.name}{effectiveCode === plan.code && ' · Current'}</h3>
            <p className="my-2 text-lg font-medium">{money(plan.price_minor, plan.currency)} / {plan.billing_interval}</p>
            <ul className="mb-4 text-sm text-neutral-700">
              {Object.entries(plan.limits).map(([key, value]) => <li key={key}>{value} {key.replaceAll('_', ' ')}</li>)}
              {plan.features.custom_domain === true && <li>Custom domain</li>}
            </ul>
            {plan.price_minor > 0 && <button type="button" className={button + ' bg-black text-white'} disabled={!ready || busy || waiting}
              onClick={() => void pay(plan)}>{effectiveCode === plan.code || subscription?.plan_code === plan.code ? 'Renew plan' : 'Choose plan'}</button>}
          </article>)}
        </div>
      </section>
      <section className={box}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold">Payments and invoices</h2>
          <button type="button" className={button} onClick={() => router.refresh()}>Refresh</button>
        </div>
        {data.orders.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead><tr>{['Date', 'Plan', 'Amount', 'Status', 'Invoice'].map((label) => <th key={label} className="border-b px-2 py-2">{label}</th>)}</tr></thead>
          <tbody>{data.orders.map((order) => <tr key={order.id} className="border-b">
            <td className="px-2 py-3">{date(order.paid_at || order.created_at)}</td>
            <td className="px-2 py-3">{data.plans.find((plan) => plan.code === order.plan_code)?.name ?? order.plan_code}</td>
            <td className="px-2 py-3">{money(order.amount_minor, order.currency)}</td>
            <td className="px-2 py-3 capitalize">{order.status.replaceAll('_', ' ')}</td>
            <td className="px-2 py-3">{order.invoice_number ?? '—'}</td>
          </tr>)}</tbody>
        </table></div> : <p className="text-sm text-neutral-600">No subscription payments yet.</p>}
      </section>
    </div>
  );
}
