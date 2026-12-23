import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Download, Loader2 } from 'lucide-react';
import { CustomSelect } from '../../components/CustomSelect';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { apiFetch } from '../../services/apiClient';
import { ADMIN_NAV_ITEMS } from './AdminDashboardPage';

interface ReportData {
  range: string;
  totalRevenueCollectedPaise: number;
  membershipRevenuePaise: number;
  heldDepositsPaise: number;
  refundedDepositsPaise: number;
  processedRefundsPaise: number;
  totalBookings: number;
  confirmedBookings: number;
  cancelledBookings: number;
  hallBreakdown: Array<{
    hallId: string;
    hallName: string;
    hallCode: string;
    totalCapacity: number;
    bookingsCount: number;
    confirmedCount: number;
    revenuePaise: number;
  }>;
}

function fmtInr(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN')}`;
}

export default function AdminReportsPage() {
  const [range, setRange] = useState('month');
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ success: boolean; report: ReportData }>(
        `/api/admin/ops/reports?range=${range}`,
      );
      setReport(res.report);
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  return (
    <DashboardLayout title="Reports & Analytics" navItems={ADMIN_NAV_ITEMS}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-[#E3EAF2] bg-white p-4 shadow-xs">
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-[#29384C]">
              Date Range:
            </span>
            <div className="w-44">
              <CustomSelect
                compact
                value={range}
                onChange={setRange}
                options={[
                  { value: 'today', label: 'Today' },
                  { value: 'week', label: 'Last 7 Days' },
                  { value: 'month', label: 'This Month' },
                  { value: 'year', label: 'This Year' },
                  { value: 'all', label: 'All Time' },
                ]}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href="/api/admin/ops/reports/export?format=csv&type=bookings"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-[#F4F8FF] px-3 py-2 text-xs font-semibold text-[#477BC4]"
            >
              <Download className="h-3.5 w-3.5" />
              Bookings CSV
            </a>
            <a
              href="/api/admin/ops/reports/export?format=xlsx&type=payments"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-[#F4F8FF] px-3 py-2 text-xs font-semibold text-[#477BC4]"
            >
              <Download className="h-3.5 w-3.5" />
              Payments Excel
            </a>
            <a
              href="/api/admin/ops/reports/export?format=pdf&type=memberships"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#477BC4] px-3 py-2 text-xs font-semibold text-white"
            >
              <Download className="h-3.5 w-3.5" />
              Memberships PDF
            </a>
          </div>
        </div>

        {loading || !report ? (
          <div className="flex items-center justify-center py-12 text-xs text-[#64748B]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#477BC4]" />
            Generating analytics...
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-[18px] border border-[#E3EAF2] bg-white p-5 shadow-xs">
                <p className="text-xs font-medium text-[#64748B]">
                  Total Revenue Collected
                </p>
                <p className="mt-1 text-2xl font-bold text-[#29384C]">
                  {fmtInr(report.totalRevenueCollectedPaise)}
                </p>
              </div>
              <div className="rounded-[18px] border border-[#E3EAF2] bg-white p-5 shadow-xs">
                <p className="text-xs font-medium text-[#64748B]">
                  Membership Revenue (Excl. Deposit)
                </p>
                <p className="mt-1 text-2xl font-bold text-[#477BC4]">
                  {fmtInr(report.membershipRevenuePaise)}
                </p>
              </div>
              <div className="rounded-[18px] border border-[#E3EAF2] bg-white p-5 shadow-xs">
                <p className="text-xs font-medium text-[#64748B]">
                  Refundable Deposits Held
                </p>
                <p className="mt-1 text-2xl font-bold text-[#D97706]">
                  {fmtInr(report.heldDepositsPaise)}
                </p>
              </div>
              <div className="rounded-[18px] border border-[#E3EAF2] bg-white p-5 shadow-xs">
                <p className="text-xs font-medium text-[#64748B]">
                  Confirmed / Total Bookings
                </p>
                <p className="mt-1 text-2xl font-bold text-[#15803D]">
                  {report.confirmedBookings} / {report.totalBookings}
                </p>
              </div>
            </div>

            <div className="rounded-[20px] border border-[#E3EAF2] bg-white p-5 shadow-xs">
              <div className="flex items-center gap-2 border-b border-[#E3EAF2] pb-3">
                <BarChart3 className="h-4 w-4 text-[#477BC4]" />
                <h2 className="text-sm font-bold text-[#29384C]">
                  Hall-Wise Occupancy & Revenue Breakdown
                </h2>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E3EAF2] text-[#64748B]">
                      <th className="py-2.5 pr-4 font-semibold">Hall</th>
                      <th className="py-2.5 pr-4 font-semibold">Capacity</th>
                      <th className="py-2.5 pr-4 font-semibold">
                        Confirmed Bookings
                      </th>
                      <th className="py-2.5 font-semibold">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3EAF2]">
                    {report.hallBreakdown.map((h) => (
                      <tr key={h.hallId}>
                        <td className="py-3 pr-4 font-semibold text-[#29384C]">
                          {h.hallName} ({h.hallCode})
                        </td>
                        <td className="py-3 pr-4 text-[#64748B]">
                          {h.totalCapacity} seats
                        </td>
                        <td className="py-3 pr-4 font-semibold text-[#477BC4]">
                          {h.confirmedCount}
                        </td>
                        <td className="py-3 font-bold text-[#29384C]">
                          {fmtInr(h.revenuePaise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
