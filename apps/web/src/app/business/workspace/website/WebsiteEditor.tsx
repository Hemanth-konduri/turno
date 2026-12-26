'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { BusinessDomainDto } from '@turno/shared';
import { TenantWebsite, type WebsiteData, type WebsiteTheme } from '@/components/business/TenantWebsite';
import { editDomain, saveWebsite, setWebsitePublished } from './actions';

const field = 'mt-1.5 block w-full rounded-lg border border-neutral-400 bg-white px-3 py-2';
const button = 'inline-flex min-h-11 items-center rounded-lg border border-neutral-400 px-3 py-2 font-medium disabled:opacity-50';
const primary = button + ' bg-black text-white';

export function WebsiteEditor({ data, initial, domains, target, customTls, platformTls, published }: {
  data: WebsiteData; initial: WebsiteTheme; domains: BusinessDomainDto[];
  target: string; customTls: boolean; platformTls: boolean; published: boolean;
}) {
  const router = useRouter();
  const [theme, setTheme] = useState(initial);
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [host, setHost] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean }>();
  async function run(action: () => Promise<string>, success: string) {
    if (busy) return;
    setBusy(true);
    setMessage(undefined);
    try {
      const error = await action();
      setMessage({ error: Boolean(error), text: error || success });
      if (!error) router.refresh();
      return !error;
    } catch {
      setMessage({ error: true, text: 'Turno could not complete the request. Try again.' });
      return false;
    } finally { setBusy(false); }
  }

  return (
    <>
      {message && <p className="mb-4 rounded-lg border bg-white p-3" role={message.error ? 'alert' : 'status'}>{message.text}</p>}
      <section className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-4">
        <div>
          <h2 className="font-semibold">{published ? 'Published' : 'Unpublished'}</h2>
          <p className="text-sm text-neutral-600">{published
            ? 'Customers can find this business in the marketplace and open its website.'
            : 'Your website is visible here in preview. Customers cannot find it in the marketplace.'}</p>
        </div>
        <button type="button" className={published ? button : primary} disabled={busy} onClick={() => {
          if (published && !window.confirm('Unpublish this business website and hide it from the marketplace?')) return;
          void run(() => setWebsitePublished(!published), published ? 'Website unpublished.' : 'Website published.');
        }}>{published ? 'Unpublish website' : 'Publish website'}</button>
      </section>
      <div className="grid items-start gap-5 lg:grid-cols-[19rem_minmax(0,1fr)]">
        <form className="space-y-4 rounded-xl border bg-white p-4" onSubmit={(event) => {
          event.preventDefault();
          void run(() => saveWebsite(theme), 'Website saved.');
        }}>
          <h2 className="text-xl font-semibold">Design</h2>
          <p className="text-sm text-neutral-600">{data.category === 'hospital' ? 'Clinic' : data.category === 'salon' ? 'Salon' : 'Gym'} template</p>
          <label className="block">Headline<input className={field} value={theme.headline} maxLength={100}
            placeholder={data.name} onChange={(event) => setTheme({ ...theme, headline: event.target.value })} /></label>
          <label className="block">Introduction<textarea className={field} value={theme.intro} maxLength={450}
            placeholder={data.tagline || ''} onChange={(event) => setTheme({ ...theme, intro: event.target.value })} /></label>
          <label className="block">Cover image URL<input className={field} type="url" value={theme.image} maxLength={1500}
            placeholder="https://" onChange={(event) => setTheme({ ...theme, image: event.target.value })} /></label>
          <label className="flex items-center justify-between gap-3">Accent colour<input aria-label="Accent colour" type="color"
            value={theme.accent || (data.category === 'gym' ? '#e0f67d' : data.category === 'salon' ? '#f2d9d2' : '#dbece7')}
            onChange={(event) => setTheme({ ...theme, accent: event.target.value })} /></label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={theme.showPeople}
            onChange={(event) => setTheme({ ...theme, showPeople: event.target.checked })} /> Show team</label>
          <p className="text-sm text-neutral-600">{published ? 'Saving updates your live website.' : 'Changes are saved privately until you publish.'}</p>
          <button className={primary} disabled={busy}>Save website</button>
        </form>
        <section className="overflow-hidden rounded-xl border bg-neutral-100">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b bg-white p-3">
            <h2 className="font-semibold">Preview</h2>
            <div className="flex gap-2">
              {(['desktop', 'mobile'] as const).map((size) => (
                <button type="button" key={size} aria-pressed={viewport === size} className={viewport === size ? primary : button}
                  onClick={() => setViewport(size)}>{size === 'desktop' ? 'Desktop' : 'Mobile'}</button>
              ))}
            </div>
          </header>
          <div className="mx-auto" style={{ maxWidth: viewport === 'mobile' ? 390 : undefined }}>
            <TenantWebsite data={data} theme={theme} />
          </div>
        </section>
      </div>
      <section className="mt-7 space-y-4 rounded-xl border bg-white p-4 sm:p-6">
        <h2 className="text-xl font-semibold">Domains</h2>
        <p className="text-sm text-neutral-600">Turno reserves your platform address on approval. Custom domains are available on eligible plans.</p>
        <form className="flex flex-wrap items-end gap-2" onSubmit={async (event) => {
          event.preventDefault();
          if (await run(() => editDomain('add', host), 'Domain added. Set up the DNS records below.')) setHost('');
        }}>
          <label className="block min-w-0 flex-1">Custom domain<input className={field} required maxLength={253} placeholder="book.example.com"
            value={host} onChange={(event) => setHost(event.target.value)} /></label>
          <button className={primary} disabled={busy}>Connect domain</button>
        </form>
        {domains.map((domain) => (
          <article className="space-y-2 rounded-lg border p-3" key={domain.id}>
            <h3 className="break-all font-semibold">{domain.host}{domain.isPrimary && ' · Primary'}</h3>
            {domain.kind === 'platform_subdomain' ? (
              platformTls ? <a className="underline" href={'https://' + domain.host}>Open Turno website</a>
                : <p>Reserved. Waiting for platform DNS and HTTPS configuration.</p>
            ) : (
              <>
                <p>{!domain.verifiedAt ? 'Waiting for DNS verification' : domain.sslStatus === 'active' ? 'HTTPS active' : 'Waiting for HTTPS'}</p>
                {!domain.verifiedAt && <>
                  <p>TXT name <code className="break-all">{'_turno.' + domain.host}</code></p>
                  <p>TXT value <code className="break-all">{domain.verificationToken}</code></p>
                  <button type="button" className={button} disabled={busy}
                    onClick={() => void run(() => editDomain('verify', domain.id), 'Ownership verified. Follow the HTTPS instructions below.')}>Verify DNS</button>
                </>}
                {target && <p>Point your subdomain to <code className="break-all">{target}</code> using a CNAME. For a root domain, use your provider’s ALIAS or flattening option if available.</p>}
                {domain.verifiedAt && domain.sslStatus !== 'active' && (customTls && target ? (
                  <p><a className="underline" href={'https://' + domain.host} target="_blank" rel="noreferrer">Open HTTPS site</a> after DNS propagates to request its certificate. Return here and <button type="button" className="underline" onClick={() => router.refresh()}>refresh status</button>.</p>
                ) : <p>The hosting edge still needs to be configured for custom HTTPS.</p>)}
                {domain.sslStatus === 'active' && <div className="flex flex-wrap items-center gap-3">
                  <a className="underline" href={'https://' + domain.host}>Open website</a>
                  {!domain.isPrimary && <button type="button" className={button} disabled={busy}
                    onClick={() => void run(() => editDomain('primary', domain.id), 'Primary domain updated.')}>Set as primary</button>}
                </div>}
              </>
            )}
          </article>
        ))}
      </section>
    </>
  );
}
