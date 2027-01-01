import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  RefreshCw,
  Search,
} from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { UserAvatar } from '../../components/UserAvatar';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { apiFetch } from '../../services/apiClient';
import { formatInr } from '../../utils/membershipBilling';
import { ADMIN_NAV_ITEMS } from './AdminDashboardPage';

type DetailCategory =
  | 'students'
  | 'cabins'
  | 'bookings'
  | 'payments'
  | 'deposits'
  | 'refunds'
  | 'memberships';

interface DetailResponse {
  success: boolean;
  metric: string;
  title: string;
  subtitle: string;
  category: DetailCategory;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  summary: Array<{ label: string; value: string | number }>;
  rows: Array<Record<string, unknown>>;
}

interface HallOption {
  id: string;
  code: string;
  name: string;
}

function formatIstDateTime(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}

function formatCountdownShort(expiresAtIso: unknown): string {
  if (typeof expiresAtIso !== 'string' || !expiresAtIso) return '—';
  const diffMs = new Date(expiresAtIso).getTime() - Date.now();
  if (diffMs <= 0) return 'Expired';
  const mins = Math.floor(diffMs / 60000);
  const hrs = Math.floor(mins / 60);
  return hrs > 0 ? `${hrs}h ${mins % 60}m left` : `${mins}m left`;
}

