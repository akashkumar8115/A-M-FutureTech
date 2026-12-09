'use client';

import { useEffect, useMemo, useState } from 'react';
import { BarChart3, Bell, Briefcase, CalendarClock, ChevronLeft, ChevronRight, Download, FileText, LayoutDashboard, Mail, Menu, Quote, Search, Settings, Trash2, Users, X } from 'lucide-react';
import { ThemeToggle } from '@/components/ThemeToggle';

type Row = Record<string, string>;
type Submission = {
  id: string;
  type: 'contact' | 'quote' | 'careers';
  createdAt: string;
  updatedAt?: string;
  data: Row;
  read: boolean;
  status?: string;
  priority?: 'Low' | 'Normal' | 'High' | 'Urgent';
  notes?: Array<{ id: string; text: string; createdAt: string }>;
  followUps?: Array<{ id: string; dueAt: string; note: string; completed: boolean; completedAt?: string; createdAt: string }>;
  activities?: Array<{ id: string; action: string; details: string; createdAt: string }>;
};

type DashboardData = {
  contacts: Row[];
  quotes: Row[];
  careers: Row[];
  blogs: Array<{ title: string; slug: string; category: string }>;
  local: Submission[];
  notifications: Array<{ id: string; type: string; createdAt: string; read: boolean; data: Row }>;
  unread: number;
};

const tabs = [
  ['overview', 'Dashboard', LayoutDashboard],
  ['notifications', 'Notifications', Bell],
  ['contact', 'Contact Enquiries', Mail],
  ['quote', 'Quote Requests', Quote],
  ['careers', 'Career Applications', Briefcase],
  ['follow-ups', 'Follow-ups', CalendarClock],
  ['leads', 'All Leads', Users],
  ['blogs', 'Blog Management', FileText],
  ['analytics', 'Analytics', BarChart3],
  ['settings', 'Settings', Settings],
] as const;

