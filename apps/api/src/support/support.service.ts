import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  SupportTicketDto,
  SupportTicketPriority,
  SupportTicketStatus,
} from '@turno/shared';
import { DatabaseService } from '../database/database.service';
import { RbacService } from '../rbac/rbac.service';

@Injectable()
export class SupportService {
  constructor(
    private readonly db: DatabaseService,
    private readonly rbac: RbacService,
  ) {}

  async createTicket(
    userId: string,
    input: {
      businessId?: string;
      category: string;
      subject: string;
      body: string;
      priority?: SupportTicketPriority;
    },
  ): Promise<SupportTicketDto> {
    if (!input.subject?.trim() || !input.body?.trim()) {
      throw new BadRequestException('Subject and initial message are required.');
    }

    return this.db.withServiceTransaction(async (client) => {
      const tRes = await client.query<{
        id: string;
        business_id: string | null;
        raised_by: string;
        category: string;
        subject: string;
        status: SupportTicketStatus;
        priority: SupportTicketPriority;
        assigned_to: string | null;
        created_at: string;
        updated_at: string;
        resolved_at: string | null;
      }>(
        `INSERT INTO support_tickets (
           business_id, raised_by, category, subject, priority
         ) VALUES ($1,$2,$3,$4,$5)
         RETURNING id, business_id, raised_by, category, subject, status, priority,
                   assigned_to, created_at::text, updated_at::text, resolved_at::text`,
        [
          input.businessId ?? null,
          userId,
          input.category.trim(),
          input.subject.trim(),
          input.priority ?? 'normal',
        ],
      );
      const t = tRes.rows[0];

      await client.query(
        `INSERT INTO support_ticket_messages (ticket_id, author_id, body)
         VALUES ($1,$2,$3)`,
        [t.id, userId, input.body.trim()],
      );

      return {
        id: t.id,
        businessId: t.business_id,
        raisedBy: t.raised_by,
        category: t.category,
        subject: t.subject,
        status: t.status,
        priority: t.priority,
        assignedTo: t.assigned_to,
        createdAt: t.created_at,
        updatedAt: t.updated_at,
        resolvedAt: t.resolved_at,
      };
    });
  }

  async listUserTickets(
    userId: string,
    businessId?: string,
  ): Promise<SupportTicketDto[]> {
    if (businessId) {
      await this.rbac.assertPermissions(userId, businessId, null, [
        'business.manage',
      ]);
    }

    return this.db.withServiceTransaction(async (client) => {
      const res = await client.query<{
        id: string;
        business_id: string | null;
        business_name: string | null;
        raised_by: string;
        raised_by_name: string;
        category: string;
        subject: string;
        status: SupportTicketStatus;
        priority: SupportTicketPriority;
        assigned_to: string | null;
        created_at: string;
        updated_at: string;
        resolved_at: string | null;
      }>(
        `SELECT st.id, st.business_id, b.name AS business_name, st.raised_by,
                u.full_name AS raised_by_name, st.category, st.subject, st.status,
                st.priority, st.assigned_to, st.created_at::text, st.updated_at::text,
                st.resolved_at::text
         FROM support_tickets st
         JOIN users u ON u.id = st.raised_by
         LEFT JOIN businesses b ON b.id = st.business_id
         WHERE ($1::uuid IS NOT NULL AND st.business_id = $1)
            OR ($1::uuid IS NULL AND st.raised_by = $2)
         ORDER BY st.updated_at DESC
         LIMIT 50`,
        [businessId ?? null, userId],
      );

      return res.rows.map((r) => ({
        id: r.id,
        businessId: r.business_id,
        businessName: r.business_name,
        raisedBy: r.raised_by,
        raisedByName: r.raised_by_name,
        category: r.category,
        subject: r.subject,
        status: r.status,
        priority: r.priority,
        assignedTo: r.assigned_to,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        resolvedAt: r.resolved_at,
      }));
    });
  }

