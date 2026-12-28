'use client';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { portal } from '@/lib/portal-client';
import styles from '@/components/auth/business-onboarding.module.css';

export type PrivateWorkspace = {
  name:string; city:string; status:string; category_code:string;
  branches:{id:string;name:string;city:string;address_line1:string;timezone:string;operating_hours:Record<string,[string,string][]>}[];
  services:{id:string;name:string;duration_minutes:number;price_minor:number}[];
  team:{id:string;display_name:string}[];
};

export function PrivateSetup({ id, initial, requirements }: {
  id:string; initial:PrivateWorkspace; requirements:{type:string;label:string}[] | null;
}) {
  const [workspace,setWorkspace] = useState(initial);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [saved,setSaved] = useState('');
  const [tab,setTab] = useState<'setup'|'preview'|'verify'>('setup');
  const endpoint = 'business-applications/workspace/' + id;
  const branch = workspace.branches[0];
  const category = workspace.category_code;
  const providerType = category === 'hospital' ? 'doctor' : category === 'gym' ? 'trainer' : 'stylist';
  async function submit(event:FormEvent<HTMLFormElement>, record:string) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true); setError(''); setSaved('');
    try {
      const data = Object.fromEntries(fields);
      if (record === 'verify') {
        if (!requirements?.length) throw new Error('Document requirements are unavailable. Reload and try again.');
        const documents = Object.fromEntries(await Promise.all(requirements.map(async ({type}) => {
          const file = fields.get(type);
          if (!(file instanceof File) || !file.size || file.size > 1048576) throw new Error('Attach all PDFs, up to 1 MB each.');
          const value = await new Promise<string>((resolve,reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result).split(',')[1]);
            reader.onerror = () => reject(new Error('Could not read ' + file.name));
            reader.readAsDataURL(file);
          });
          return [type,value];
        })));
        await portal('customer',endpoint + '/verify',{ legalName:data.legalName,documents });
        location.assign('/business/status');
        return;
      }
      const hours: Record<string,[string,string][]> = {};
      for (const day of ['mon','tue','wed','thu','fri','sat','sun']) {
        const open = fields.get(day + 'Open'), close = fields.get(day + 'Close');
        if (open || close) hours[day] = [[String(open ?? ''),String(close ?? '')]];
      }
      const body = record === 'branch' ? { ...data,record,id:branch?.id ?? '',slug:'main',status:'active',hours,phone:'' }
        : record === 'service' ? { ...data,record,id:'',active:true,atLocation:true,branches:[branch?.id],
          kind:category === 'hospital' ? 'consultation' : category === 'gym' ? 'pt_session' : 'salon_service' }
        : { ...data,record,id:'',type:providerType,specialization:'',price:'',status:'active',bookable:true,member:'',
          branches:[branch?.id],services:[] };
      setWorkspace(await portal<PrivateWorkspace>('customer',endpoint + '/setup',body));
      if (record !== 'branch') form.reset();
      setSaved('Saved to your private workspace.');
    } catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }
  return <div className={styles.application}>
    <p className={styles.kicker}>Private workspace</p>
    <h1>{workspace.name}</h1>
    <p className={styles.description}>Set up your business here. Customers can find it after approval and publishing.</p>
    <div className={styles.actions}>
      <button type="button" className={styles.secondary} aria-pressed={tab === 'setup'} onClick={() => setTab('setup')}>Setup</button>
      <button type="button" className={styles.secondary} aria-pressed={tab === 'preview'} onClick={() => setTab('preview')}>Preview</button>
      {workspace.status === 'draft'
        ? <button type="button" className={styles.secondary} aria-pressed={tab === 'verify'} onClick={() => setTab('verify')}>Verify business</button>
        : <Link className={styles.secondary} href="/business/status">Review status</Link>}
    </div>
    {error && <p role="alert">{error}</p>}{saved && <p role="status">{saved}</p>}
    {tab === 'setup' && <>
      <form className={styles.questionBody} onSubmit={(event) => void submit(event,'branch')}>
        <h2>Business location and hours</h2>
        <label className={styles.inputLabel}>Branch name<input name="name" defaultValue={branch?.name ?? 'Main branch'} required /></label>
        <label className={styles.inputLabel}>Street address<input name="address" defaultValue={branch?.address_line1} required /></label>
        <label className={styles.inputLabel}>City<input name="city" defaultValue={branch?.city ?? workspace.city} required /></label>
        <label className={styles.inputLabel}>Time zone<input name="timezone" defaultValue={branch?.timezone ?? 'Asia/Kolkata'} required /></label>
        <details className="mt-5"><summary>Opening hours</summary>
          {['mon','tue','wed','thu','fri','sat','sun'].map((day) => <div className="my-3 grid grid-cols-2 gap-3" key={day}>
            <label>{day} opens<input type="time" name={day + 'Open'} defaultValue={branch?.operating_hours[day]?.[0]?.[0]} /></label>
            <label>{day} closes<input type="time" name={day + 'Close'} defaultValue={branch?.operating_hours[day]?.[0]?.[1]} /></label>
          </div>)}
        </details>
        <div className={styles.formActions}><button className={styles.primary} disabled={busy}>Save location</button></div>
      </form>
      {branch && <>
        <form className={styles.questionBody} onSubmit={(event) => void submit(event,'service')}>
          <h2>Services</h2>
          <ul>{workspace.services.map((service) => <li key={service.id}>{service.name}</li>)}</ul>
          <label className={styles.inputLabel}>Service name<input name="name" required /></label>
          <label className={styles.inputLabel}>Duration in minutes<input type="number" name="duration" min={1} max={1440} required /></label>
          <label className={styles.inputLabel}>Price in INR<input type="number" name="price" min={0} step=".01" required /></label>
          <div className={styles.formActions}><button className={styles.primary} disabled={busy}>Add service</button></div>
        </form>
        <form className={styles.questionBody} onSubmit={(event) => void submit(event,'provider')}>
          <h2>Team</h2>
          <ul>{workspace.team.map((person) => <li key={person.id}>{person.display_name}</li>)}</ul>
          <label className={styles.inputLabel}>{providerType} name<input name="name" required /></label>
          <div className={styles.formActions}><button className={styles.primary} disabled={busy}>Add to team</button></div>
        </form>
      </>}
    </>}
    {tab === 'preview' && <section className={styles.questionBody}>
      <h2>{workspace.name}</h2>
      <p>{branch?.address_line1 || workspace.city}</p>
      <dl className={styles.review}>
        {workspace.services.map((item) => <div key={item.id}><dt>{item.name}</dt><dd>{item.duration_minutes} min · ₹{item.price_minor / 100}</dd></div>)}
        {workspace.team.map((item) => <div key={item.id}><dt>{providerType}</dt><dd>{item.display_name}</dd></div>)}
      </dl>
    </section>}
    {tab === 'verify' && <form className={styles.questionBody} onSubmit={(event) => void submit(event,'verify')}>
      <h2>Verify your business</h2>
      <p className={styles.description}>Turno reviews these documents before you can publish. Attach one PDF up to 1 MB per item.</p>
      {!branch && <p>Add your business location before submitting.</p>}
      {!requirements && <p>Could not load document requirements. Reload to try again.</p>}
      <label className={styles.inputLabel}>Registered business name<input name="legalName" maxLength={150} required /></label>
      {requirements?.map(({type,label}) => <label className={styles.upload} key={type}>{label}
        <input name={type} type="file" accept=".pdf,application/pdf" required /></label>)}
      <div className={styles.formActions}><button className={styles.primary} disabled={busy || !branch || !requirements?.length}>Submit for verification</button></div>
    </form>}
  </div>;
}
