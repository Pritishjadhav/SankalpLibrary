import { useEffect, useState } from 'react';
import { Award, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  MembershipCountdownCard,
  type CountdownMembershipData,
} from '../../components/MembershipCountdownCard';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { apiFetch } from '../../services/apiClient';
import { STUDENT_NAV_ITEMS } from './StudentDashboardPage';

export default function MyMembershipPage() {
  const [memberships, setMemberships] = useState<CountdownMembershipData[]>([]);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void apiFetch<{
      success: boolean;
      serverNow: string;
      memberships: CountdownMembershipData[];
    }>('/api/booking/my-membership')
      .then((res) => {
        if (res.serverNow) {
          setServerOffsetMs(new Date(res.serverNow).getTime() - Date.now());
        }
        setMemberships(res.memberships);
      })
      .finally(() => setLoading(false));
  }, []);

  const primary = memberships[0] ?? null;
  const history = memberships.slice(1);

  return (
    <DashboardLayout title="My Membership" navItems={STUDENT_NAV_ITEMS}>
      <div className="space-y-6">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-sm text-[#64748B]">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#477BC4]" />
            Loading membership details...
          </div>
        ) : !primary ? (
          <div className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-10 text-center shadow-xs">
            <Award className="mx-auto h-10 w-10 text-[#94A3B8]" />
            <h2 className="mt-3 text-base font-bold text-[#29384C]">
              No Active Library Membership
            </h2>
            <p className="mt-1 text-xs text-[#64748B]">
              Once your seat booking payment is verified by the administrator,
              your live membership countdown will appear here.
            </p>
            <Link
              to="/student/book-seat"
              className="mt-4 inline-flex items-center rounded-xl bg-[#477BC4] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#3A68A9]"
            >
              Book a Seat
            </Link>
          </div>
        ) : (
          <>
            <MembershipCountdownCard
              membership={primary}
              serverOffsetMs={serverOffsetMs}
            />

            {history.length > 0 ? (
              <div className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-5 shadow-xs">
                <h3 className="text-sm font-bold text-[#29384C]">
                  Previous Membership History
                </h3>
                <div className="mt-3 space-y-2.5">
                  {history.map((m) => (
                    <div
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] px-4 py-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[#29384C]">
                          {m.plan.name} — {m.hall.name} (Seat{' '}
                          {m.seat.seatNumber})
                        </p>
                        <p className="text-[#64748B]">
                          {m.startDate.slice(0, 10)} → {m.endDate.slice(0, 10)}
                        </p>
                      </div>
                      <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 font-semibold text-[#64748B]">
                        {m.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