  async getTicketThread(userId: string, ticketId: string) {
    const isAdmin = await this.rbac.isPlatformAdmin(userId);
    return this.db.withServiceTransaction(async (client) => {
      const tRes = await client.query<{
        id: string;
        business_id: string | null;
        raised_by: string;
        category: string;
        subject: string;
        status: SupportTicketStatus;
        priority: SupportTicketPriority;
        assigned_to: string | null;
        created_at: string;
        resolved_at: string | null;
      }>(
        `SELECT id, business_id, raised_by, category, subject, status, priority,
                assigned_to, created_at::text, resolved_at::text
         FROM support_tickets WHERE id = $1`,
        [ticketId],
      );
      const ticket = tRes.rows[0];
      if (!ticket) {
        throw new NotFoundException('Support ticket not found.');
      }

      if (!isAdmin && ticket.raised_by !== userId) {
        if (!ticket.business_id) {
          throw new ForbiddenException('Access denied.');
        }
        await this.rbac.assertPermissions(userId, ticket.business_id, null, [
          'business.manage',
        ]);
      }

      const msgRes = await client.query(
        `SELECT m.id, m.author_id, u.full_name AS author_name, m.body, m.created_at
         FROM support_ticket_messages m
         JOIN users u ON u.id = m.author_id
         WHERE m.ticket_id = $1
         ORDER BY m.created_at ASC`,
        [ticketId],
      );

      return { ticket, messages: msgRes.rows };
    });
  }

  async addMessage(userId: string, ticketId: string, body: string) {
    if (!body?.trim()) {
      throw new BadRequestException('Message body is required.');
    }
    const isAdmin = await this.rbac.isPlatformAdmin(userId);

    return this.db.withServiceTransaction(async (client) => {
      const tRes = await client.query<{
        id: string;
        business_id: string | null;
        raised_by: string;
      }>(`SELECT id, business_id, raised_by FROM support_tickets WHERE id = $1`, [
        ticketId,
      ]);
      const ticket = tRes.rows[0];
      if (!ticket) {
        throw new NotFoundException('Support ticket not found.');
      }

      if (!isAdmin && ticket.raised_by !== userId) {
        if (!ticket.business_id) {
          throw new ForbiddenException('Access denied.');
        }
        await this.rbac.assertPermissions(userId, ticket.business_id, null, [
          'business.manage',
        ]);
      }

      const msgRes = await client.query(
        `INSERT INTO support_ticket_messages (ticket_id, author_id, body)
         VALUES ($1,$2,$3)
         RETURNING id, author_id, body, created_at`,
        [ticketId, userId, body.trim()],
      );

      await client.query(
        `UPDATE support_tickets SET updated_at = now() WHERE id = $1`,
        [ticketId],
      );

      return msgRes.rows[0];
    });
  }

  async adminListTickets(filter: {
    status?: string;
    priority?: string;
    category?: string;
  }) {
    return this.db.withServiceTransaction(async (client) => {
      const res = await client.query(
        `SELECT st.id, st.business_id, b.name AS business_name, st.raised_by,
                u.full_name AS raised_by_name, st.category, st.subject, st.status,
                st.priority, st.assigned_to, st.created_at, st.updated_at, st.resolved_at
         FROM support_tickets st
         JOIN users u ON u.id = st.raised_by
         LEFT JOIN businesses b ON b.id = st.business_id
         WHERE ($1::text IS NULL OR st.status = $1)
           AND ($2::text IS NULL OR st.priority = $2)
           AND ($3::text IS NULL OR st.category = $3)
         ORDER BY st.created_at DESC
         LIMIT 100`,
        [filter.status || null, filter.priority || null, filter.category || null],
      );
      return res.rows;
    });
  }

  async adminUpdateTicket(
    adminUserId: string,
    ticketId: string,
    patch: {
      status?: SupportTicketStatus;
      priority?: SupportTicketPriority;
      assignedTo?: string | null;
    },
  ) {
    return this.db.withUserTransaction(adminUserId, async (client) => {
      const res = await client.query(
        `UPDATE support_tickets
         SET status = COALESCE($2, status),
             priority = COALESCE($3, priority),
             assigned_to = COALESCE($4, assigned_to),
             resolved_at = CASE WHEN $2 IN ('resolved','closed') THEN COALESCE(resolved_at, now()) ELSE resolved_at END
         WHERE id = $1
         RETURNING id, status, priority, assigned_to, resolved_at`,
        [
          ticketId,
          patch.status ?? null,
          patch.priority ?? null,
          patch.assignedTo ?? null,
        ],
      );
      if (!res.rows[0]) {
        throw new NotFoundException('Support ticket not found.');
      }

      await this.rbac.writeAuditLog(client, {
        businessId: null,
        actorUserId: adminUserId,
        actorKind: 'super_admin',
        action: 'support_ticket.update',
        entityType: 'support_ticket',
        entityId: ticketId,
        afterData: patch,
      });

      return res.rows[0];
    });
  }
}
