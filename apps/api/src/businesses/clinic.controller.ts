import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  NotFoundException,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/auth.guard';
import { AuthenticatedPrincipal, CurrentUser } from '../auth/auth.types';
import { requestScope } from '../auth/request-scope';
import { DatabaseService } from '../database/database.service';
import { RbacService } from '../rbac/rbac.service';

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
import { manageShifts, scheduleDate as clinicDate } from '../scheduling/shift-management';
export { clinicDate };
function invalid(message:string):never {throw new BadRequestException(message);}

@Controller()
@UseGuards(JwtAuthGuard)
export class ClinicController {
  constructor(
    private readonly db: DatabaseService,
    private readonly rbac: RbacService,
  ) {}

  @Post('businesses/:businessId/clinic')
  handle(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') business: string,
    @Body() input: Record<string, string>,
  ) {
    const scope = requestScope.getStore();
    if (scope?.scope !== 'business' || scope.businessId !== business)
      throw new ForbiddenException();
    const uid = user.userId;
    const str = (key: string, max = 120, optional = false) => {
      const value = input?.[key] ?? '';
      if (
        typeof value !== 'string' ||
        value.length > max ||
        (!optional && !value.trim())
      )
        invalid('Check ' + key + '.');
      return value.trim();
    };
    const id = (key: string) =>
      uuid.test(str(key)) ? str(key) : invalid('Invalid ' + key + '.');
    const branch = id('branch');
    const action = str('action');
    return this.db.withUserTransaction(uid, async (c) => {
      const access = (
        await c.query<{
          timezone: string;
          owner: boolean;
          permissions: string[];
          global_read: boolean;
          own: string[];
        }>(
          `SELECT br.timezone,b.owner_user_id=$3 AS owner,
          array_agg(DISTINCT rp.permission_code) AS permissions,
          bool_or(mr.branch_id IS NULL AND rp.permission_code='customer.read') AS global_read,
          ARRAY(SELECT p.id FROM provider_profiles p JOIN business_members m ON m.id=p.member_id
            WHERE p.business_id=b.id AND m.user_id=$3 AND p.provider_type='doctor') AS own
         FROM businesses b JOIN business_branches br ON br.business_id=b.id
         JOIN business_members bm ON bm.business_id=b.id AND bm.status='active' AND bm.user_id=$3
         JOIN member_roles mr ON mr.member_id=bm.id AND (mr.branch_id IS NULL OR mr.branch_id=br.id)
         JOIN role_permissions rp ON rp.role_id=mr.role_id
         WHERE b.id=$1 AND br.id=$2 AND b.category_code='hospital' AND b.status='approved' AND b.deleted_at IS NULL
         GROUP BY b.id,br.id`,
          [business, branch, uid],
        )
      ).rows[0];
      if (!access)
        throw new ForbiddenException('No clinic access at this branch.');
      const has = (code: string) => access.permissions.includes(code);
      const allow = (ok: boolean) => {
        if (!ok)
          throw new ForbiddenException(
            'This action is unavailable for your role.',
          );
      };
      const rights = {
        reception: has('appointment.manage'),
        patients: has('customer.read'),
        reports: has('report.read'),
        schedule: has('schedule.manage'),
        own: access.own,
        notes:
          has('customer.sensitive_read') &&
          (access.owner || access.own.length > 0),
        owner: access.owner,
        register: access.global_read && has('appointment.manage'),
      };
      const zone = access.timezone;
      const audit = (entityType: string, entityId: string) =>
        this.rbac.writeAuditLog(c, {
          actorUserId: uid,
          businessId: business,
          action: 'clinic.' + action,
          entityType,
          entityId,
        });
      if (action === 'access') return rights;
      if (action === 'visits') {
        allow(has('appointment.read') || has('appointment.read_own'));
        return (
          await c.query(
            `SELECT a.id,a.provider_id,a.status,a.starts_at,a.ends_at,a.source,
          coalesce(dep.full_name,bc.full_name) AS patient,p.display_name AS doctor,s.name AS service,
          e.token_label,e.queue_session_id,e.status AS queue_status
          FROM appointments a JOIN provider_profiles p ON p.id=a.provider_id
          JOIN business_customers bc ON bc.id=a.business_customer_id JOIN services s ON s.id=a.service_id
          LEFT JOIN customer_dependents dep ON dep.id=a.dependent_id
          LEFT JOIN queue_entries e ON e.appointment_id=a.id AND e.status IN ('waiting','called','in_service','skipped')
          WHERE a.business_id=$1 AND a.branch_id=$2 AND (a.starts_at AT TIME ZONE $3)::date=$4::date
          AND ($5::boolean OR a.provider_id=ANY($6::uuid[])) AND a.status NOT IN ('held','expired')
          ORDER BY a.starts_at`,
            [
              business,
              branch,
              zone,
              clinicDate(str('date')),
              has('appointment.read'),
              access.own,
            ],
          )
        ).rows;
      }
      if (
        action === 'patients' ||
        action === 'patient' ||
        action === 'savePatient'
      ) {
        allow(rights.patients);
        // A scoped receptionist sees only contacts who have visited this branch.
        const visible = `bc.business_id=$1 AND ($3::boolean OR EXISTS(SELECT 1 FROM appointments a
          WHERE a.business_customer_id=bc.id AND a.branch_id=$2) OR EXISTS(SELECT 1 FROM queue_entries q
          JOIN queue_sessions qs ON qs.id=q.queue_session_id WHERE q.business_customer_id=bc.id AND qs.branch_id=$2))`;
        const params = [business, branch, access.global_read];
        if (action === 'patients') {
          const page = Number(str('page', 8, true));
          if (!Number.isInteger(page) || page < 0) invalid('Invalid page.');
          return (
            await c.query(
              `SELECT bc.id,bc.full_name,bc.phone,bc.email,bc.date_of_birth::text,bc.user_id IS NOT NULL AS linked,
            count(*) OVER()::int AS total FROM business_customers bc WHERE ${visible}
            AND (bc.full_name ILIKE $4 OR bc.phone LIKE $4 OR bc.email::text ILIKE $4)
            ORDER BY bc.last_seen_at DESC NULLS LAST,bc.created_at DESC,bc.id LIMIT 20 OFFSET $5`,
              [...params, '%' + str('search', 100, true) + '%', page * 20],
            )
          ).rows;
        }
        const patient = str('patient', 36, true);
        if (patient) {
          id('patient');
          const contact = (
            await c.query(
              `SELECT bc.user_id,bc.phone FROM business_customers bc WHERE ${visible} AND bc.id=$4 FOR UPDATE`,
              [...params, patient],
            )
          ).rows[0];
          if (!contact) throw new NotFoundException('Patient unavailable.');
          if (action === 'patient') {
            await audit('patient', patient);
            return (
              await c.query(
                `SELECT a.id,a.starts_at,p.display_name AS doctor,s.name AS service,a.status,
              coalesce(dep.full_name,bc.full_name) AS patient FROM appointments a
              JOIN business_customers bc ON bc.id=a.business_customer_id
              LEFT JOIN customer_dependents dep ON dep.id=a.dependent_id
              JOIN provider_profiles p ON p.id=a.provider_id JOIN services s ON s.id=a.service_id
              WHERE a.business_id=$1 AND a.branch_id=$2 AND a.business_customer_id=$3
              UNION ALL SELECT e.id,e.joined_at,p.display_name,'Walk-in '||e.token_label,e.status,bc.full_name
              FROM queue_entries e JOIN queue_sessions qs ON qs.id=e.queue_session_id
              JOIN business_customers bc ON bc.id=e.business_customer_id
              LEFT JOIN provider_profiles p ON p.id=qs.provider_id
              WHERE e.business_id=$1 AND qs.branch_id=$2 AND e.business_customer_id=$3 AND e.appointment_id IS NULL
              ORDER BY starts_at DESC`,
                [business, branch, patient],
              )
            ).rows;
          }
          if (contact.user_id && contact.phone !== str('phone', 24, true))
            invalid('Linked account phones cannot be changed here.');
        } else allow(action === 'savePatient' && rights.register);
        allow(rights.reception);
        const phone = str('phone', 24, true),
          email = str('email', 254, true),
          dob = str('dob', 10, true);
        if ((!patient || phone) && !/^\+?\d{7,15}$/.test(phone))
          invalid('Enter a valid phone number.');
        if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
          invalid('Check the email address.');
        if (dob && Date.parse(clinicDate(dob)) > Date.now())
          invalid('Birth date must not be in the future.');
        const args = [
          business,
          str('name'),
          phone || null,
          email || null,
          dob || null,
        ];
        const saved = (
          await c.query(
            patient
              ? `UPDATE business_customers SET full_name=$2,phone=$3,email=$4,date_of_birth=$5,updated_at=now()
            WHERE business_id=$1 AND id=$6 RETURNING id`
              : `INSERT INTO business_customers(business_id,full_name,phone,email,date_of_birth)
           VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING id`,
            patient ? [...args, patient] : args,
          )
        ).rows[0];
        if (!saved)
          throw new ConflictException(
            'Phone already registered. Search for the existing patient.',
          );
        await audit('patient', saved.id);
        return saved;
      }
      if (action === 'notes' || action === 'addNote') {
        const visit = id('visit');
        const row = (
          await c.query(
            `SELECT provider_id,status,reason,intake FROM appointments
          WHERE business_id=$1 AND branch_id=$2 AND id=$3 FOR UPDATE`,
            [business, branch, visit],
          )
        ).rows[0];
        allow(
          !!row &&
            rights.notes &&
            (access.owner || access.own.includes(row.provider_id)),
        );
        if (action === 'addNote') {
          if (!['in_progress', 'completed'].includes(row.status))
            invalid('Start the consultation before recording notes.');
          const followUp = str('followUp', 10, true);
          if (followUp) clinicDate(followUp);
          await c.query(
            `INSERT INTO appointment_events(business_id,appointment_id,event_type,actor_user_id,metadata)
            VALUES($1,$2,'clinic.note',$3,$4)`,
            [business, visit, uid, { note: str('note', 4000), followUp }],
          );
        }
        await audit('appointment', visit);
        const notes = (
          await c.query(
            `SELECT e.id,e.created_at,u.full_name,e.metadata->>'note' AS note,e.metadata->>'followUp' AS follow_up
          FROM appointment_events e LEFT JOIN users u ON u.id=e.actor_user_id
          WHERE e.business_id=$1 AND e.appointment_id=$2 AND e.event_type='clinic.note' ORDER BY e.id DESC`,
            [business, visit],
          )
        ).rows;
        return { reason: row.reason, intake: row.intake, notes };
      }
      if (action === 'report') {
        allow(rights.reports);
        const from = clinicDate(str('from')),
          to = clinicDate(str('to'));
        if (from > to || Date.parse(to) - Date.parse(from) > 365 * 86400000)
          invalid('Choose a range of up to 366 days.');
        const args = [business, branch, zone, from, to];
        const doctors = (
          await c.query(
            `SELECT p.display_name AS doctor,a.currency,count(*)::int AS visits,
          count(*) FILTER(WHERE a.status='completed')::int AS completed,
          count(*) FILTER(WHERE a.status='no_show')::int AS missed,
          count(*) FILTER(WHERE a.status='cancelled')::int AS cancelled,
          coalesce(sum(a.price_minor) FILTER(WHERE a.payment_status='paid'),0)::text AS paid
          FROM appointments a JOIN provider_profiles p ON p.id=a.provider_id
          WHERE a.business_id=$1 AND a.branch_id=$2 AND (a.starts_at AT TIME ZONE $3)::date BETWEEN $4 AND $5
            AND a.status NOT IN ('expired','held','rescheduled')
          GROUP BY p.id,a.currency ORDER BY visits DESC`,
            args,
          )
        ).rows;
        const queue = (
          await c.query(
            `SELECT count(*) FILTER(WHERE e.entry_type='walk_in')::int AS walkins,
          count(*) FILTER(WHERE e.entry_type='walk_in' AND e.status='completed')::int AS served,
          round(avg(extract(epoch FROM (e.service_started_at-e.joined_at))/60))::int AS wait
          FROM queue_entries e JOIN queue_sessions q ON q.id=e.queue_session_id
          WHERE e.business_id=$1 AND q.branch_id=$2 AND q.session_date BETWEEN $3 AND $4`,
            [business, branch, from, to],
          )
        ).rows[0];
        return { doctors, queue };
      }

      const doctor = id('doctor');
      allow(
        rights.schedule ||
          (has('schedule.manage_own') && access.own.includes(doctor)),
      );
      if (
        !(
          await c.query(
            `SELECT 1 FROM provider_profiles p JOIN provider_branches pb ON pb.provider_id=p.id
        WHERE p.business_id=$1 AND pb.branch_id=$2 AND p.id=$3 AND p.provider_type='doctor' FOR UPDATE OF p`,
            [business, branch, doctor],
          )
        ).rowCount
      )
        throw new NotFoundException('Doctor unavailable at this branch.');
      return manageShifts(c,business,branch,doctor,uid,zone,input,audit);
    });
  }
}
