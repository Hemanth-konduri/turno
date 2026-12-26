'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { QRCodeSVG } from 'qrcode.react';
import { Monitor, Plus, RefreshCw, Settings2, UserPlus, X } from 'lucide-react';
import type { QueueEntryDto } from '@turno/shared';
import type { DirectoryProps } from './Directory';
import { eligibleBookings, queueCommand, queueSnapshot, type Command, type Snapshot, type Ticket } from './queue-actions';

type Props = Pick<DirectoryProps,'branches'|'providers'|'slug'> & {initialBranch?:string;initialSession?:string};
type FormKind = 'create'|'settings'|'walk-in'|'appointment'|'priority';
const titles = {create:'New queue',settings:'Queue settings','walk-in':'Register walk-in',appointment:'Check in appointment',priority:'Change priority'};
const btn = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-black/10 bg-white px-3 text-sm font-medium text-[#161814] hover:bg-[#f1f4ee] disabled:cursor-not-allowed disabled:opacity-45';
const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#10110f] px-4 text-sm font-semibold text-white hover:bg-[#30332e] disabled:opacity-50';
const field = 'block min-h-11 w-full min-w-0 rounded-xl border border-black/15 bg-white px-3 text-sm text-[#161814]';
const describe = (s:string) => s.replaceAll('_',' ');
const active = ['waiting','called','in_service','skipped'];

export default function QueueDesk({branches,providers,slug,initialBranch,initialSession}:Props) {
  const [location,setLocation] = useState(initialBranch ?? branches.find(b=>b.status==='active')?.id ?? branches[0]?.id);
  const branch = branches.find(b=>b.id===location) ?? branches[0];
  if (!branch) return <p>Add a branch before opening a queue.</p>;
  return <>
    <div className="mb-5 flex flex-wrap items-center gap-3">
      <h2 className="mr-auto text-xl font-semibold">Live queue</h2>
      <label className="max-w-full"><span className="sr-only">Queue branch</span>
        <select className={field} value={branch.id} onChange={e=>setLocation(e.target.value)}>
          {branches.map(b=><option key={b.id} value={b.id}>{b.name}{b.status==='inactive'?' (inactive)':''}</option>)}
        </select>
      </label>
      <a className={btn} target="_blank" rel="noopener noreferrer" href={'/waiting-room/'+slug+'/'+branch.slug}>
        <Monitor size={16}/> Waiting room
      </a>
    </div>
    <Desk initialSession={initialBranch===branch.id?initialSession:undefined} key={branch.id} branch={branch} providers={providers}/>
  </>;
}

function Desk({branch,providers,initialSession}:{initialSession?:string;branch:Props['branches'][number];providers:Props['providers']}) {
  const router = useRouter();
  const [snapshot,setSnapshot] = useState<Snapshot>();
  const [selected,select] = useState(initialSession??'');
  const [version,reload] = useState(0);
  const [offline,setOffline] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,fail] = useState('');
  const [notice,report] = useState('');
  const [query,search] = useState('');
  const [form,show] = useState<FormKind>();
  const [ticket,issue] = useState<Ticket>();
  const [target,setTarget] = useState<QueueEntryDto>();
  const [bookings,setBookings] = useState<Awaited<ReturnType<typeof eligibleBookings>>>();
  const [copied,copy] = useState(false);
  const [stamp,setStamp] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const key = useRef('');
  const working = useRef(false);
  const q = snapshot?.current;
  const entries = snapshot?.entries ?? [];
  const current = entries.find(e=>e.status==='called'||e.status==='in_service');
  const waiting = entries.filter(e=>e.status==='waiting');
  const skipped = entries.filter(e=>e.status==='skipped');
  const finished = entries.filter(e=>!active.includes(e.status));
  const canCall = q?.status==='open' && !current;
  const walkins = entries.filter(e=>e.entryType==='walk_in' && ['waiting','called','in_service'].includes(e.status)).length;
  const full = q?.walkinCapacity != null && walkins>=q.walkinCapacity;
  const day = new Intl.DateTimeFormat('sv-SE',{timeZone:branch.timezone}).format(new Date());
  const ready = !offline && !busy && !!snapshot;
  const refresh = () => reload(v=>v+1);

  useEffect(()=>{
    let disposed=false;
    let timer:ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const result=await queueSnapshot(branch.id,day,selected);
        if (disposed) return;
        setSnapshot(result);
        if (!selected && result.current) select(result.current.id);
        setOffline(false);
        setStamp(new Date().toLocaleTimeString('en-GB'));
      } catch { if (!disposed) setOffline(true); }
      if (!disposed) timer=setTimeout(poll,5000);
    }
    void poll();
    return ()=>{disposed=true;clearTimeout(timer);};
  },[branch.id,day,selected,version]);

  useEffect(()=>{
    if (form || ticket) { if (!dialog.current?.open) dialog.current?.showModal(); }
    else dialog.current?.close();
  },[form,ticket]);

  function close() {
    if (working.current) return;
    show(undefined); issue(undefined); fail(''); copy(false);
  }
  function open(kind:FormKind,entry?:QueueEntryDto) {
    fail('');report('');setTarget(entry);show(kind);
    if (kind==='walk-in') key.current=Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
    if (kind==='appointment') {
      setBookings(undefined);
      eligibleBookings(branch.id,day).then(rows=>setBookings(rows.filter(a=>!q?.providerId||a.providerId===q.providerId)))
        .catch(()=>fail('Could not load the appointment schedule.'));
    }
  }
  async function run(command:Command,id:string,data:Record<string,unknown>,message:string) {
    if (working.current) return;
    working.current=true; setBusy(true);fail('');report('');
    try {
      const result=await queueCommand(branch.id,command,id,data);
      if (result.error) {fail(result.error);return;}
      if (result.created) {select(result.created);setSnapshot(undefined);}
      if (result.ticket) issue(result.ticket);
      show(undefined);report(message);search('');
      if (command!=='share') router.refresh();
    } catch { fail('Could not confirm the change. Check the queue before trying again.'); }
    finally {working.current=false;setBusy(false);refresh();}
  }
  function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!form) return;
    const values=Object.fromEntries(new FormData(e.currentTarget)) as Record<string,string>;
    if (form==='create') void run(form,'',{providerId:values.providerId||undefined,sessionDate:day,
      tokenPrefix:values.prefix.trim().toUpperCase(),avgServiceMinutes:Number(values.minutes),
      walkinCapacity:values.capacity?Number(values.capacity):undefined},'Queue opened.');
    if (!q || form==='create') return;
    if (form==='settings') void run(form,q.id,{delayMinutes:Number(values.delay),avgServiceMinutes:Number(values.minutes)},'Wait estimates updated.');
    if (form==='walk-in') {
      const digits=values.phone.replace(/[\s()-]/g,'');
      const phone=/^[6-9]\d{9}$/.test(digits)?'+91'+digits:digits;
      void run(form,q.id,{...values,phone,idempotencyKey:key.current},'Walk-in registered.');
    }
    if (form==='appointment') void run(form,q.id,{appointmentId:values.appointmentId},'Appointment checked in.');
    if (form==='priority' && target) void run(form,target.id,values,'Priority updated.');
  }
  function move(entry:QueueEntryDto,status:string,label:string,confirm=false) {
    return <button className={btn} disabled={!ready || (status==='called'&&!canCall)}
      onClick={()=>{
        if (confirm && !window.confirm(label+' for '+entry.tokenLabel+'?')) return;
        void run('transition',entry.id,{status},entry.tokenLabel+' · '+describe(status));
      }}>{label}</button>;
  }
  function share(entry:QueueEntryDto) {
    return <button className={btn} disabled={!ready} onClick={()=>run('share',entry.id,{},'Tracking link ready.')}>Show QR</button>;
  }
  function list(title:string,rows:QueueEntryDto[]) {
    const visible=rows.filter(e=>[e.tokenLabel,e.customerName,e.customerPhone,e.priority].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
    return <div className="mt-6">
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-widest text-[#10110f]">{title} · {visible.length}</h3>
      {!visible.length && <p className="border-t py-5 text-sm">{query?'No matching tokens.':'No customers waiting.'}</p>}
      {visible.map(e=><article key={e.id} className="flex flex-wrap items-center gap-4 border-t py-4 text-sm">
        <strong className="rounded-xl bg-[#f2f4ed] px-3 py-3 text-lg tabular-nums">{e.tokenLabel}</strong>
        <div className="min-w-0 flex-1 basis-40 break-words">
          <strong>{e.customerName}</strong>
          <p className="text-xs text-[#61665e]">{e.appointmentId?'Appointment':'Walk-in'} · {e.customerPhone}</p>
          {e.notes && <p className="mt-1 text-xs">{e.notes}</p>}
        </div>
        <div className="min-w-24">
          <span className={'capitalize '+(e.priority==='emergency'?'font-bold text-red-800':'')}>{e.status==='waiting'?e.priority:describe(e.status)}</span>
          {e.status==='waiting' && <p className="text-xs">{e.patientsAhead} ahead · ~{e.estWaitMinutes} min</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {active.includes(e.status) && share(e)}
          {e.status==='waiting' && <button className={btn} disabled={!ready} onClick={()=>open('priority',e)}>Priority</button>}
          {e.status==='skipped' && <>{move(e,'called','Recall')}{move(e,'no_show','Mark no-show',true)}</>}
          {['waiting','skipped'].includes(e.status) && move(e,'cancelled','Cancel token',true)}
        </div>
      </article>)}
    </div>;
  }
  return <>
    <div className="flex flex-wrap items-center gap-2">
      <div className="min-w-0 flex-1 basis-52">
        {snapshot?.sessions.length ? <select aria-label="Queue" className={field} value={q?.id}
          onChange={e=>{select(e.target.value);setSnapshot(undefined);report('');fail('');search('');}}>
          {snapshot.sessions.map(s=><option key={s.id} value={s.id}>{s.tokenPrefix} · {s.providerName || s.departmentName || 'General queue'} · {s.status}</option>)}
        </select> : <span className="text-sm">{day} · {branch.timezone}</span>}
      </div>
      <button className={btn} disabled={!ready || branch.status!=='active'} onClick={()=>open('create')}><Plus size={16}/>New queue</button>
      {q && <button className={btn} disabled={!ready} onClick={()=>open('settings')}><Settings2 size={16}/>Settings</button>}
      <button className={btn} aria-label="Refresh queue" onClick={refresh}><RefreshCw size={16}/></button>
    </div>
    <p className="my-3 text-xs text-[#61665e]">{offline?'Refresh failed. Check your access or connection. Actions are paused.':stamp?'Updated '+stamp+' · Refreshes every 5 seconds':'Loading queues…'}</p>
    {!form && error && <p role="alert" className="mb-3 text-sm text-red-800">{error}</p>}
    <p role="status" className="mb-3 text-sm text-[#36510e]">{notice}</p>
    {snapshot && !q && <div className="rounded-2xl bg-[#f6f7f5] px-5 py-12 text-center">
      <h3 className="text-lg font-semibold">No queues for today</h3>
      <p className="mt-2 text-sm">Open a general queue or choose a provider to start issuing tokens.</p>
    </div>}
    {q && <>
      <div className="grid gap-3 lg:grid-cols-[1.4fr_1fr]">
        <div className="rounded-2xl bg-[#161814] p-5 text-white">
          <p className="text-xs uppercase tracking-widest text-[#e6f7bb]">{current?describe(current.status):'Now serving'}</p>
          <div className="my-4 flex flex-wrap items-center gap-4">
            <strong className="text-4xl">{current?.tokenLabel||'—'}</strong>
            <div className="min-w-0 break-words">{current?.customerName || (waiting[0]?'Next up · '+waiting[0].tokenLabel:'No one waiting')}
              {current && <p className="text-sm opacity-80">{current.customerPhone} · {current.priority}</p>}
              {current?.notes && <p className="text-xs">{current.notes}</p>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {current && share(current)}
            {!current && <button disabled={!ready||!canCall||!waiting.length} className={btn} onClick={()=>run('next',q.id,{},'Next token called.')}>Call next</button>}
            {current?.status==='called' && <>{move(current,'in_service','Start service')}{move(current,'skipped','Skip')}{move(current,'no_show','Mark no-show',true)}</>}
            {current?.status==='in_service' && move(current,'completed','Complete visit',true)}
          </div>
        </div>
        <div className="rounded-2xl bg-[#f6f7f5] p-5">
          <div className="flex justify-between text-sm">
            {[['Waiting',waiting.length],['Skipped',skipped.length],['Completed',finished.filter(e=>e.status==='completed').length]].map(([label,value])=>
              <div key={label}><strong className="block text-2xl">{value}</strong>{label}</div>)}
          </div>
          <p className="my-3 text-xs">{q.avgServiceMinutes} min per visit · {q.delayMinutes} min delay · {walkins}{q.walkinCapacity!=null?'/'+q.walkinCapacity:''} active walk-ins</p>
          <div className="flex flex-wrap gap-2">
            <button className={primary} disabled={!ready||q.status!=='open'||full} onClick={()=>open('walk-in')}><UserPlus size={16}/>{full?'Capacity reached':'Add walk-in'}</button>
            <button className={btn} disabled={!ready||q.status!=='open'} onClick={()=>open('appointment')}>Check in appointment</button>
          </div>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <div className="mr-auto w-full sm:w-64"><input className={field} aria-label="Find token" placeholder="Token, name or phone" type="search" value={query} onChange={e=>search(e.target.value)}/></div>
        <button disabled={!ready} className={btn} onClick={()=>run('settings',q.id,{status:q.status==='open'?'paused':'open'},q.status==='open'?'Queue paused.':'Queue opened.')}>
          {q.status==='open'?'Pause queue':q.status==='paused'?'Resume queue':'Open queue'}
        </button>
        {q.status!=='closed' && <button className={btn} disabled={!ready} onClick={()=>window.confirm('Close this queue?') && run('settings',q.id,{status:'closed'},'Queue closed.')}>Close queue</button>}
      </div>
      {list('Waiting',waiting)}
      {!!skipped.length && list('Skipped',skipped)}
      {!!finished.length && <details className="mt-4" open={query?true:undefined}><summary className="cursor-pointer py-3 text-sm font-medium">History ({finished.length})</summary>{list('Resolved tokens',finished)}</details>}
    </>}
    <dialog ref={dialog} data-lenis-prevent="" aria-labelledby="queue-title" onCancel={e=>{e.preventDefault();close();}}
      className="m-auto max-h-[90dvh] w-[min(94vw,30rem)] overflow-y-auto rounded-3xl p-6 text-[#161814] shadow-xl backdrop:bg-black/40">
      <div className="mb-5 flex items-center justify-between">
        <h2 id="queue-title" className="text-xl font-semibold">{ticket?'Tracking token':form?titles[form]:''}</h2>
        <button className={btn} aria-label="Close" disabled={busy} onClick={close}><X size={16}/></button>
      </div>
      {ticket && <div className="space-y-4 text-center">
        <strong className="block text-4xl">{ticket.tokenLabel}</strong>
        <QRCodeSVG className="mx-auto" value={ticket.qrUrl} size={200} marginSize={4}/>
        <p className="text-sm">Scan to track this turn. Share this private link only with the customer.</p>
        <input className={field} aria-label="Private tracking link" readOnly value={ticket.qrUrl} onFocus={e=>e.target.select()}/>
        <button className={btn} onClick={async()=>{try{await navigator.clipboard.writeText(ticket.qrUrl);copy(true);}catch{fail('Select and copy the link manually.');}}}>{copied?'Copied':'Copy link'}</button>
        {error && <p role="alert">{error}</p>}
      </div>}
      {form && <form key={form} onSubmit={submit}>
        <fieldset disabled={busy} className="space-y-4 text-sm [&_label]:block [&_input]:mt-1 [&_select]:mt-1">
          <p>{branch.name} · {day} {target?'· '+target.tokenLabel:''}</p>
          {form==='create' && <>
            <label>Provider<select className={field} name="providerId"><option value="">General queue</option>
              {providers.filter(p=>p.status==='active'&&p.branch_ids.includes(branch.id)).map(p=><option key={p.id} value={p.id}>{p.display_name}</option>)}
            </select></label>
            <label>Token prefix<input className={field} name="prefix" defaultValue="Q" pattern="[A-Za-z0-9]{1,6}" maxLength={6} required/></label>
            <label>Walk-in capacity (blank for unlimited)<input className={field} name="capacity" type="number" min={1} max={9999}/></label>
          </>}
          {(form==='settings'||form==='create') && <label>Average minutes per visit<input className={field} name="minutes" type="number" min={1} max={1440} defaultValue={form==='create'?12:q?.avgServiceMinutes} required/></label>}
          {form==='settings' && <label>Current delay in minutes<input className={field} name="delay" type="number" min={0} max={1440} defaultValue={q?.delayMinutes} required/></label>}
          {form==='walk-in' && <>
            <label>Full name<input className={field} name="fullName" maxLength={120} required/></label>
            <label>Phone number (default +91)<input className={field} name="phone" type="tel" maxLength={24} placeholder="+91 98765 43210" required/></label>
            <label>Staff notes (optional)<textarea className={field+' mt-1 py-2'} name="notes" maxLength={500}/></label>
          </>}
          {(form==='priority'||form==='walk-in') && <label>Priority<select className={field} name="priority" defaultValue={target?.priority??'normal'}>
            <option value="normal">Normal</option><option value="priority">Priority</option><option value="emergency">Emergency</option>
          </select></label>}
          {form==='priority' && <label>Reason<input name="reason" className={field} maxLength={300} required/></label>}
          {form==='appointment' && <label>Scheduled appointment<select className={field} name="appointmentId" required>
            <option value="">{!bookings?'Loading…':bookings.length?'Choose appointment':'No eligible appointments'}</option>
            {bookings?.map(a=><option key={a.id} value={a.id}>{new Date(a.startsAt).toLocaleTimeString('en-IN',{timeZone:branch.timezone,hour:'2-digit',minute:'2-digit'})} · {a.customerName} · {a.serviceName}</option>)}
          </select></label>}
          {error && <p role="alert" className="text-red-800">{error}</p>}
          <button className={primary+' w-full'} disabled={!ready || (form==='appointment'&&!bookings?.length)}>{busy?'Saving…':form==='create'?'Open queue':form==='walk-in'||form==='appointment'?'Issue token':'Save changes'}</button>
        </fieldset>
      </form>}
    </dialog>
  </>;
}
