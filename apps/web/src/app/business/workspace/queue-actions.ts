'use server';

import type { AppointmentDto, QueueEntryDto, QueueSessionDto } from '@turno/shared';
import { session, upstream } from '@/lib/portal-server';

const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
type Booking = Pick<AppointmentDto,'id'|'customerName'|'providerId'|'startsAt'|'serviceName'>;
export type Snapshot = { sessions: QueueSessionDto[]; current?: QueueSessionDto; entries: QueueEntryDto[] };
export type Command = 'create'|'settings'|'walk-in'|'appointment'|'share'|'next'|'transition'|'priority';
export type Ticket = { tokenLabel: string; qrUrl: string };

async function basePath(branch: string) {
  const user = await session('business');
  if (!user?.businessId || !uuid.test(branch)) throw new Error('Business session unavailable.');
  return '/businesses/' + user.businessId;
}

export async function queueSnapshot(branch: string, day: string, selected: string): Promise<Snapshot> {
  const base = await basePath(branch);
  if (!/^\d{4}-\d\d-\d\d$/.test(day)) throw new Error('Invalid day.');
  const path = base + '/queues/sessions';
  const r = await upstream(path + '?branchId=' + branch + '&date=' + day,'business');
  if (!r.ok) throw new Error('Queue unavailable.');
  const sessions: QueueSessionDto[] = await r.json();
  const current = sessions.find(q => q.id === selected) ?? sessions.find(q=>q.status==='open') ?? sessions[0];
  if (!current) return {sessions, entries:[]};
  const entries = await upstream(path + '/' + current.id + '/entries?branchId=' + branch,'business');
  if (!entries.ok) throw new Error('Entries unavailable.');
  return { sessions, current, entries: await entries.json() };
}

export async function eligibleBookings(branch:string, day:string): Promise<Booking[]> {
  const base = await basePath(branch);
  const query = new URLSearchParams({branchId:branch,date:day,status:'scheduled'});
  const r = await upstream(base+'/appointments?'+query,'business');
  if (!r.ok) throw new Error('Schedule unavailable.');
  return (await r.json() as AppointmentDto[]).map(({id,customerName,providerId,startsAt,serviceName}) =>
    ({id,customerName,providerId,startsAt,serviceName}));
}

export async function queueCommand(branch:string, command:Command, id:string, data:Record<string,unknown>)
  : Promise<{error?:string; created?:string; ticket?:Ticket}> {
  const base = await basePath(branch);
  if (command!=='create' && !uuid.test(id)) return {error:'Invalid queue reference.'};
  const paths = {
    create:'sessions', settings:'sessions/'+id, 'walk-in':'sessions/'+id+'/walk-ins',
    appointment:'sessions/'+id+'/checkin-appointment', next:'sessions/'+id+'/call-next',
    share:'entries/'+id+'/tracking-link', transition:'entries/'+id+'/transition', priority:'entries/'+id+'/priority',
  };
  if (!Object.hasOwn(paths,command)) return {error:'Unknown queue action.'};
  const r = await upstream(base+'/queues/'+paths[command]+'?branchId='+branch,'business',
    command==='settings'?'PATCH':'POST',JSON.stringify({...data,branchId:branch}));
  const result = await r.json().catch(()=>({}));
  if (!r.ok) return {error:r.status<500 && typeof result.message==='string' ? result.message : 'Could not save this queue change.'};
  if (command==='create') return {created:result.id};
  if (command==='share'||command==='walk-in'||command==='appointment') return {ticket:{tokenLabel:result.tokenLabel,qrUrl:result.qrUrl}};
  return {};
}
