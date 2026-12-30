'use client';

import { useEffect, useRef, useState } from 'react';
import Script from 'next/script';
import type { PaymentOrderDto } from '@turno/shared';
import { portal } from '@/lib/portal-client';

type Checkout = new (options: {
  key: string; order_id: string; amount: number; currency: string; name: string;
  handler: (result: { razorpay_payment_id?: string }) => void; modal: { ondismiss: () => void };
}) => { open(): void; on(event: string, callback: () => void): void };

export function RazorpayPayment({ order, onPaid }: { order: PaymentOrderDto; onPaid: () => void }) {
  const [ready, setReady] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'checkout' | 'submitted' | 'confirmed' | 'closed'>('idle');
  const [message, setMessage] = useState('');
  const [checking, setChecking] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [paymentId,setPaymentId] = useState<string>();
  const confirmed = useRef(onPaid);
  useEffect(() => { confirmed.current = onPaid; }, [onPaid]);

  useEffect(() => {
    if (phase !== 'submitted') return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    let remaining = 16;
    const poll = async () => {
      try {
        const path = 'payments/orders/' + order.id;
        const { status } = paymentId && remaining % 2 === 0
          ? await portal<{ status: string }>('customer', path + '/confirm', { paymentId })
          : await portal<{ status: string }>('customer', path + '/status');
        if (!alive) return;
        if (status === 'paid') {
          setPhase('confirmed');
          confirmed.current();
          return;
        }
        if (['refunded','partially_refunded'].includes(status) || (!paymentId && ['failed','expired'].includes(status))) {
          setPhase('closed');
          setMessage('This checkout is ' + status.replaceAll('_', ' ') + '. Return to your booking or membership to check your options.');
          return;
        }
      } catch {
        if (!alive) return;
      }
      if (--remaining > 0) timer = setTimeout(poll, 2500);
      else {
        setChecking(false);
        setMessage('Payment confirmation is pending. Check again before starting another payment.');
      }
    };
    setChecking(true);
    void poll();
    return () => { alive = false; clearTimeout(timer); };
  }, [phase, attempt, order.id, paymentId]);

  function open() {
    const Razorpay = (window as Window & { Razorpay?: Checkout }).Razorpay;
    if (!Razorpay || !order.razorpayKeyId || !order.providerOrderId) {
      setMessage('Razorpay Checkout is unavailable. Return to your booking or membership and try again.');
      return;
    }
    setMessage('');
    setPhase('checkout');
    try {
      const checkout = new Razorpay({
        key: order.razorpayKeyId, order_id: order.providerOrderId, amount: order.amountMinor,
        currency: order.currency, name: 'Turno',
        handler: (result) => {
          setPaymentId(result.razorpay_payment_id);
          setMessage('Payment submitted. Waiting for Razorpay confirmation.');
          setPhase('submitted');
        },
        modal: { ondismiss: () => setPhase((current) => current === 'checkout' ? 'idle' : current) },
      });
      checkout.on('payment.failed', () => setMessage('Payment failed. You can retry in Checkout or close it to return.'));
      checkout.open();
    } catch {
      setPhase('idle');
      setMessage('Checkout could not open. Please try again.');
    }
  }

  return (
    <div className="space-y-2">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" onReady={() => setReady(true)}
        onError={() => setMessage('Razorpay Checkout could not load.')} />
      {phase === 'idle' || phase === 'checkout' ? (
        <button type="button" className="rounded-full bg-[#00649c] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          disabled={!ready || phase === 'checkout'} onClick={open}>Pay with Razorpay</button>
      ) : phase === 'submitted' && !checking ? (
        <button type="button" className="underline" onClick={() => setAttempt((value) => value + 1)}>Check payment status</button>
      ) : null}
      {message && <p className="text-sm" role="status">{message}</p>}
    </div>
  );
}
