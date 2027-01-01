import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Download, Eye, Loader2 } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { OfflineDepositVerificationCard } from '../../components/OfflineDepositVerificationCard';
import {
  buildPaymentProofUrl,
  PaymentProofModal,
  PaymentProofPreview,
  type PaymentProofItem,
} from '../../components/PaymentProofViewer';
import { apiFetch } from '../../services/apiClient';
import { ADMIN_NAV_ITEMS } from './AdminDashboardPage';

interface BookingDetail {
  id: string;
  bookingCode: string;
  bookingStatus: string;
  paymentStatus: string;
  startDate: string;
  endDate: string;
  baseFeePaise: number;
  extraChargesPaise?: number;
  depositPaise: number;
  discountPaise: number;
  totalPayablePaise: number;
  paidPaise: number;
  admissionType?: string;
  depositVerificationStatus?: string;
  verifiedDepositPaise?: number;
  depositPaidMethod?: string | null;
  depositPaidDate?: string | null;
  depositVerificationNote?: string | null;
  student: {
    fullName: string;
    studentRegId: string | null;
    email: string;
    studentProfile: { mobileNumber: string; whatsappNumber: string } | null;
  };
  hall: { name: string; code: string };
  seat: { seatNumber: string };
  timeSlot: { name: string; startTime: string; endTime: string };
  plan: { name: string };
  ticket: { ticketNumber: string } | null;
  payments: Array<{
    id: string;
    receiptNumber: string | null;
    cashReceiptNo?: string | null;
    amountPaise: number;
    method: string;
    status: string;
    transactionRef: string | null;
    paymentDate?: string | null;
    createdAt?: string;
    proofs?: PaymentProofItem[];
  }>;
}

