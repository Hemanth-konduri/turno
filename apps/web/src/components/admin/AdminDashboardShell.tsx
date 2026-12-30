'use client';

import { useCallback, useEffect, useState } from 'react';
import { startAuthentication } from '@simplewebauthn/browser';
import {
  ArrowRight,
  CheckCheck,
  Search,
  Plus,
  CalendarDays,
  Activity,
  History,
  ClipboardCheck,
  MessageSquare,
  Bell,
  Building2,
  IndianRupee,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  Megaphone,
  Menu,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { SignOut } from '@/components/auth/SignOut';
import { portal } from '@/lib/portal-client';
import { ApplicationsPanel } from './ApplicationsPanel';
import { FinancePanel, PlansPanel } from './PlansFinancePanel';
import { SettingsSecurityPanel } from './SettingsSecurityPanel';
import {
  ModerationAnnouncementsPanel,
  SupportDeskPanel,
} from './SupportModerationPanel';
import {
  type AdminSectionId,
  type AdminUserProfile,
  type AnnouncementItem,
  type ApplicationRow,
  type AuditLogRow,
  type OverviewStats,
  type PlanRow,
  type PlatformSettingRow,
  type ReconciliationSummary,
  type ReviewRow,
  type SupportTicketRow,
  formatInrMinor,
  formatIst,
} from './types';

import { Dashboard, Directory, Audit } from './AdminBoard';
import './Admin.css';
const NAV_ITEMS: {
  id: AdminSectionId;
  label: string;
  subtitle: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: 'overview', label: 'Overview', subtitle: '', icon: LayoutDashboard },
  {
    id: 'businesses',
    label: 'Applications',
    subtitle: 'Request documents, review submissions and approve businesses',
    icon: ClipboardCheck,
  },
  {
    id: 'directory',
    label: 'Businesses',
    subtitle: 'Explore branches and customer activity by business',
    icon: Building2,
  },
  {
    id: 'operations',
    label: 'Operations',
    subtitle: 'Monitor appointments and active queues across Turno',
    icon: Activity,
  },
  {
    id: 'subscriptions',
    label: 'Subscriptions',
    subtitle: 'Track plan status and upcoming renewals',
    icon: CalendarDays,
  },
  {
    id: 'plans',
    label: 'Plans & pricing',
    subtitle: 'Manage prices, commissions and usage limits',
    icon: Layers,
  },
  {
    id: 'finance',
    label: 'Finance',
    subtitle: 'Reconcile collections, refunds and payouts',
    icon: IndianRupee,
  },
  {
    id: 'support',
    label: 'Support desk',
    subtitle: 'Manage customer and business requests',
    icon: LifeBuoy,
  },
  {
    id: 'moderation',
    label: 'Reviews',
    subtitle: 'Review feedback and manage public visibility',
    icon: MessageSquare,
  },
  {
    id: 'announcements',
    label: 'Announcements',
    subtitle: 'Publish an update for your chosen audience',
    icon: Megaphone,
  },
  {
    id: 'audit',
    label: 'Audit log',
    subtitle: 'Inspect recent administrative activity',
    icon: History,
  },
  {
    id: 'settings',
    label: 'Settings & security',
    subtitle: 'Platform configuration and backup passkeys',
    icon: Settings,
  },
];