function StatusPill({ value }: { value: string }) {
  const v = value.toUpperCase();
  let cls = 'bg-[#F1F5F9] text-[#475569]';
  if (
    ['ACTIVE', 'CONFIRMED', 'VERIFIED', 'AVAILABLE', 'COLLECTED', 'COMPLETED'].includes(
      v,
    )
  ) {
    cls = 'bg-[#ECFDF5] text-[#047857]';
  } else if (
    ['EXPIRING_SOON', 'TEMP_RESERVED', 'CHECKOUT_HOLD', 'PROOF_SUBMITTED', 'UNDER_VERIFICATION', 'PARTIALLY_PAID', 'UPCOMING', 'UPCOMING_CONFIRMED'].includes(
      v,
    )
  ) {
    cls = 'bg-[#FFF7ED] text-[#C2410C]';
  } else if (['REJECTED', 'CANCELLED', 'EXPIRED', 'INACTIVE', 'BLOCKED'].includes(v)) {
    cls = 'bg-[#FEF2F2] text-[#B91C1C]';
  } else if (v === 'EXEMPTED') {
    cls = 'bg-[#EEF2FF] text-[#3730A3]';
  }
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${cls}`}
    >
      {value.replace(/_/g, ' ')}
    </span>
  );
}

export default function AdminDashboardDetailPage() {
  const { metric = 'registered-students' } = useParams<{ metric: string }>();
  const [searchParams] = useSearchParams();

  const [data, setData] = useState<DetailResponse | null>(null);
  const [halls, setHalls] = useState<HallOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [hallId, setHallId] = useState(searchParams.get('hallId') || '');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const datePreset = searchParams.get('datePreset') || 'this_month';
  const from = searchParams.get('from') || '';
  const to = searchParams.get('to') || '';
  const month = searchParams.get('month') || '';
  const planName = searchParams.get('planName') || '';

  const buildQueryString = useCallback(
    (includePaging = true) => {
      const p = new URLSearchParams();
      if (search.trim()) p.set('search', search.trim());
      if (hallId) p.set('hallId', hallId);
      if (datePreset) p.set('datePreset', datePreset);
      if (from) p.set('from', from);
      if (to) p.set('to', to);
      if (month) p.set('month', month);
      if (planName) p.set('planName', planName);
      p.set('sortDir', sortDir);
      if (includePaging) {
        p.set('page', String(page));
        p.set('limit', '25');
      }
      return p.toString();
    },
    [search, hallId, datePreset, from, to, month, planName, sortDir, page],
  );

  const loadHalls = useCallback(async () => {
    try {
      const res = await apiFetch<{ success: boolean; halls: HallOption[] }>(
        '/api/admin/ops/halls',
        { cache: 'no-store' },
      );
      setHalls(res.halls ?? []);
    } catch {
      // non-fatal
    }
  }, []);

  const loadDetails = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<DetailResponse>(
        `/api/admin/ops/dashboard-details/${encodeURIComponent(metric)}?${buildQueryString(true)}`,
        { cache: 'no-store' },
      );
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load detailed records.',
      );
    } finally {
      setLoading(false);
    }
  }, [metric, buildQueryString]);

  useEffect(() => {
    void loadHalls();
  }, [loadHalls]);

  useEffect(() => {
    void loadDetails();
  }, [loadDetails]);

  const backToDashboardUrl = (() => {
    const p = new URLSearchParams();
    if (datePreset && datePreset !== 'this_month') p.set('datePreset', datePreset);
    if (from) p.set('from', from);
    if (to) p.set('to', to);
    const qs = p.toString();
    return qs ? `/admin/dashboard?${qs}` : '/admin/dashboard';
  })();

  const exportUrl = (format: 'xlsx' | 'pdf') =>
    `/api/admin/ops/dashboard-details/${encodeURIComponent(metric)}/export?format=${format}&${buildQueryString(false)}`;

  return (
    <DashboardLayout
      title={data?.title || 'Dashboard Details'}
      navItems={ADMIN_NAV_ITEMS}
    >
      <div className="space-y-5">
        {/* Top Bar: Back + Breadcrumb + Export */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to={backToDashboardUrl}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-white px-3.5 py-2 text-xs font-semibold text-[#29384C] hover:bg-[#F4F8FF]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Dashboard
            </Link>
            <nav aria-label="Breadcrumb" className="text-xs text-[#64748B]">
              <Link to={backToDashboardUrl} className="hover:text-[#477BC4]">
                Dashboard
              </Link>{' '}
              <span>/</span>{' '}
              <span className="font-semibold text-[#29384C]">
                {data?.title || metric}
              </span>
            </nav>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadDetails()}
              disabled={loading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-white px-3 py-2 text-xs font-semibold text-[#477BC4] hover:bg-[#F4F8FF] disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              Refresh
            </button>
            <a
              href={exportUrl('xlsx')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] px-3 py-2 text-xs font-semibold text-[#047857] hover:bg-[#D1FAE5]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Export Excel
            </a>
            <a
              href={exportUrl('pdf')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4E2F4] bg-[#F4F8FF] px-3 py-2 text-xs font-semibold text-[#477BC4] hover:bg-[#E4EDFA]"
            >
              <FileText className="h-3.5 w-3.5" />
              Download PDF
            </a>
          </div>
        </div>

        {/* Header + Summary */}
        <div className="rounded-[20px] border border-[#E3EAF2] bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-lg font-bold text-[#29384C]">
                {data?.title || 'Loading...'}
              </h1>
              <p className="mt-0.5 text-xs text-[#64748B]">
                {data?.subtitle || 'Retrieving records from Cloudflare D1...'}
              </p>
            </div>
            {data?.summary ? (
              <div className="flex flex-wrap gap-2">
                {data.summary.map((s) => (
                  <div
                    key={s.label}
                    className="rounded-xl border border-[#E3EAF2] bg-[#FAFBFD] px-3 py-1.5 text-xs"
                  >
                    <span className="text-[#64748B]">{s.label}: </span>
                    <span className="font-bold text-[#29384C]">{s.value}</span>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          {/* Search & Filters */}
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[#F1F5F9] pt-4">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by name, ID, cabin, booking, or reference..."
                className="w-full rounded-xl border border-[#E3EAF2] bg-[#FAFBFD] py-2 pr-3 pl-9 text-xs text-[#29384C] focus:border-[#477BC4] focus:bg-white focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter by hall"
              value={hallId}
              onChange={(e) => {
                setHallId(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-[#E3EAF2] bg-white px-3 py-2 text-xs font-medium text-[#29384C]"
            >
              <option value="">All Study Halls</option>
              {halls.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.code} — {h.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort order"
              value={sortDir}
              onChange={(e) => {
                setSortDir(e.target.value === 'asc' ? 'asc' : 'desc');
                setPage(1);
              }}
              className="rounded-xl border border-[#E3EAF2] bg-white px-3 py-2 text-xs font-medium text-[#29384C]"
            >
              <option value="desc">Newest / Descending</option>
              <option value="asc">Oldest / Ascending</option>
            </select>
          </div>
        </div>

        {/* Error State */}
        {error ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs text-[#991B1B]"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadDetails()}
              className="cursor-pointer rounded-xl border border-[#FCA5A5] bg-white px-3 py-1.5 font-semibold hover:bg-[#FEF2F2]"
            >
              Retry
            </button>
          </div>
        ) : null}

        {/* Data Table */}
        <div className="overflow-hidden rounded-[20px] border border-[#E3EAF2] bg-white shadow-xs">
          {loading ? (
            <div className="flex items-center justify-center py-16 text-xs text-[#64748B]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#477BC4]" />
              Loading records...
            </div>
          ) : !data || data.rows.length === 0 ? (
            <div className="py-16 text-center text-xs text-[#64748B]">
              No matching records found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="border-b border-[#E3EAF2] bg-[#FAFBFD] text-[11px] font-bold text-[#64748B] uppercase">
                  {data.category === 'students' ? (
                    <tr>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Gender</th>
                      <th className="px-4 py-3">Contact</th>
                      <th className="px-4 py-3">Registered</th>
                      <th className="px-4 py-3">Profile</th>
                      <th className="px-4 py-3">Hall &amp; Cabin</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  ) : metric === 'upcoming-seats' || metric === 'upcoming-confirmed-cabins' ? (
                    <tr>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Hall &amp; Cabin</th>
                      <th className="px-4 py-3">Plan &amp; Period</th>
                      <th className="px-4 py-3">Starts In</th>
                      <th className="px-4 py-3">Payment / Deposit</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  ) : data.category === 'cabins' || data.category === 'bookings' ? (
                    <tr>
                      <th className="px-4 py-3">Hall &amp; Cabin</th>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Time Slot</th>
                      <th className="px-4 py-3">Period</th>
                      <th className="px-4 py-3">Booking</th>
                      <th className="px-4 py-3">Payment / Deposit</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  ) : data.category === 'payments' ? (
                    <tr>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Ref / Receipt</th>
                      <th className="px-4 py-3">Breakdown</th>
                      <th className="px-4 py-3">Total</th>
                      <th className="px-4 py-3">Method &amp; Date</th>
                      <th className="px-4 py-3">Status / Verified By</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  ) : data.category === 'deposits' || data.category === 'refunds' ? (
                    <tr>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Booking</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Date &amp; Info</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  ) : (
                    <tr>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Hall &amp; Cabin</th>
                      <th className="px-4 py-3">Plan &amp; Period</th>
                      <th className="px-4 py-3">Remaining</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  )}
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {data.rows.map((row) => {
                    const id = String(row.id);

                    if (data.category === 'students') {
                      return (
                        <tr key={id} className="hover:bg-[#F4F8FF]/45">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <UserAvatar
                                src={
                                  typeof row.photoUrl === 'string'
                                    ? row.photoUrl
                                    : null
                                }
                                name={String(row.fullName)}
                                sizeClass="h-8 w-8 text-[11px]"
                              />
                              <div>
                                <p className="font-bold text-[#29384C]">
                                  {String(row.fullName)}
                                </p>
                                <p className="text-[11px] font-semibold text-[#477BC4]">
                                  {String(row.studentRegId)}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-[#29384C]">
                            {String(row.gender)}
                          </td>
                          <td className="px-4 py-3">
                            <p className="text-[#29384C]">
                              {String(row.mobileNumber)}
                            </p>
                            <p className="text-[11px] text-[#64748B]">
                              {String(row.email)}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-[#64748B]">
                            {formatIstDateTime(String(row.registeredAt))}
                          </td>
                          <td className="px-4 py-3 font-semibold text-[#29384C]">
                            {String(row.completionPercentage)}%
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#29384C]">
                              {String(row.allocatedHall)}
                            </p>
                            <p className="text-[11px] text-[#64748B]">
                              Cabin: {String(row.cabinNumber)}
                            </p>
                          </td>
                          <td className="px-4 py-3 space-y-1">
                            <div>
                              <StatusPill value={String(row.accountStatus)} />
                            </div>
                            <div className="text-[10px] text-[#64748B]">
                              Mem: {String(row.membershipStatus)}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Link
                              to={`/admin/students/${id}`}
                              className="inline-flex rounded-lg bg-[#F4F8FF] px-2.5 py-1.5 font-semibold text-[#477BC4] hover:bg-[#477BC4] hover:text-white"
                            >
                              View Profile
                            </Link>
                          </td>
                        </tr>
                      );
                    }

                    if (
                      metric === 'upcoming-seats' ||
                      metric === 'upcoming-confirmed-cabins'
                    ) {
                      const bookingId =
                        typeof row.bookingId === 'string'
                          ? row.bookingId
                          : null;
                      return (
                        <tr key={id} className="hover:bg-[#F4F8FF]/45">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <UserAvatar
                                src={
                                  typeof row.photoUrl === 'string'
                                    ? row.photoUrl
                                    : null
                                }
                                name={String(row.studentName)}
                                sizeClass="h-8 w-8 text-[11px]"
                              />
                              <div>
                                <p className="font-bold text-[#29384C]">
                                  {String(row.studentName)}
                                </p>
                                <p className="text-[11px] font-semibold text-[#477BC4]">
                                  {String(row.studentRegId)}
                                </p>
                                <p className="text-[10px] text-[#64748B]">
                                  {String(row.mobileNumber ?? '—')}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-bold text-[#29384C]">
                              Cabin {String(row.cabinNumber)}
                            </p>
                            <p className="text-[11px] text-[#64748B]">
                              {String(row.hallName)}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#29384C]">
                              {String(row.planName ?? '—')}
                            </p>
                            <p className="text-[11px] text-[#64748B]">
                              {String(row.startDate)} → {String(row.endDate)}
                            </p>
                          </td>
                          <td className="px-4 py-3 font-semibold text-[#7E22CE]">
                            {row.daysUntilStart != null
                              ? `${String(row.daysUntilStart)} ${Number(row.daysUntilStart) === 1 ? 'day' : 'days'}`
                              : '—'}
                          </td>
                          <td className="px-4 py-3 space-y-1">
                            <div>
                              <StatusPill value={String(row.paymentStatus)} />
                            </div>
                            <div className="text-[10px] text-[#64748B]">
                              Deposit: {String(row.depositStatus)}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex rounded-full bg-[#F3E8FF] px-2 py-0.5 text-[10px] font-bold text-[#7E22CE]">
                              Upcoming
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {bookingId ? (
                              <Link
                                to={`/admin/bookings/${bookingId}`}
                                className="inline-flex rounded-lg bg-[#F4F8FF] px-2.5 py-1.5 font-semibold text-[#477BC4] hover:bg-[#477BC4] hover:text-white"
                              >
                                View Details
                              </Link>
                            ) : null}
                          </td>
                        </tr>
                      );
                    }

                    if (
                      data.category === 'cabins' ||
                      data.category === 'bookings'
                    ) {
                      const bookingId =
                        typeof row.bookingId === 'string'
                          ? row.bookingId
                          : data.category === 'bookings'
                            ? id
                            : null;
                      return (
                        <tr key={id} className="hover:bg-[#F4F8FF]/45">
                          <td className="px-4 py-3">
                            <p className="font-bold text-[#29384C]">
                              {String(row.cabinNumber)}
                            </p>
                            <p className="text-[11px] text-[#64748B]">
                              {String(row.hallName)}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#29384C]">
                              {String(row.studentName)}
                            </p>
                            <p className="text-[11px] text-[#477BC4]">
                              {String(row.studentRegId)}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-[#29384C]">
                            {String(row.timeSlot)}
                          </td>
                          <td className="px-4 py-3 text-[#64748B]">
                            {String(row.startDate)} → {String(row.endDate)}
                          </td>
                          <td className="px-4 py-3 space-y-1">
                            <div>
                              <StatusPill
                                value={String(
                                  row.cabinStatus ?? row.bookingStatus,
                                )}
                              />
                            </div>
                            {row.expiresAt ? (
                              <p className="text-[10px] font-semibold text-[#D97706]">
                                {formatCountdownShort(row.expiresAt)}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 space-y-1">
                            <div>
                              <StatusPill value={String(row.paymentStatus)} />
                            </div>
                            <div className="text-[10px] text-[#64748B]">
                              Deposit: {String(row.depositStatus)}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {bookingId ? (
                              <Link
                                to={`/admin/bookings/${bookingId}`}
                                className="inline-flex rounded-lg bg-[#F4F8FF] px-2.5 py-1.5 font-semibold text-[#477BC4] hover:bg-[#477BC4] hover:text-white"
                              >
                                View Details
                              </Link>
                            ) : (
                              <Link
                                to={`/admin/halls?hallId=${String(row.hallId ?? '')}`}
                                className="inline-flex rounded-lg bg-[#F4F8FF] px-2.5 py-1.5 font-semibold text-[#477BC4] hover:bg-[#477BC4] hover:text-white"
                              >
                                View Hall
                              </Link>
                            )}
                          </td>
                        </tr>
                      );
                    }

                    if (data.category === 'payments') {
                      return (
                        <tr key={id} className="hover:bg-[#F4F8FF]/45">
                          <td className="px-4 py-3">
                            <p className="font-bold text-[#29384C]">
                              {String(row.studentName)}
                            </p>
                            <p className="text-[11px] font-semibold text-[#477BC4]">
                              {String(row.studentRegId)}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#29384C]">
                              {String(row.paymentReference)}
                            </p>
                            <p className="text-[11px] text-[#64748B]">
                              Receipt: {String(row.receiptNumber)}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-[11px] text-[#64748B]">
                            <p>Fee: {formatInr(Number(row.membershipFeePaise ?? 0))}</p>
                            <p>Extra: {formatInr(Number(row.extraChargesPaise ?? 0))}</p>
                            <p>Deposit: {formatInr(Number(row.depositPaise ?? 0))}</p>
                          </td>
                          <td className="px-4 py-3 font-bold text-[#29384C]">
                            {formatInr(Number(row.amountPaise ?? 0))}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#29384C]">
                              {String(row.method)}
                            </p>
                            <p className="text-[11px] text-[#64748B]">
                              {formatIstDateTime(String(row.paymentDate))}
                            </p>
                          </td>
                          <td className="px-4 py-3 space-y-1">
                            <div>
                              <StatusPill value={String(row.status)} />
                            </div>
                            <p className="text-[10px] text-[#64748B]">
                              By: {String(row.verifiedBy)}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex justify-end gap-1.5">
                              <Link
                                to={`/admin/payment-approvals/${id}`}
                                className="inline-flex rounded-lg bg-[#F4F8FF] px-2.5 py-1.5 font-semibold text-[#477BC4] hover:bg-[#477BC4] hover:text-white"
                              >
                                View
                              </Link>
                              {row.hasReceipt ? (
                                <a
                                  href={`/api/booking/payments/${id}/receipt`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#E3EAF2] bg-white px-2 py-1.5 font-semibold text-[#29384C] hover:bg-[#F4F8FF]"
                                >
                                  <Download className="h-3 w-3" />
                                  Receipt
                                </a>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    if (
                      data.category === 'deposits' ||
                      data.category === 'refunds'
                    ) {
                      return (
                        <tr key={id} className="hover:bg-[#F4F8FF]/45">
                          <td className="px-4 py-3">
                            <p className="font-bold text-[#29384C]">
                              {String(row.studentName)}
                            </p>
                            <p className="text-[11px] font-semibold text-[#477BC4]">
                              {String(row.studentRegId)}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#29384C]">
                              {String(row.bookingCode)}
                            </p>
                            {row.hallAndSeat ? (
                              <p className="text-[11px] text-[#64748B]">
                                {String(row.hallAndSeat)}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 font-bold text-[#29384C]">
                            {formatInr(Number(row.amountPaise ?? 0))}
                          </td>
                          <td className="px-4 py-3">
                            <StatusPill value={String(row.status)} />
                          </td>
                          <td className="px-4 py-3 text-[#64748B]">
                            <p>
                              {formatIstDateTime(
                                String(row.recordedAt ?? row.processedAt),
                              )}
                            </p>
                            <p className="text-[11px]">
                              {String(row.remarks ?? row.reference ?? '—')}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Link
                              to={`/admin/bookings/${String(row.bookingId)}`}
                              className="inline-flex rounded-lg bg-[#F4F8FF] px-2.5 py-1.5 font-semibold text-[#477BC4] hover:bg-[#477BC4] hover:text-white"
                            >
                              View Booking
                            </Link>
                          </td>
                        </tr>
                      );
                    }

                    // memberships
                    return (
                      <tr key={id} className="hover:bg-[#F4F8FF]/45">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <UserAvatar
                              src={
                                typeof row.photoUrl === 'string'
                                  ? row.photoUrl
                                  : null
                              }
                              name={String(row.studentName)}
                              sizeClass="h-8 w-8 text-[11px]"
                            />
                            <div>
                              <p className="font-bold text-[#29384C]">
                                {String(row.studentName)}
                              </p>
                              <p className="text-[11px] font-semibold text-[#477BC4]">
                                {String(row.studentRegId)}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#29384C]">
                            {String(row.hallName)}
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            Cabin {String(row.cabinNumber)}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#29384C]">
                            {String(row.planName)}
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            {String(row.startDate)} → {String(row.endDate)}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-semibold text-[#29384C]">
                          {String(row.remainingDays)} days
                        </td>
                        <td className="px-4 py-3 font-bold text-[#29384C]">
                          {formatInr(Number(row.membershipAmountPaise ?? 0))}
                        </td>
                        <td className="px-4 py-3 space-y-1">
                          <div>
                            <StatusPill value={String(row.status)} />
                          </div>
                          <p className="text-[10px] text-[#64748B]">
                            {String(row.renewalStatus)}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            to={`/admin/bookings/${String(row.bookingId)}`}
                            className="inline-flex rounded-lg bg-[#F4F8FF] px-2.5 py-1.5 font-semibold text-[#477BC4] hover:bg-[#477BC4] hover:text-white"
                          >
                            View Details
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {data && data.totalPages > 1 ? (
            <div className="flex items-center justify-between border-t border-[#E3EAF2] bg-[#FAFBFD] px-4 py-3 text-xs">
              <span className="text-[#64748B]">
                Page {data.page} of {data.totalPages} ({data.total} records)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E3EAF2] bg-white px-2.5 py-1 font-semibold text-[#29384C] disabled:opacity-50"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={page >= data.totalPages}
                  onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E3EAF2] bg-white px-2.5 py-1 font-semibold text-[#29384C] disabled:opacity-50"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </DashboardLayout>
  );
}