function formatPaymentDateIst(value?: string | null): string {
  if (!value) return 'N/A';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value.slice(0, 10);
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

function formatPaymentMethodLabel(method: string): string {
  if (method === 'CASH') return 'Cash (Library Reception)';
  if (method === 'UPI_QR') return 'UPI / QR Code';
  if (method === 'BANK_TRANSFER') return 'Bank Transfer';
  return method;
}

export default function AdminBookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [booking, setBooking] = useState<BookingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeProofModal, setActiveProofModal] = useState<{
    paymentId: string;
    proof: PaymentProofItem;
  } | null>(null);

  const loadBooking = useCallback(() => {
    if (!id) return;
    setLoading(true);
    void apiFetch<{ success: boolean; booking: BookingDetail }>(
      `/api/admin/ops/bookings/${id}`,
    )
      .then((res) => setBooking(res.booking))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    loadBooking();
  }, [loadBooking]);

  return (
    <DashboardLayout title="Booking Details" navItems={ADMIN_NAV_ITEMS}>
      <div className="space-y-5">
        <Link
          to="/admin/bookings"
          className="inline-flex items-center gap-2 rounded-xl border border-[#E3EAF2] bg-white px-3.5 py-2 text-xs font-semibold text-[#29384C] hover:bg-[#F4F8FF]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Booking Management
        </Link>

        {loading || !booking ? (
          <div className="flex items-center justify-center py-12 text-xs text-[#64748B]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#477BC4]" />
            Loading booking...
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            <div className="rounded-[20px] border border-[#E3EAF2] bg-white p-5 shadow-xs">
              <p className="text-xs font-bold text-[#477BC4]">
                {booking.bookingCode}
              </p>
              <h2 className="mt-1 text-lg font-bold text-[#29384C]">
                {booking.student.fullName}
              </h2>
              <p className="text-xs text-[#64748B]">
                {booking.student.studentRegId} • {booking.student.email}
              </p>
              {booking.student.studentProfile ? (
                <p className="mt-1 text-xs text-[#64748B]">
                  Mobile: {booking.student.studentProfile.mobileNumber}
                </p>
              ) : null}

              <dl className="mt-4 space-y-2 border-t border-[#E3EAF2] pt-4 text-xs">
                <div className="flex justify-between">
                  <dt className="text-[#64748B]">Study Hall & Seat</dt>
                  <dd className="font-semibold text-[#29384C]">
                    {booking.hall.name} — {booking.seat.seatNumber}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#64748B]">Time Slot</dt>
                  <dd className="font-semibold text-[#29384C]">
                    {booking.timeSlot.name} ({booking.timeSlot.startTime}–
                    {booking.timeSlot.endTime})
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#64748B]">Plan & Validity</dt>
                  <dd className="font-semibold text-[#29384C]">
                    {booking.plan.name} ({booking.startDate.slice(0, 10)} →{' '}
                    {booking.endDate.slice(0, 10)})
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#64748B]">Booking Status</dt>
                  <dd className="font-bold text-[#477BC4]">
                    {booking.bookingStatus}
                  </dd>
                </div>
                {booking.ticket ? (
                  <div className="flex justify-between">
                    <dt className="text-[#64748B]">Ticket Number</dt>
                    <dd className="font-semibold text-[#29384C]">
                      {booking.ticket.ticketNumber}
                    </dd>
                  </div>
                ) : null}
              </dl>
            </div>

            <div className="rounded-[20px] border border-[#E3EAF2] bg-white p-5 shadow-xs">
              <h3 className="text-sm font-bold text-[#29384C]">
                Financial & Payment Breakdown
              </h3>
              <dl className="mt-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-[#64748B]">Membership Fee</dt>
                  <dd className="font-semibold">
                    ₹{(booking.baseFeePaise / 100).toLocaleString('en-IN')}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#64748B]">Refundable Deposit</dt>
                  <dd className="font-semibold">
                    ₹{(booking.depositPaise / 100).toLocaleString('en-IN')}
                  </dd>
                </div>
                <div className="flex justify-between border-t border-[#E3EAF2] pt-2 text-sm font-bold text-[#29384C]">
                  <dt>Total Payable</dt>
                  <dd>
                    ₹{(booking.totalPayablePaise / 100).toLocaleString('en-IN')}
                  </dd>
                </div>
              </dl>

              <div className="mt-4">
                <OfflineDepositVerificationCard
                  bookingId={booking.id}
                  bookingCode={booking.bookingCode}
                  bookingStatus={booking.bookingStatus}
                  studentName={booking.student.fullName}
                  studentRegId={booking.student.studentRegId}
                  hallName={booking.hall.name}
                  cabinNumber={booking.seat.seatNumber}
                  planName={booking.plan.name}
                  startDate={booking.startDate}
                  endDate={booking.endDate}
                  membershipAmountPaise={
                    booking.baseFeePaise + (booking.extraChargesPaise ?? 0)
                  }
                  admissionType={booking.admissionType}
                  depositVerificationStatus={booking.depositVerificationStatus}
                  verifiedDepositPaise={booking.verifiedDepositPaise}
                  depositPaidMethod={booking.depositPaidMethod}
                  depositPaidDate={booking.depositPaidDate}
                  depositVerificationNote={booking.depositVerificationNote}
                  onUpdated={loadBooking}
                />
              </div>

              {booking.payments.length > 0 ? (
                <div className="mt-5 space-y-3 border-t border-[#E3EAF2] pt-4">
                  <p className="text-xs font-bold text-[#29384C]">
                    Payments Recorded
                  </p>
                  {booking.payments.map((p) => {
                    const latestProof = p.proofs?.[0] ?? null;
                    return (
                      <div
                        key={p.id}
                        className="space-y-3 rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] p-3.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                          <span className="text-[#29384C]">
                            {formatPaymentMethodLabel(p.method)} • ₹
                            {(p.amountPaise / 100).toLocaleString('en-IN')}
                          </span>
                          <span className="rounded-full bg-[#EEF4FF] px-2.5 py-0.5 text-[11px] font-bold text-[#477BC4]">
                            {p.status}
                          </span>
                        </div>

                        <dl className="grid gap-1.5 text-[11px] sm:grid-cols-2">
                          <div className="flex justify-between gap-2 sm:block">
                            <dt className="text-[#64748B]">Payment Date</dt>
                            <dd className="font-semibold text-[#29384C]">
                              {formatPaymentDateIst(
                                p.paymentDate || p.createdAt,
                              )}
                            </dd>
                          </div>
                          {p.transactionRef ? (
                            <div className="flex justify-between gap-2 sm:block">
                              <dt className="text-[#64748B]">UTR Number</dt>
                              <dd className="break-all font-semibold text-[#29384C]">
                                {p.transactionRef}
                              </dd>
                            </div>
                          ) : null}
                          {p.receiptNumber || p.cashReceiptNo ? (
                            <div className="flex justify-between gap-2 sm:block">
                              <dt className="text-[#64748B]">Receipt Number</dt>
                              <dd className="font-semibold text-[#29384C]">
                                {p.receiptNumber || p.cashReceiptNo}
                              </dd>
                            </div>
                          ) : null}
                        </dl>

                        <div className="space-y-2 border-t border-[#E3EAF2] pt-3">
                          <p className="text-[11px] font-semibold text-[#29384C]">
                            Uploaded Payment Proof
                          </p>
                          <PaymentProofPreview
                            paymentId={p.id}
                            proof={latestProof}
                            compact
                            onOpenModal={(proof) =>
                              setActiveProofModal({ paymentId: p.id, proof })
                            }
                          />
                          {latestProof ? (
                            <div className="flex flex-wrap gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setActiveProofModal({
                                    paymentId: p.id,
                                    proof: latestProof,
                                  })
                                }
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-white px-3.5 py-2 text-xs font-semibold text-[#477BC4] hover:bg-[#F4F8FF]"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                View Payment Proof
                              </button>
                              <a
                                href={buildPaymentProofUrl(
                                  p.id,
                                  latestProof.id,
                                  { download: true },
                                )}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-white px-3.5 py-2 text-xs font-semibold text-[#29384C] hover:bg-[#F8FAFC]"
                              >
                                <Download className="h-3.5 w-3.5" />
                                Download Payment Proof
                              </a>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </div>
        )}
      </div>

      <PaymentProofModal
        open={Boolean(activeProofModal)}
        paymentId={activeProofModal?.paymentId ?? ''}
        proof={activeProofModal?.proof ?? null}
        onClose={() => setActiveProofModal(null)}
      />
    </DashboardLayout>
  );
}