export function AdminDashboardShell({
  user,
  initialOverview,
  initialApplications,
  initialPlans,
  initialTickets,
  initialSettings,
}: {
  user: AdminUserProfile;
  initialOverview: OverviewStats;
  initialApplications: ApplicationRow[];
  initialPlans: PlanRow[];
  initialTickets: SupportTicketRow[];
  initialSettings: PlatformSettingRow[];
}) {
  const [section, setSection] = useState<AdminSectionId>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [overview, setOverview] = useState<OverviewStats>(initialOverview);
  const [applications, setApplications] =
    useState<ApplicationRow[]>(initialApplications);
  const [plans, setPlans] = useState<PlanRow[]>(initialPlans);
  const [tickets, setTickets] = useState<SupportTicketRow[]>(initialTickets);
  const [settings, setSettings] =
    useState<PlatformSettingRow[]>(initialSettings);

  const [reconciliation, setReconciliation] =
    useState<ReconciliationSummary | null>(null);
  const [financeDays, setFinanceDays] = useState<number>(30);
  const [reviews, setReviews] = useState<ReviewRow[] | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[] | null>(null);

  const [refreshing, setRefreshing] = useState(false);
  const [reauthPrompt, setReauthPrompt] = useState('');
  const [reauthBusy, setReauthBusy] = useState(false);
  const [loadError, setLoadError] = useState('');

  const announcementsSetting = settings.find((s) => s.key === 'announcements');
  const announcements: AnnouncementItem[] = Array.isArray(
    announcementsSetting?.value,
  )
    ? (announcementsSetting.value as AnnouncementItem[])
    : [];

  const loadFinance = useCallback(async (days: number) => {
    setRefreshing(true);
    setLoadError('');
    try {
      const data = await portal<ReconciliationSummary>(
        'admin',
        `admin/finance/reconciliation?days=${days}`,
      );
      setReconciliation(data);
    } catch (err) {
      setLoadError((err as Error).message);
    } finally {
      setRefreshing(false);
    }
  }, []);

  const refreshSectionData = useCallback(
    async (target: AdminSectionId = section) => {
      setRefreshing(true);
      setLoadError('');
      try {
        const [ov, apps, pl, tk, st] = await Promise.all([
          portal<OverviewStats>('admin', 'admin/overview'),
          portal<ApplicationRow[]>('admin', 'admin/applications'),
          portal<PlanRow[]>('admin', 'admin/plans'),
          portal<SupportTicketRow[]>('admin', 'admin/support/tickets'),
          portal<PlatformSettingRow[]>('admin', 'admin/settings'),
        ]);
        setOverview(ov);
        setApplications(apps);
        setPlans(pl);
        setTickets(tk);
        setSettings(st);

        if (target === 'finance') {
          const fin = await portal<ReconciliationSummary>(
            'admin',
            `admin/finance/reconciliation?days=${financeDays}`,
          );
          setReconciliation(fin);
        } else if (target === 'moderation') {
          const rev = await portal<ReviewRow[]>('admin', 'admin/reviews');
          setReviews(rev);
        } else if (target === 'audit' || target === 'overview') {
          const logs = await portal<AuditLogRow[]>(
            'admin',
            'admin/audit-logs?limit=120',
          );
          setAuditLogs(logs);
        }
      } catch (err) {
        setLoadError((err as Error).message);
      } finally {
        setRefreshing(false);
      }
    },
    [section, financeDays],
  );

  useEffect(() => {
    if (section === 'finance' && !reconciliation) {
      void loadFinance(financeDays);
    } else if (section === 'moderation' && reviews === null) {
      portal<ReviewRow[]>('admin', 'admin/reviews')
        .then(setReviews)
        .catch((err) => setLoadError((err as Error).message));
    } else if (
      (section === 'audit' || section === 'overview') &&
      auditLogs === null
    ) {
      portal<AuditLogRow[]>('admin', 'admin/audit-logs?limit=120')
        .then(setAuditLogs)
        .catch((err) => setLoadError((err as Error).message));
    }
  }, [section, reconciliation, reviews, auditLogs, financeDays, loadFinance]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileNavOpen]);

  async function reverifyPasskey() {
    setReauthBusy(true);
    setLoadError('');
    try {
      const { id, options } = await portal<{
        id: string;
        options: Parameters<typeof startAuthentication>[0]['optionsJSON'];
      }>(
        'admin',
        'passkeys/begin',
        { email: user.email, enroll: false },
        'POST',
      );
      const response = await startAuthentication({ optionsJSON: options });
      await portal('admin', 'passkeys/finish', { id, response }, 'POST');
      setReauthPrompt('');
      setVerifiedAt(Date.now());
    } catch (err) {
      setLoadError((err as Error).message);
    } finally {
      setReauthBusy(false);
    }
  }

  const activeNav = NAV_ITEMS.find((n) => n.id === section) ?? NAV_ITEMS[0];

  const [verifiedAt, setVerifiedAt] = useState(0);
  const [focus, setFocus] = useState('');
  const [query, setQuery] = useState('');
  const [clock, setClock] = useState<Date | null>(null);
  useEffect(() => {
    function sync() {
      const [key, id] = location.hash.slice(1).split('/');
      setSection(NAV_ITEMS.find((n) => n.id === key)?.id || 'overview');
      setFocus(id || '');
      setMobileNavOpen(false);
      setQuery('');
      setLoadError('');
      window.scrollTo(0, 0);
    }
    sync();
    setClock(new Date());
    const timer = setInterval(() => setClock(new Date()), 60000);
    window.addEventListener('hashchange', sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener('hashchange', sync);
    };
  }, []);
  const pending = applications.filter((a) => a.status === 'pending_review' || (a.status === 'draft' && a.assistedOnboarding && !a.detailsRequested));
  const unresolved = tickets.filter(
    (t) => !['closed', 'resolved'].includes(t.status),
  );
  const matches = query.trim().toLowerCase();
  const results = [
    ...NAV_ITEMS.map((n) => ({
      label: n.label,
      kind: 'Section',
      href: '#' + n.id,
    })),
    ...applications.map((a) => ({
      label: a.name,
      kind: a.categoryCode,
      href: '#businesses/' + a.id,
    })),
    ...tickets.map((t) => ({
      label: t.subject,
      kind: 'Ticket',
      href: '#support/' + t.id,
    })),
  ]
    .filter((row) => row.label.toLowerCase().includes(matches))
    .slice(0, 7);
  const sidebar = (
    <div className="ad-side">
      <a className="ad-brand" href="#overview">
        <span>
          <CheckCheck size={23} />
        </span>
        turno
      </a>
      <nav aria-label="Super admin sections">
        {NAV_ITEMS.map(({ id, label, icon: Icon }, i) => {
          const count =
            id === 'businesses'
              ? pending.length
              : id === 'support'
                ? unresolved.length
                : 0;
          return (
            <div key={id}>
              {i === 0 && <small>Workspace</small>}
              {i === 4 && <small>Billing</small>}
              {i === 7 && <small>Customer operations</small>}
              {i === 10 && <small>Administration</small>}
              <a
                href={'#' + id}
                aria-current={section === id ? 'page' : undefined}
                onClick={() => setMobileNavOpen(false)}
              >
                <Icon size={17} />
                {label}
                {count > 0 && <b>{count}</b>}
              </a>
            </div>
          );
        })}
      </nav>
      <div className="ad-security">
        <ShieldCheck size={19} />
        <strong>Admin access</strong>
        <p>
          {verifiedAt && clock && clock.getTime() - verifiedAt < 300000
            ? 'Passkey verified. Retry your change.'
            : 'Verify your passkey before making changes.'}
        </p>
        <button
          className="ad-btn"
          onClick={reverifyPasskey}
          disabled={reauthBusy}
        >
          {reauthBusy ? 'Verifying…' : 'Verify passkey'}
        </button>
      </div>
      <div className="ad-user">
        <i>{user.fullName.slice(0, 1)}</i>
        <div>
          <strong>{user.fullName}</strong>
          <p>Super admin</p>
        </div>
      </div>
      <SignOut scope="admin" />
    </div>
  );
  return (
    <div className="ad">
      <aside className="ad-fixed" data-lenis-prevent="">
        {sidebar}
      </aside>
      {mobileNavOpen && (
        <dialog
          ref={(d) => {
            if (d && !d.open) d.showModal();
          }}
          onCancel={() => setMobileNavOpen(false)}
          aria-label="Menu"
          data-lenis-prevent=""
        >
          <button
            className="ad-close"
            aria-label="Close menu"
            onClick={() => setMobileNavOpen(false)}
          >
            <X />
          </button>
          {sidebar}
        </dialog>
      )}
      <div className="ad-work">
        <header className="ad-top">
          <button
            className="ad-mobile"
            aria-label="Open menu"
            onClick={() => setMobileNavOpen(true)}
          >
            <Menu />
          </button>
          <div className="ad-title">
            <h1>
              {section === 'overview'
                ? (clock
                    ? 'Good ' +
                      (clock.getHours() < 12
                        ? 'morning'
                        : clock.getHours() < 17
                          ? 'afternoon'
                          : 'evening')
                    : 'Welcome') +
                  ', ' +
                  user.fullName.split(' ')[0]
                : activeNav.label}
            </h1>
            <p>
              {section === 'overview'
                ? pending.length +
                  ' applications need action · ' +
                  unresolved.length +
                  (unresolved.length === 1
                    ? ' unresolved ticket'
                    : ' unresolved tickets')
                : activeNav.subtitle}
            </p>
          </div>
          <button
            className="ad-refresh"
            aria-label="Refresh dashboard"
            title="Refresh dashboard"
            disabled={refreshing}
            onClick={() => refreshSectionData()}
          >
            <RefreshCw
              size={16}
              className={refreshing ? 'motion-safe:animate-spin' : ''}
            />
          </button>
          <div
            className="ad-search"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setQuery('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setQuery('');
            }}
          >
            <Search size={16} />
            <input
              type="search"
              aria-label="Search platform"
              placeholder="Search Turno"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {matches && (
              <div>
                {results.map((r) => (
                  <a key={r.href} href={r.href} onClick={() => setQuery('')}>
                    {r.label}
                    <small>{r.kind}</small>
                  </a>
                ))}
                {!results.length && <p>No matches</p>}
              </div>
            )}
          </div>
          <a
            className="ad-bell"
            href="#support"
            aria-label={'Support inbox, ' + unresolved.length + ' unresolved'}
          >
            <Bell size={18} />
            {!!unresolved.length && <i />}
          </a>
          <a
            className="ad-btn"
            href={
              section === 'announcements'
                ? '#businesses'
                : section === 'businesses' ? '#announcements' : '#businesses'
            }
          >
            {section !== 'businesses' ? (
              <>
                <ArrowRight size={15} />
                Review applications
              </>
            ) : (
              <>
                <Plus size={16} />
                Announcement
              </>
            )}
          </a>
        </header>
        <main>
          {reauthPrompt && (
            <div className="ad-warning" role="alert">
              {reauthPrompt}{' '}
              <button
                className="ad-btn"
                disabled={reauthBusy}
                onClick={reverifyPasskey}
              >
                Verify passkey
              </button>
            </div>
          )}
          {loadError && (
            <div className="ad-warning" role="alert">
              {loadError}{' '}
              <button className="ad-btn" onClick={() => refreshSectionData()}>
                Retry
              </button>
            </div>
          )}
          {section === 'overview' && (
            <Dashboard
              overview={overview}
              rows={applications}
              tickets={unresolved}
              logs={auditLogs}
              clock={clock}
            />
          )}
          {['operations', 'subscriptions', 'directory'].includes(section) && (
            <Directory
              key={'directory:' + section + focus}
              rows={applications}
              section={section}
              focus={focus}
            />
          )}
          <div className={'ad-panel ad-view-' + section} key={section + focus}>
            {section === 'audit' &&
              (auditLogs ? (
                <Audit rows={auditLogs} />
              ) : (
                !loadError && <p role="status">Loading audit events…</p>
              ))}
            {section === 'businesses' && (
              <ApplicationsPanel
                focus={focus}
                rows={applications}
                plans={plans}
                onReload={() => refreshSectionData('businesses')}
                onRequireReauth={setReauthPrompt}
              />
            )}

            {section === 'plans' && (
              <PlansPanel
                plans={plans}
                onReload={() => refreshSectionData('plans')}
                onRequireReauth={setReauthPrompt}
              />
            )}

            {section === 'finance' && (
              <FinancePanel
                summary={reconciliation}
                days={financeDays}
                loading={refreshing}
                onChangeDays={(d) => {
                  setFinanceDays(d);
                  void loadFinance(d);
                }}
              />
            )}

            {section === 'support' && (
              <SupportDeskPanel
                focus={focus}
                tickets={tickets}
                onReload={() => refreshSectionData('support')}
                onRequireReauth={setReauthPrompt}
              />
            )}

            {section === 'moderation' && reviews === null && !loadError && (
              <p role="status">Loading reviews…</p>
            )}
            {(section === 'announcements' ||
              (section === 'moderation' && reviews !== null)) && (
              <ModerationAnnouncementsPanel
                publishing={section === 'announcements'}
                reviews={reviews ?? []}
                announcements={announcements}
                onReload={() => refreshSectionData('moderation')}
                onRequireReauth={setReauthPrompt}
              />
            )}

            {section === 'settings' && (
              <SettingsSecurityPanel
                settings={settings}

                onReload={() => refreshSectionData('settings')}
                onRequireReauth={setReauthPrompt}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