export default function AdminDashboardPage() {
  const [tab, setTab] = useState<(typeof tabs)[number][0]>('overview');
  const [data, setData] = useState<DashboardData | null>(null);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [readFilter, setReadFilter] = useState('All');
  const [sortBy, setSortBy] = useState('Newest');
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [selected, setSelected] = useState<Submission | null>(null);
  const [toast, setToast] = useState('');

  async function load() {
    const response = await fetch('/api/admin/data', { cache: 'no-store' });
    if (response.status === 401) {
      window.location.href = '/admin/login';
      return;
    }
    const result = await response.json();
    setData(result);
  }

  useEffect(() => {
    void load();
    const interval = window.setInterval(() => void load(), 10_000);
    return () => window.clearInterval(interval);
  }, []);

  const latestUnread = data?.notifications.find((item) => !item.read);
  const unreadToastKey = latestUnread ? `${latestUnread.id}:${latestUnread.type}` : '';

  useEffect(() => {
    if (unreadToastKey) {
      const [, type] = unreadToastKey.split(':');
      setToast(`${type.replace('_NEW', '').toLowerCase()} submission received`);
    }
  }, [unreadToastKey]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(''), 4200);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedSearch(search), 250);
    return () => window.clearTimeout(timeout);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, statusFilter, priorityFilter, readFilter, sortBy, pageSize, tab]);

  const records = useMemo(() => data?.local || [], [data]);
  const filtered = useMemo(() => {
    const term = debouncedSearch.trim().toLowerCase();
    const result = records.filter((record) => {
      const typeMatches = tab === 'contact' ? record.type === 'contact'
        : tab === 'quote' ? record.type === 'quote'
        : tab === 'careers' ? record.type === 'careers'
        : tab === 'leads' ? record.type !== 'careers'
        : tab === 'follow-ups' ? (record.followUps?.length || 0) > 0
        : true;
      const statusMatches = statusFilter === 'All' || (record.status || 'New') === statusFilter;
      const priorityMatches = priorityFilter === 'All' || (record.priority || 'Normal') === priorityFilter;
      const searchable = Object.values(record.data).join(' ').toLowerCase();
      return typeMatches && statusMatches && priorityMatches && (!term || searchable.includes(term) || record.id.toLowerCase().includes(term));
    });
    return [...result].sort((a, b) => {
      if (sortBy === 'Oldest') return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      if (sortBy === 'Name A-Z') return (a.data['Full Name'] || '').localeCompare(b.data['Full Name'] || '');
      if (sortBy === 'Name Z-A') return (b.data['Full Name'] || '').localeCompare(a.data['Full Name'] || '');
      if (sortBy === 'Priority') {
        const rank: Record<string, number> = { Urgent: 0, High: 1, Normal: 2, Low: 3 };
        return (rank[a.priority || 'Normal'] ?? 4) - (rank[b.priority || 'Normal'] ?? 4);
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [records, tab, debouncedSearch, statusFilter, priorityFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
  const notificationsFiltered = (data?.notifications || []).filter((item) => {
    const term = debouncedSearch.toLowerCase();
    const searchable = `${item.type} ${item.data['Full Name'] || ''} ${item.createdAt}`.toLowerCase();
    const readMatches = readFilter === 'All' || (readFilter === 'Read' ? item.read : !item.read);
    return readMatches && (!term || searchable.includes(term));
  });
  const notificationPages = Math.max(1, Math.ceil(notificationsFiltered.length / pageSize));
  const notificationPage = Math.min(page, notificationPages);
  const paginatedNotifications = notificationsFiltered.slice((notificationPage - 1) * pageSize, notificationPage * pageSize);

  async function markAllRead() {
    await fetch('/api/admin/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'mark-all-read' }),
    });
    await load();
  }

  async function openRecord(record: Submission) {
    setSelected(record);
    if (!record.read) {
      await fetch('/api/admin/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: record.id, read: true }),
      });
    }
  }

  async function patchRecord(body: Record<string, unknown>) {
    if (!selected) return;
    const response = await fetch(`/api/admin/submissions/${encodeURIComponent(selected.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || 'Unable to update record.');
    setSelected(result.record);
    await load();
  }

  async function deleteRecord(record: Submission) {
    if (!window.confirm('Permanently delete this record? This cannot be undone.')) return;
    await fetch(`/api/admin/submissions/${encodeURIComponent(record.id)}`, { method: 'DELETE' });
    setSelected(null);
    await load();
  }

  function exportCsv() {
    if (!filtered.length) return;
    const headers = Array.from(new Set(filtered.flatMap((record) => Object.keys(record.data))));
    const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const csv = [
      ['Type', 'Status', 'Priority', 'Record ID', ...headers].join(','),
      ...filtered.map((record) => [
        record.type,
        record.status || 'New',
        record.priority || 'Normal',
        record.id,
        ...headers.map((header) => escape(record.data[header] || '')),
      ].join(',')),
    ].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'crm-export.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  const overdue = records.flatMap((record) =>
    (record.followUps || [])
      .filter((followUp) => !followUp.completed && new Date(followUp.dueAt).getTime() < Date.now())
      .map((followUp) => ({ record, followUp })),
  );
  const today = records.flatMap((record) =>
    (record.followUps || [])
      .filter((followUp) => !followUp.completed && new Date(followUp.dueAt).toDateString() === new Date().toDateString())
      .map((followUp) => ({ record, followUp })),
  );

  return (
    <main className="min-h-screen px-3 py-3 sm:px-5 sm:py-5">
      {toast && <div className="fixed right-5 top-5 z-50 rounded-xl border border-cyan-300/30 bg-slate-950 px-5 py-3 text-sm text-white shadow-2xl">{toast}</div>}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-[70] bg-slate-950/70 lg:hidden" onMouseDown={(event) => { if (event.target === event.currentTarget) setMobileNavOpen(false); }}>
          <aside className="h-full w-[min(320px,85vw)] overflow-y-auto bg-[var(--panel-strong)] p-4 shadow-2xl">
            <div className="flex items-center justify-between px-2"><p className="text-xs font-bold uppercase tracking-[0.22em] text-[var(--link)]">A&amp;M FutureTech</p><button type="button" aria-label="Close navigation" className="secondary-btn !min-h-0 px-3" onClick={() => setMobileNavOpen(false)}><X size={18} /></button></div>
            <nav className="mt-6 space-y-1">
              {tabs.map(([id, label, Icon]) => (
                <button key={id} type="button" onClick={() => { setTab(id); setMobileNavOpen(false); }} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm ${tab === id ? 'bg-blue-500/20 text-[var(--link)]' : 'text-[var(--text-soft)]'}`}><Icon size={18} /> {label}</button>
              ))}
            </nav>
            <button type="button" className="secondary-btn mt-6 w-full" onClick={async () => { await fetch('/api/admin/logout', { method: 'POST' }); window.location.href = '/admin/login'; }}>Sign out</button>
          </aside>
        </div>
      )}
      <div className="mx-auto flex max-w-[1500px] gap-5">
        <aside className="card-panel sticky top-5 hidden h-[calc(100vh-40px)] w-64 shrink-0 p-4 lg:block">
          <p className="px-3 text-xs font-bold uppercase tracking-[0.22em] text-[var(--link)]">A&amp;M FutureTech</p>
          <nav className="mt-6 space-y-1">
            {tabs.map(([id, label, Icon]) => (
              <button key={id} type="button" onClick={() => setTab(id)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm ${tab === id ? 'bg-blue-500/20 text-[var(--link)]' : 'text-[var(--text-soft)] hover:bg-white/5'}`}>
                <Icon size={18} /> {label}
                {id === 'notifications' && (data?.unread || 0) > 0 && <span className="ml-auto rounded-full bg-cyan-400 px-2 py-0.5 text-xs font-bold text-slate-950">{data?.unread}</span>}
              </button>
            ))}
          </nav>
          <button type="button" className="secondary-btn mt-auto w-full" onClick={async () => { await fetch('/api/admin/logout', { method: 'POST' }); window.location.href = '/admin/login'; }}>Sign out</button>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="card-panel flex items-center justify-between gap-3 p-4">
            <div>
              <div className="flex items-center gap-2"><button type="button" aria-label="Open navigation" className="secondary-btn !min-h-0 px-3 lg:hidden" onClick={() => setMobileNavOpen(true)}><Menu size={18} /></button><p className="badge hidden sm:inline-flex">Operations</p></div>
              <h1 className="mt-2 text-xl font-black sm:text-3xl">Admin CRM</h1>
            </div>
            <div className="flex gap-2">
              <ThemeToggle />
              <button type="button" className="secondary-btn !min-h-0 px-3" onClick={markAllRead} title="Mark all notifications read"><Bell size={17} /><span className="hidden sm:inline">Mark read</span></button>
            </div>
          </header>

          {tab === 'overview' && (
            <section className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: 'All Leads', count: records.filter((record) => record.type !== 'careers').length, icon: Users },
                { label: 'New Leads', count: records.filter((record) => record.type !== 'careers' && (record.status || 'New') === 'New').length, icon: Mail },
                { label: "Today's Follow-ups", count: today.length, icon: CalendarClock },
                { label: 'Overdue', count: overdue.length, icon: Bell },
              ].map((metric) => {
                const MetricIcon = metric.icon;
                return (
                  <div key={metric.label} className="card-panel p-5">
                    <MetricIcon size={20} className="text-[var(--link)]" />
                    <p className="mt-4 text-3xl font-black">{metric.count}</p>
                    <p className="text-sm text-[var(--text-soft)]">{metric.label}</p>
                  </div>
                );
              })}
            </section>
          )}

          {tab === 'notifications' && (
            <section className="card-panel mt-5 p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><h2 className="text-xl font-bold">Notifications</h2><div className="flex gap-2"><div className="relative"><Search size={16} className="absolute left-3 top-3 text-[var(--text-soft)]" /><input aria-label="Search notifications" className="rounded-xl border border-[var(--border)] bg-[var(--input-bg)] py-2 pl-9 pr-3 text-sm" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search notifications" /></div><select aria-label="Notification read status" className="rounded-xl border border-[var(--border)] bg-[var(--input-bg)] px-3 text-sm" value={readFilter} onChange={(event) => setReadFilter(event.target.value)}><option>All</option><option>Unread</option><option>Read</option></select></div></div>
              <div className="mt-4 space-y-3">
                {paginatedNotifications.map((item) => (
                  <button key={item.id} type="button" onClick={() => {
                    const record = records.find((entry) => entry.id === item.id);
                    if (record) void openRecord(record);
                  }} className={`w-full rounded-xl border p-4 text-left ${item.read ? 'border-[var(--border)]' : 'border-cyan-300/40 bg-cyan-400/5'}`}>
                    <p className="text-xs uppercase tracking-[0.16em] text-[var(--link)]">{item.type} {!item.read && '· new'}</p>
                    <p className="mt-2 font-semibold">{item.data['Full Name'] || 'Submission'}</p>
                    <p className="text-sm text-[var(--text-soft)]">{new Date(item.createdAt).toLocaleString()}</p>
                  </button>
                ))}
                {!paginatedNotifications.length && <p className="py-10 text-center text-[var(--text-soft)]">No notifications match this view.</p>}
              </div>
              {notificationsFiltered.length > 0 && (
                <div className="mt-5 flex flex-col gap-3 border-t border-[var(--border)] pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-[var(--text-soft)]">Showing {(notificationPage - 1) * pageSize + 1}–{Math.min(notificationPage * pageSize, notificationsFiltered.length)} of {notificationsFiltered.length} notifications</p>
                  <div className="flex items-center gap-2"><select aria-label="Notification page size" className="rounded-lg border border-[var(--border)] bg-[var(--input-bg)] px-2 py-2 text-xs" value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))}>{[10,20,50].map((size) => <option key={size} value={size}>{size} / page</option>)}</select><button type="button" aria-label="Previous notification page" disabled={notificationPage === 1} className="secondary-btn !min-h-0 px-3 disabled:opacity-40" onClick={() => setPage((current) => Math.max(1, current - 1))}><ChevronLeft size={16} /></button><span className="text-xs">Page {notificationPage} of {notificationPages}</span><button type="button" aria-label="Next notification page" disabled={notificationPage === notificationPages} className="secondary-btn !min-h-0 px-3 disabled:opacity-40" onClick={() => setPage((current) => Math.min(notificationPages, current + 1))}><ChevronRight size={16} /></button></div>
                </div>
              )}
            </section>
          )}

          {tab === 'blogs' && (
            <section className="card-panel mt-5 p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><h2 className="text-xl font-bold">Blog Management</h2><div className="relative"><Search size={16} className="absolute left-3 top-3 text-[var(--text-soft)]" /><input aria-label="Search blogs" className="rounded-xl border border-[var(--border)] bg-[var(--input-bg)] py-2 pl-9 pr-3 text-sm" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search title or category" /></div></div>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {(data?.blogs || []).filter((blog) => `${blog.title} ${blog.category}`.toLowerCase().includes(debouncedSearch.toLowerCase())).slice((safePage - 1) * pageSize, safePage * pageSize).map((blog) => (
                  <article key={blog.slug} className="rounded-xl border border-[var(--border)] p-4"><p className="font-semibold">{blog.title}</p><p className="mt-1 text-xs text-[var(--text-soft)]">{blog.category} · /{blog.slug}</p></article>
                ))}
              </div>
              {!(data?.blogs || []).length && <p className="py-10 text-center text-[var(--text-soft)]">No published blogs available.</p>}
            </section>
          )}

          {tab === 'analytics' && (
            <section className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                ['Contact enquiries', records.filter((record) => record.type === 'contact').length],
                ['Quote requests', records.filter((record) => record.type === 'quote').length],
                ['Career applications', records.filter((record) => record.type === 'careers').length],
                ['Pending follow-ups', records.reduce((total, record) => total + (record.followUps || []).filter((followUp) => !followUp.completed).length, 0)],
              ].map(([label, count]) => <div key={String(label)} className="card-panel p-5"><p className="text-3xl font-black">{count}</p><p className="mt-2 text-sm text-[var(--text-soft)]">{label}</p></div>)}
            </section>
          )}

          {tab === 'settings' && (
            <section className="card-panel mt-5 p-5">
              <h2 className="text-xl font-bold">Settings</h2>
              <div className="mt-5 grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-[var(--border)] p-4"><p className="font-semibold">Admin authentication</p><p className="mt-1 text-sm text-[var(--text-soft)]">Protected by the server-side session cookie.</p></div><div className="rounded-xl border border-[var(--border)] p-4"><p className="font-semibold">Google Sheets</p><p className="mt-1 text-sm text-[var(--text-soft)]">The existing webhook remains the primary record source.</p></div></div>
            </section>
          )}

          {['overview', 'contact', 'quote', 'careers', 'follow-ups', 'leads', 'notifications'].includes(tab) && tab !== 'notifications' && (
            <section className="card-panel mt-5 overflow-hidden p-4 sm:p-6">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(220px,1fr)_150px_130px_150px_auto]">
                <div className="relative flex-1">
                  <Search size={16} className="absolute left-3 top-3 text-[var(--text-soft)]" />
                  <input className="w-full rounded-xl border border-[var(--border)] bg-[var(--input-bg)] py-2 pl-10 pr-9 text-sm" placeholder="Search name, email, phone, company or ID" value={search} onChange={(event) => setSearch(event.target.value)} />
                  {search && <button type="button" aria-label="Clear search" className="absolute right-2 top-2 text-[var(--text-soft)]" onClick={() => setSearch('')}><X size={16} /></button>}
                </div>
                <select className="rounded-xl border border-[var(--border)] bg-[var(--input-bg)] px-3 py-2 text-sm" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                  {['All', 'New', 'Contacted', 'Under Review', 'Shortlisted', 'Proposal Sent', 'Won', 'Lost', 'On Hold'].map((status) => <option key={status}>{status}</option>)}
                </select>
                <select aria-label="Priority filter" className="rounded-xl border border-[var(--border)] bg-[var(--input-bg)] px-3 py-2 text-sm" value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)}>
                  {['All', 'Low', 'Normal', 'High', 'Urgent'].map((priority) => <option key={priority}>{priority}</option>)}
                </select>
                <select aria-label="Sort records" className="rounded-xl border border-[var(--border)] bg-[var(--input-bg)] px-3 py-2 text-sm" value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
                  {['Newest', 'Oldest', 'Name A-Z', 'Name Z-A', 'Priority'].map((sort) => <option key={sort}>{sort}</option>)}
                </select>
                <button type="button" className="secondary-btn !min-h-0" onClick={exportCsv}><Download size={16} /> CSV</button>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-soft)]">
                <span>{filtered.length} matching records</span>
                <button type="button" onClick={() => { setSearch(''); setStatusFilter('All'); setPriorityFilter('All'); setSortBy('Newest'); }} className="text-[var(--link)]">Reset filters</button>
              </div>
              <div className="mt-5 hidden overflow-x-auto md:block">
                <table className="min-w-full text-left text-sm">
                  <thead className="sticky top-0 z-10 bg-[var(--panel-strong)]"><tr>{['Name', 'Type', 'Status', 'Priority', 'Submitted', ''].map((header) => <th key={header} className="border-b border-[var(--border)] px-3 py-3">{header}</th>)}</tr></thead>
                  <tbody>
                    {paginated.map((record) => (
                      <tr key={record.id} className="hover:bg-white/[0.03]">
                        <td className="border-b border-[var(--border)] px-3 py-3"><button type="button" className="font-semibold text-[var(--link)]" onClick={() => void openRecord(record)}>{record.data['Full Name'] || 'Unnamed'}</button><p className="text-xs text-[var(--text-soft)]">{record.data.Email || record.data['Work Email'] || ''}</p></td>
                        <td className="border-b border-[var(--border)] px-3 py-3">{record.type}</td>
                        <td className="border-b border-[var(--border)] px-3 py-3">{record.status || 'New'}</td>
                        <td className="border-b border-[var(--border)] px-3 py-3">{record.priority || 'Normal'}</td>
                        <td className="border-b border-[var(--border)] px-3 py-3">{new Date(record.createdAt).toLocaleString()}</td>
                        <td className="border-b border-[var(--border)] px-3 py-3"><button type="button" className="text-red-400" onClick={() => void deleteRecord(record)} title="Delete"><Trash2 size={16} /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!filtered.length && <p className="py-10 text-center text-[var(--text-soft)]">No records match this view.</p>}
              </div>
              <div className="mt-4 space-y-3 md:hidden">
                {paginated.map((record) => (
                  <article key={record.id} className="rounded-xl border border-[var(--border)] p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0"><p className="truncate font-semibold">{record.data['Full Name'] || 'Unnamed'}</p><p className="truncate text-xs text-[var(--text-soft)]">{record.data.Email || record.data['Work Email'] || ''}</p></div>
                      <span className="shrink-0 rounded-full bg-cyan-400/10 px-2 py-1 text-xs text-[var(--link)]">{record.status || 'New'}</span>
                    </div>
                    <p className="mt-3 text-xs text-[var(--text-soft)]">{record.type} · {record.priority || 'Normal'} · {new Date(record.createdAt).toLocaleString()}</p>
                    <div className="mt-4 flex gap-2"><button type="button" className="secondary-btn flex-1 !min-h-0" onClick={() => void openRecord(record)}>View details</button><button type="button" aria-label="Delete record" className="secondary-btn !min-h-0 px-3 text-red-400" onClick={() => void deleteRecord(record)}><Trash2 size={16} /></button></div>
                  </article>
                ))}
                {!filtered.length && <p className="py-10 text-center text-[var(--text-soft)]">No records match this view.</p>}
              </div>
              {filtered.length > 0 && (
                <div className="mt-5 flex flex-col gap-3 border-t border-[var(--border)] pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-[var(--text-soft)]">Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filtered.length)} of {filtered.length} records</p>
                  <div className="flex items-center gap-2">
                    <select aria-label="Page size" className="rounded-lg border border-[var(--border)] bg-[var(--input-bg)] px-2 py-2 text-xs" value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))}>{[10, 20, 50].map((size) => <option key={size} value={size}>{size} / page</option>)}</select>
                    <button type="button" aria-label="Previous page" disabled={safePage === 1} className="secondary-btn !min-h-0 px-3 disabled:opacity-40" onClick={() => setPage((current) => Math.max(1, current - 1))}><ChevronLeft size={16} /></button>
                    <span className="text-xs">Page {safePage} of {totalPages}</span>
                    <button type="button" aria-label="Next page" disabled={safePage === totalPages} className="secondary-btn !min-h-0 px-3 disabled:opacity-40" onClick={() => setPage((current) => Math.min(totalPages, current + 1))}><ChevronRight size={16} /></button>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {selected && (
        <div className="fixed inset-0 z-[60] flex justify-end bg-slate-950/70" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
          <aside className="h-full w-full max-w-xl overflow-y-auto bg-[var(--panel-strong)] p-5 shadow-2xl sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div><p className="badge">{selected.type}</p><h2 className="mt-3 text-2xl font-black">{selected.data['Full Name'] || 'Record details'}</h2><p className="text-sm text-[var(--text-soft)]">{selected.id}</p></div>
              <button type="button" className="secondary-btn !min-h-0 px-3" onClick={() => setSelected(null)}>Close</button>
            </div>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <label className="text-sm">Status<select className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--input-bg)] p-2" value={selected.status || 'New'} onChange={(event) => void patchRecord({ status: event.target.value }).catch((error) => setToast(error.message))}><option>New</option><option>Contacted</option><option>Requirements Collected</option><option>Under Review</option><option>Shortlisted</option><option>Proposal Sent</option><option>Negotiation</option><option>Won</option><option>Selected</option><option>Rejected</option><option>On Hold</option><option>Lost</option></select></label>
              <label className="text-sm">Priority<select className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--input-bg)] p-2" value={selected.priority || 'Normal'} onChange={(event) => void patchRecord({ priority: event.target.value }).catch((error) => setToast(error.message))}><option>Low</option><option>Normal</option><option>High</option><option>Urgent</option></select></label>
            </div>
            <section className="mt-6"><h3 className="font-bold">Form information</h3><dl className="mt-3 grid gap-3">{Object.entries(selected.data).map(([key, value]) => <div key={key} className="rounded-xl border border-[var(--border)] p-3"><dt className="text-xs uppercase tracking-wide text-[var(--text-soft)]">{key}</dt><dd className="mt-1 whitespace-pre-wrap break-words text-sm">{value}</dd></div>)}</dl></section>
            <section className="mt-6"><h3 className="font-bold">Internal notes</h3><textarea id="new-note" className="mt-3 w-full rounded-xl border border-[var(--border)] bg-[var(--input-bg)] p-3 text-sm" rows={3} placeholder="Add a private note" /><button type="button" className="primary-btn mt-2" onClick={() => { const input = document.getElementById('new-note') as HTMLTextAreaElement; if (input.value.trim()) void patchRecord({ action: 'note', text: input.value }).catch((error) => setToast(error.message)); }}>Add note</button><div className="mt-3 space-y-2">{(selected.notes || []).map((note) => <div key={note.id} className="rounded-xl border border-[var(--border)] p-3 text-sm">{note.text}<p className="mt-1 text-xs text-[var(--text-soft)]">{new Date(note.createdAt).toLocaleString()}</p></div>)}</div></section>
            <section className="mt-6"><h3 className="font-bold">Follow-up</h3><div className="mt-3 grid gap-2 sm:grid-cols-2"><input id="follow-date" type="datetime-local" className="rounded-xl border border-[var(--border)] bg-[var(--input-bg)] p-3 text-sm" /><input id="follow-note" className="rounded-xl border border-[var(--border)] bg-[var(--input-bg)] p-3 text-sm" placeholder="Follow-up note" /></div><button type="button" className="secondary-btn mt-2" onClick={() => { const date = document.getElementById('follow-date') as HTMLInputElement; const note = document.getElementById('follow-note') as HTMLInputElement; if (date.value) void patchRecord({ action: 'follow-up', dueAt: new Date(date.value).toISOString(), note: note.value }).catch((error) => setToast(error.message)); }}>Schedule</button><div className="mt-3 space-y-2">{(selected.followUps || []).map((followUp) => <div key={followUp.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] p-3 text-sm"><div><p>{followUp.note || 'Follow-up'}</p><p className="text-xs text-[var(--text-soft)]">{new Date(followUp.dueAt).toLocaleString()}</p></div>{!followUp.completed && <button type="button" className="secondary-btn !min-h-0 px-3" onClick={() => void patchRecord({ action: 'complete-follow-up', followUpId: followUp.id }).catch((error) => setToast(error.message))}>Complete</button>}</div>)}</div></section>
            <section className="mt-6"><h3 className="font-bold">Activity timeline</h3><div className="mt-3 space-y-3">{(selected.activities || []).map((activity) => <div key={activity.id} className="border-l border-cyan-400/40 pl-4"><p className="text-sm font-semibold">{activity.action}</p><p className="text-xs text-[var(--text-soft)]">{activity.details} · {new Date(activity.createdAt).toLocaleString()}</p></div>)}</div></section>
            <button type="button" className="mt-8 text-sm text-red-400" onClick={() => void deleteRecord(selected)}>Delete record permanently</button>
          </aside>
        </div>
      )}
    </main>
  );
}
