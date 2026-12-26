'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Pencil, Plus, X, Mail, Check } from 'lucide-react';
import { saveDirectory } from './actions';

type Hours = Record<string, [string,string][]>;
type Branch = { id:string; name:string; city:string; address_line1:string; slug:string; timezone:string; phone:string; status:string; operating_hours:Hours };
type Service = { id:string; name:string; duration_minutes:number; price_minor:number; currency:string; kind:string; is_active:boolean; allow_pay_at_location:boolean; requires_online_payment:boolean; branch_ids:string[] };
type Provider = { id:string; display_name:string; provider_type:string; specialization:string; status:string; consultation_fee_minor:number|null; member_id:string; branch_ids:string[]; service_ids:string[]; is_bookable:boolean };
type Member = { id:string; full_name:string; email:string; protected:boolean; job_title:string; status:string; roles:string[]; branch_ids:string[] };
type Invitation = { id:string; email:string; phone:string; code:string; expires_at:string };
export interface DirectoryProps {
  slug:string;
  tab:string;
  branches:Branch[];
  services:Service[];
  providers:Provider[];
  management:{members:Member[]; invitations:Invitation[]} | null;
}
type Editor = {record:'branch'|'provider'|'service'|'invite'|'member'|'invitation'; id?:string};
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-black/10 px-4 text-sm font-medium hover:opacity-80 disabled:opacity-50';
const primary = button + ' bg-[#10110f] text-white';
const field = 'mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-black/15 bg-white px-3 text-sm focus:outline-[#10110f]';
const roles = ['provider','receptionist','manager'];
const weekdays = ['mon','tue','wed','thu','fri','sat','sun'];
const pretty = (v:string) => v.replaceAll('_',' ').replace(/^./,c => c.toUpperCase());

