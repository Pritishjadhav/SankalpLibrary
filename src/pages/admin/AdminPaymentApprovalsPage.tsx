import { useCallback, useEffect, useState } from 'react';
import { Eye, Loader2, Search, User } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { CustomSelect } from '../../components/CustomSelect';
import { useNotifications } from '../../context/NotificationContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { apiFetch } from '../../services/apiClient';
import { ADMIN_NAV_ITEMS } from './AdminDashboardPage';

interface ApprovalRow {
  id: string;
  amountPaise: number;
  method: string;
  status: string;
  transactionRef: string | null;
  cashReceiptNo: string | null;
  createdAt: string;
  user: {
    id: string;
    fullName: string;
    studentRegId: string | null;
    photoUrl: string | null;
  };
  booking: {
    id: string;
    bookingCode: string;
    hall: { id: string; code: string; name: string };
    seat: { seatNumber: string };
  };
}

interface SummaryData {
  totalRequests: number;
  pendingApprovals: number;
  approvedPayments: number;
  rejectedPayments: number;
  cashRequests: number;
  upiRequests: number;
}

export default function AdminPaymentApprovalsPage() {
  const { notifications } = useNotifications();
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab');
  const [tab, setTab] = useState<'pending' | 'approved' | 'rejected' | 'all'>(
    initialTab === 'approved' || initialTab === 'rejected' || initialTab === 'all'
      ? initialTab
      : 'pending',
  );
  const [search, setSearch] = useState('');
  const [hallId, setHallId] = useState('');
  const [method, setMethod] = useState(searchParams.get('method') ?? '');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [halls, setHalls] = useState<Array<{ id: string; name: string }>>([]);

  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [payments, setPayments] = useState<ApprovalRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void apiFetch<{ success: boolean; halls: Array<{ id: string; name: string }> }>(
      '/api/admin/ops/halls',
    )
      .then((res) => setHalls(res.halls))
      .catch(() => {});
  }, []);

  const loadApprovals = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ tab });
      if (search.trim()) qs.set('search', search.trim());
      if (hallId) qs.set('hallId', hallId);
      if (method) qs.set('method', method);
      if (fromDate) qs.set('from', fromDate);
      if (toDate) qs.set('to', toDate);

      const res = await apiFetch<{
        success: boolean;
        summary: SummaryData;
        payments: ApprovalRow[];
      }>(`/api/admin/ops/payment-approvals?${qs.toString()}`);
      setSummary(res.summary);
      setPayments(res.payments);
    } finally {
      setLoading(false);
    }
  }, [tab, search, hallId, method, fromDate, toDate]);

  useEffect(() => {
    void loadApprovals();
  }, [loadApprovals]);

  const latestNotifId = notifications[0]?.id;
  useEffect(() => {
    if (latestNotifId) void loadApprovals();
  }, [latestNotifId, loadApprovals]);

  return (
    <DashboardLayout title="Payment Approvals" navItems={ADMIN_NAV_ITEMS}>
      <div className="space-y-5">
        {/* 6 Summary Cards */}
        {summary ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-[16px] border border-[#E3EAF2] bg-white p-4">
              <p className="text-[11px] font-medium text-[#64748B]">
                Total Requests
              </p>
              <p className="mt-1 text-xl font-bold text-[#29384C]">
                {summary.totalRequests}
              </p>
            </div>
            <div className="rounded-[16px] border border-[#FDE68A] bg-[#FFFBEB] p-4">
              <p className="text-[11px] font-medium text-[#B45309]">
                Pending Approvals
              </p>
              <p className="mt-1 text-xl font-bold text-[#92400E]">
                {summary.pendingApprovals}
              </p>
            </div>
            <div className="rounded-[16px] border border-[#BBF7D0] bg-[#F2FBF6] p-4">
              <p className="text-[11px] font-medium text-[#1B5E3A]">Approved</p>
              <p className="mt-1 text-xl font-bold text-[#1B5E3A]">
                {summary.approvedPayments}
              </p>
            </div>
            <div className="rounded-[16px] border border-[#FECACA] bg-[#FFF1F2] p-4">
              <p className="text-[11px] font-medium text-[#9F1239]">Rejected</p>
              <p className="mt-1 text-xl font-bold text-[#9F1239]">
                {summary.rejectedPayments}
              </p>
            </div>
            <div className="rounded-[16px] border border-[#E3EAF2] bg-white p-4">
              <p className="text-[11px] font-medium text-[#64748B]">
                Cash Requests
              </p>
              <p className="mt-1 text-xl font-bold text-[#29384C]">
                {summary.cashRequests}
              </p>
            </div>
            <div className="rounded-[16px] border border-[#E3EAF2] bg-white p-4">
              <p className="text-[11px] font-medium text-[#64748B]">
                UPI Requests
              </p>
              <p className="mt-1 text-xl font-bold text-[#477BC4]">
                {summary.upiRequests}
              </p>
            </div>
          </div>
        ) : null}

        {/* Tabs */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['pending', 'Pending'],
              ['approved', 'Approved'],
              ['rejected', 'Rejected'],
              ['all', 'All Requests'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                tab === key
                  ? 'bg-[#477BC4] text-white'
                  : 'border border-[#E3EAF2] bg-white text-[#64748B] hover:bg-[#F4F8FF]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Search & Filters */}
        <div className="grid gap-3 rounded-[18px] border border-[#E3EAF2] bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student, ID, UTR, receipt..."
              className="w-full rounded-xl border border-[#E3EAF2] py-2 pr-3 pl-9 text-xs outline-none focus:border-[#477BC4]"
            />
          </div>
          <CustomSelect
            compact
            value={hallId}
            onChange={setHallId}
            options={[
              { value: '', label: 'All Halls' },
              ...halls.map((h) => ({ value: h.id, label: h.name })),
            ]}
          />
          <CustomSelect
            compact
            value={method}
            onChange={setMethod}
            options={[
              { value: '', label: 'All Methods' },
              { value: 'UPI_QR', label: 'UPI / QR' },
              { value: 'CASH', label: 'Cash' },
            ]}
          />
          <div className="flex gap-2">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              aria-label="From date"
              className="w-1/2 rounded-xl border border-[#E3EAF2] px-2 py-2 text-[11px]"
            />
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              aria-label="To date"
              className="w-1/2 rounded-xl border border-[#E3EAF2] px-2 py-2 text-[11px]"
            />
          </div>
        </div>

        {/* Payment Approval Table */}
        <div className="rounded-[20px] border border-[#E3EAF2] bg-white p-5 shadow-xs">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-xs text-[#64748B]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#477BC4]" />
              Loading payment requests...
            </div>
          ) : payments.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#64748B]">
              No payment requests found for the selected filter.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E3EAF2] text-[#64748B]">
                    <th className="py-2.5 pr-3 font-semibold">Photo</th>
                    <th className="py-2.5 pr-3 font-semibold">Student Name</th>
                    <th className="py-2.5 pr-3 font-semibold">Student ID</th>
                    <th className="py-2.5 pr-3 font-semibold">Hall</th>
                    <th className="py-2.5 pr-3 font-semibold">Cabin</th>
                    <th className="py-2.5 pr-3 font-semibold">Method</th>
                    <th className="py-2.5 pr-3 font-semibold">Amount</th>
                    <th className="py-2.5 pr-3 font-semibold">Submitted</th>
                    <th className="py-2.5 pr-3 font-semibold">Status</th>
                    <th className="py-2.5 font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3EAF2]">
                  {payments.map((p) => {
                    const isApproved = p.status === 'VERIFIED';
                    const isRejected = p.status === 'REJECTED';
                    return (
                      <tr key={p.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-2.5 pr-3">
                          {p.user.photoUrl ? (
                            <img
                              src={p.user.photoUrl}
                              alt={p.user.fullName}
                              className="h-8 w-8 rounded-full border border-[#E3EAF2] object-cover"
                            />
                          ) : (
                            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E3EAF2] bg-[#F4F8FF] text-[#477BC4]">
                              <User className="h-4 w-4" />
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-[#29384C]">
                          {p.user.fullName}
                        </td>
                        <td className="py-2.5 pr-3 font-medium text-[#477BC4]">
                          {p.user.studentRegId || '-'}
                        </td>
                        <td className="py-2.5 pr-3 text-[#29384C]">
                          {p.booking.hall.code}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-[#29384C]">
                          {p.booking.seat.seatNumber}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className="rounded-md bg-[#F4F8FF] px-2 py-0.5 font-semibold text-[#29384C]">
                            {p.method === 'CASH' ? 'Cash' : 'UPI / QR'}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 font-bold text-[#29384C]">
                          ₹{(p.amountPaise / 100).toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 pr-3 text-[#64748B]">
                          {p.createdAt.slice(0, 10)}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                              isApproved
                                ? 'bg-[#DCFCE7] text-[#166534]'
                                : isRejected
                                  ? 'bg-[#FEE2E2] text-[#991B1B]'
                                  : 'bg-[#FEF3C7] text-[#92400E]'
                            }`}
                          >
                            {isApproved
                              ? 'Approved'
                              : isRejected
                                ? 'Rejected'
                                : 'Pending Verification'}
                          </span>
                        </td>
                        <td className="py-2.5">
                          <Link
                            to={`/admin/payment-approvals/${p.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E3EAF2] bg-[#F4F8FF] px-2.5 py-1.5 text-[11px] font-semibold text-[#477BC4] hover:bg-[#E4EDFA]"
                          >
                            <Eye className="h-3.5 w-3.5" />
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
        </div>
      </div>
    </DashboardLayout>
  );
}