export default function Directory(props:DirectoryProps) {
  const {tab, branches, services, providers, management} = props;
  const [edit, open] = useState<Editor|null>(null);
  const [notice, setNotice] = useState('');
  const [query, search] = useState('');
  const team = tab === 'Team';
  const type = team ? 'provider' : tab === 'Services' ? 'service' : 'branch';
  const locations = (ids:string[]) => branches.filter(b => ids.includes(b.id)).map(b => b.name).join(', ');
  function row(record:Editor['record'], id:string, name:string, detail:string, status:string, locked=false) {
    if (![name,detail,status].join(' ').toLowerCase().includes(query.trim().toLowerCase())) return null;
    return <li key={id} className="flex flex-wrap items-center gap-3 border-t border-black/10 py-4">
      <div className="min-w-0 flex-1 basis-44 break-words">
        <strong>{name}</strong><p className="mt-1 text-sm text-[#61665e]">{detail}</p>
      </div>
      <span className={'rounded-full px-3 py-1 text-xs font-medium ' + (status === 'active' ? 'bg-[#e7f9bf]' : 'bg-[#eeefeb]')}>{pretty(status)}</span>
      {management && !locked && <button className={button} onClick={() => open({record,id})} aria-label={'Manage '+name}>
        <Pencil size={14}/>{record === 'invitation' ? 'Revoke' : 'Edit'}
      </button>}
    </li>;
  }
  function group(title:string, rows:ReturnType<typeof row>[]) {
    return <div className="mt-6">
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-widest text-[#10110f]">{title} · {rows.filter(Boolean).length}</h3>
      {rows.some(Boolean) ? <ul>{rows}</ul> : <p className="border-t py-5 text-sm">{query ? 'No matches.' : 'No entries yet.'}</p>}
    </div>;
  }
  return <>
    <div className="flex flex-wrap items-center gap-3">
      <h2 className="mr-auto text-xl font-semibold">{tab}</h2>
      <input type="search" value={query} onChange={e => search(e.target.value)} aria-label={'Search '+tab}
        className="min-h-11 w-full rounded-xl border border-black/10 px-3 text-sm sm:w-48" placeholder={'Search '+tab.toLowerCase()}/>
      {management && <>
        {team && <button className={button} onClick={() => open({record:'invite'})}><Mail size={16}/>Invite staff</button>}
        <button className={primary} onClick={() => open({record:type})}><Plus size={16}/>Add {type}</button>
      </>}
    </div>
    <p role="status" className="mt-3 text-sm text-[#405b12]">{notice}</p>
    {team && <>
      {management && group('Staff accounts',management.members.map(m =>
        row('member',m.id,m.full_name || m.email,[m.job_title,m.email,m.roles.join(', '),locations(m.branch_ids)].filter(Boolean).join(' · '),m.status,m.protected || m.roles.includes('owner') || m.status==='invited')))}
      {management && management.invitations.length > 0 && group('Pending invitations', management.invitations.map(i =>
        row('invitation',i.id,i.email || i.phone,i.code+' · Expires '+new Date(i.expires_at).toLocaleDateString('en-GB',{timeZone:'Asia/Kolkata'}),'pending')))}
      {group('Provider profiles',providers.map(p => row('provider',p.id,p.display_name,
        [pretty(p.provider_type),p.specialization,locations(p.branch_ids),p.is_bookable ? '' : 'Bookings off'].filter(Boolean).join(' · '),p.status)))}
    </>}
    {tab==='Services' && group('Catalogue',services.map(s => row('service',s.id,s.name,
      [s.duration_minutes+' min',new Intl.NumberFormat('en-IN',{style:'currency',currency:s.currency}).format(s.price_minor/100),locations(s.branch_ids)||'All branches'].join(' · '),s.is_active?'active':'inactive')))}
    {tab==='Branches' && group('Locations',branches.map(b => row('branch',b.id,b.name,
      [b.address_line1,b.city,b.phone,b.timezone].filter(Boolean).join(' · '),b.status)))}
    {edit && <EditorDialog {...props} edit={edit} close={text => {
      open(null);
      if (text) { setNotice(text); search(''); }
    }}/>}
  </>;
}

function EditorDialog({edit,close,branches,providers,services,management,slug}:DirectoryProps & {edit:Editor;close:(text?:string)=>void}) {
  const {record,id} = edit;
  const branch = branches.find(b => b.id===id);
  const provider = providers.find(p => p.id===id);
  const service = services.find(s => s.id===id);
  const member = management?.members.find(m => m.id===id);
  const [hours,setHours] = useState<Hours>(branch?.operating_hours ?? {});
  const [error,fail] = useState('');
  const [busy,setBusy] = useState(false);
  const [url,setUrl] = useState('');
  const [copied,copy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  },[]);
  const title = record==='invite' ? 'Invite staff' : record==='invitation' ? 'Revoke invitation' :
    (id?'Edit ':'Add ')+(record==='member'?'staff account':record);
  const text = (label:string,name:string,value?:string|number|null,required=true,type='text') =>
    <label>{label}<input className={field} name={name} required={required} type={type} maxLength={300}
      min={type==='number'?0:undefined} step={type==='number'?'0.01':undefined} defaultValue={value??''}/></label>;
  const select = (label:string,name:string,items:string[],value?:string) =>
    <label>{label}<select className={field} name={name} defaultValue={value}>
      {items.map(item => <option key={item} value={item}>{pretty(item)}</option>)}
    </select></label>;
  const check = (label:string,name:string,value:boolean) =>
    <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name={name} defaultChecked={value}/>{label}</label>;
  const options = (label:string,name:string,items:{id:string;name:string}[],selected:string[]) =>
    <fieldset className="col-span-full rounded-xl border p-3"><legend className="px-1 font-medium">{label}</legend>
      {items.map(item => <label key={item.id} className="flex min-h-10 items-center gap-2">
        <input type="checkbox" name={name} value={item.id} defaultChecked={selected.includes(item.id)}/>{item.name}
      </label>)}
      {!items.length && <p>No entries available.</p>}
    </fieldset>;
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    const data:Record<string,unknown> = {...Object.fromEntries(form),record,id:id||'',hours,
      branches:form.getAll('branches'),services:form.getAll('services')};
    for (const key of ['bookable','atLocation','active','replaceRole']) data[key]=form.has(key);
    if (['inactive','removed','suspended','on_leave'].includes(String(data.status)) || (record==='service' && !data.active)) {
      if (!window.confirm('Save this status change? Existing appointments will remain on the schedule.')) return;
    }
    setBusy(true);
    fail('');
    try {
      const result = await saveDirectory(data);
      if (result.error) fail(result.error);
      else if (result.token) setUrl(location.origin+'/business/activate?slug='+encodeURIComponent(slug)+'#staff='+result.token);
      else close(record==='invitation'?'Invitation revoked.':pretty(record)+' saved.');
    } catch { fail('Could not confirm the change. Refresh before trying again.'); }
    finally { setBusy(false); }
  }
  const done = () => close(url?'Invitation created.':undefined);
  return <dialog ref={dialog} aria-labelledby="editor-title" onCancel={e => {e.preventDefault(); if(!busy) done();}}
    className="m-auto max-h-[90dvh] w-[min(94vw,42rem)] overflow-y-auto rounded-3xl bg-white text-[#161814] shadow-xl backdrop:bg-black/40" data-lenis-prevent="">
    <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-5 py-3">
      <h2 id="editor-title" className="text-xl font-semibold">{url?'Share invitation':title}</h2>
      <button className={button} disabled={busy} onClick={done} aria-label="Close"><X size={18}/></button>
    </div>
    {url ? <div className="space-y-4 p-5">
      <p>Send this private link to the invited email address. It expires in seven days. The recipient verifies their email and registers a passkey.</p>
      <input readOnly aria-label="Invitation link" value={url} className={field} onFocus={e=>e.target.select()}/>
      <button className={primary} onClick={async()=>{try {await navigator.clipboard.writeText(url);copy(true);} catch {fail('Select the link and copy it manually.');}}}>{copied?'Copied':'Copy link'}</button>
      <p role="alert">{error}</p>
    </div> : <form onSubmit={submit}>
      <fieldset disabled={busy} className="grid grid-cols-1 gap-4 p-5 text-sm accent-[#10110f] sm:grid-cols-2">
        {record==='invitation' && <p className="col-span-full">The current invitation link will stop working immediately.</p>}
        {record==='invite' && text('Staff email','email','',true,'email')}
        {record==='member' && <>
          {text('Job title','title',member?.job_title,false)}
          {select('Account access','status',['active','suspended','removed'],member?.status)}
          <p className="col-span-full">Suspending or removing access signs this person out. Manage booking availability separately under Provider profiles.</p>
          <div className="col-span-full">{check('Replace existing role assignments with the selection below','replaceRole',false)}</div>
        </>}
        {(record==='invite'||record==='member') && <>
          {select('Role','role',roles,member?.roles[0])}
          <label>Access scope<select className={field} name="branch" defaultValue={member?.branch_ids[0]||''}>
            <option value="">All branches</option>{branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
          </select></label>
          {record==='invite' && <p className="col-span-full">Create a private link to share manually. A new invitation replaces the previous link for this address.</p>}
        </>}
        {record==='provider' && <>
          {text('Display name','name',provider?.display_name)}
          {select('Type','type',['doctor','stylist','beautician','trainer','other'],provider?.provider_type)}
          {text('Specialization','specialization',provider?.specialization,false)}
          {text('Consultation fee (INR)','price',provider?.consultation_fee_minor==null?'':provider.consultation_fee_minor/100,false,'number')}
          <label>Staff account<select className={field} name="member" defaultValue={provider?.member_id||''}>
            <option value="">Unlinked</option>{management?.members.map(m=><option key={m.id} value={m.id}>{m.full_name} · {m.email}</option>)}
          </select></label>
          {select('Status','status',['active','on_leave','inactive'],provider?.status)}
          {check('Accept bookings','bookable',provider?.is_bookable??true)}
          {options('Services · leave empty for all','services',services,provider?.service_ids||[])}
          <p className="col-span-full">Providers without a custom schedule use branch hours with starts every 30 minutes.</p>
        </>}
        {record==='service' && <>
          {text('Service name','name',service?.name)}
          {select('Service type','kind',['consultation','salon_service','pt_session','class','other'],service?.kind)}
          {text('Price ('+(service?.currency||'INR')+')','price',service?service.price_minor/100:'',true,'number')}
          <label>Duration (minutes)<input name="duration" type="number" className={field} min="1" max="1440" defaultValue={service?.duration_minutes??30} required/></label>
          {check('Active','active',service?.is_active??true)}
          {check('Allow payment at location','atLocation',service ? service.allow_pay_at_location && !service.requires_online_payment : true)}
          <p className="col-span-full">Turning off payment at the location requires online checkout.</p>
        </>}
        {(record==='provider'||record==='service') && options('Branches · choose at least one','branches',branches,
          provider?.branch_ids ?? (service?.branch_ids.length ? service.branch_ids : branches.map(b=>b.id)))}
        {record==='branch' && <>
          {text('Branch name','name',branch?.name)}
          {text('URL slug','slug',branch?.slug)}
          {text('Street address','address',branch?.address_line1)}
          {text('City','city',branch?.city)}
          {text('Phone','phone',branch?.phone,false,'tel')}
          {text('Time zone','timezone',branch?.timezone||'Asia/Kolkata')}
          {select('Status','status',['active','inactive'],branch?.status)}
          <div className="col-span-full">
            <h3 className="font-semibold">Weekly opening hours</h3>
            <p className="my-2">Use local time. Add another interval for split shifts. Empty days are closed once hours are set.</p>
            {weekdays.map(day=>{
              const ranges=hours[day]||[];
              function change(next:[string,string][]) {setHours({...hours,[day]:next});}
              return <div key={day} className="flex flex-wrap items-center gap-2 border-t py-2">
                <strong className="w-10 capitalize">{day}</strong>
                <div className="flex-1 space-y-1">
                  {!ranges.length && <span className="text-[#61665e]">{Object.keys(hours).length?'Closed':'Unset'}</span>}
                  {ranges.map((pair,i)=><div key={i} className="flex flex-wrap items-center gap-2">
                    {pair.map((v,j)=><input key={j} type="time" aria-label={day+' '+(j?'close':'open')+' '+(i+1)}
                      className="min-h-11 rounded-lg border px-1" required value={v} onChange={e=>{
                        const next=structuredClone(ranges); next[i][j]=e.target.value; change(next);
                      }}/>)}
                    <button type="button" aria-label={'Remove '+day+' interval '+(i+1)} className={button} onClick={()=>change(ranges.filter((_,n)=>n!==i))}><X size={14}/></button>
                  </div>)}
                </div>
                <button type="button" className={button} aria-label={'Add '+day+' hours'} onClick={()=>change([...ranges,['09:00','18:00']])}><Plus size={16}/></button>
              </div>;
            })}
          </div>
        </>}
      </fieldset>
      <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t bg-white p-4">
        {error && <p role="alert" className="w-full text-sm text-red-800">{error}</p>}
        <button type="button" className={button} disabled={busy} onClick={done}>Cancel</button>
        <button className={primary} disabled={busy}><Check size={16}/>{busy?'Saving…':record==='invite'?'Create link':record==='invitation'?'Revoke':'Save changes'}</button>
      </div>
    </form>}
  </dialog>;
}
