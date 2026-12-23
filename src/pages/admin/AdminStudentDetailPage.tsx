import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  Download,
  Eye,
  FileText,
  Loader2,
  Lock,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { DeleteStudentModal } from '../../components/DeleteStudentModal';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { apiFetch } from '../../services/apiClient';
import { ADMIN_NAV_ITEMS } from './AdminDashboardPage';

interface DocumentMeta {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

interface PreviewModalState {
  docId: string;
  title: string;
  url: string;
  mimeType: string;
  downloadFilename: string;
}

interface AdminStudentDetailResponse {
  success: boolean;
  student: {
    id: string;
    studentRegId: string | null;
    fullName: string;
    email: string;
    isActive?: boolean;
    createdAt: string;
    updatedAt: string;
    bookings?: Array<{
      id: string;
      bookingCode: string;
      bookingStatus: string;
      paymentStatus: string;
      startDate: string;
      endDate: string;
      confirmedAt: string | null;
      hall: { id: string; code: string; name: string };
      seat: { id: string; seatNumber: string; rowIndex: number };
      timeSlot: { name: string };
      plan: { name: string };
    }>;
    memberships?: Array<{
      id: string;
      status: string;
      startDate: string;
      endDate: string;
      hall: { code: string; name: string };
      seat: { seatNumber: string };
      plan: { name: string };
    }>;
    payments?: Array<{
      id: string;
      method: string;
      status: string;
      amountPaise: number;
      receiptNumber: string | null;
      transactionRef: string | null;
      cashReceiptNo: string | null;
      createdAt: string;
      verifiedAt: string | null;
      booking: { bookingCode: string } | null;
    }>;
    photoUrl: string | null;
    photoDoc: DocumentMeta | null;
    profile: {
      fullName: string;
      gender: string;
      dateOfBirth: string | null;
      email: string;
      mobileNumber: string;
      whatsappNumber: string;
      residentialAddress: string;
      villageCity: string;
      taluka: string;
      district: string;
      state: string;
      pinCode: string;
      idProofType: string;
      preparingFor: string;
      preparingForOther: string | null;
      highestEducation: string;
      highestEducationOther: string | null;
      courseName: string | null;
      institutionName: string | null;
      completionYear: string | null;
      completionPercentage: number;
      isComplete: boolean;
      createdAt: string;
      updatedAt: string;
    } | null;
    identityDocuments: {
      idProofType: string | null;
      front: DocumentMeta | null;
      back: DocumentMeta | null;
    };
  };
}

export default function AdminStudentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const backSearch =
    (location.state as { backSearch?: string } | null)?.backSearch ?? '';
  const prefersReducedMotion = useReducedMotion();
  const [data, setData] = useState<AdminStudentDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [previewModal, setPreviewModal] = useState<PreviewModalState | null>(
    null,
  );

  useEffect(() => {
    if (!id) return;
    let active = true;
    apiFetch<AdminStudentDetailResponse>(`/api/admin/students/${id}`)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load student profile.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const handleViewDocument = async (docId: string, title: string) => {
    if (!id || viewingId) return;
    setError('');
    setViewingId(docId);
    try {
      const res = await apiFetch<{
        success: boolean;
        url: string;
        mimeType: string;
        originalName: string;
        downloadFilename: string;
      }>(`/api/admin/students/${id}/documents/${docId}/reveal`, {
        method: 'POST',
      });
      setPreviewModal({
        docId,
        title,
        url: res.url,
        mimeType: res.mimeType,
        downloadFilename: res.downloadFilename,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to open document preview.',
      );
    } finally {
      setViewingId(null);
    }
  };

  const handleDownloadDocument = async (docId: string, fallbackName: string) => {
    if (!id || downloadingId) return;
    setError('');
    setDownloadingId(docId);
    try {
      const response = await fetch(
        `/api/admin/students/${id}/documents/${docId}/download`,
        {
          method: 'GET',
          credentials: 'include',
        },
      );

      if (!response.ok) {
        let msg = 'Unable to download document.';
        try {
          const json = (await response.json()) as { message?: string };
          if (json.message) msg = json.message;
        } catch {
          // ignore
        }
        throw new Error(msg);
      }

      const disposition = response.headers.get('content-disposition') || '';
      const match = disposition.match(/filename="([^"]+)"/);
      const filename = match?.[1] || fallbackName;

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Download failed. Please try again.',
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const idProofType = data?.student.identityDocuments.idProofType;
  const isPanCard = idProofType === 'PAN Card';

  return (
    <DashboardLayout title="Student Full Profile" navItems={ADMIN_NAV_ITEMS}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to={`/admin/students${backSearch}`}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#477BC4] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Student Management</span>
          </Link>

          {data ? (
            <button
              type="button"
              onClick={() => setDeleteModalOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2 text-xs font-semibold text-[#DC2626] transition-colors hover:bg-[#FEE2E2]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Delete Student Account</span>
            </button>
          ) : null}
        </div>

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {loading ? (
          <div className="h-64 animate-pulse rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF]" />
        ) : data ? (
          <div className="space-y-6">
            {/* 1. Profile Photograph & View/Download Actions */}
            <section className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  {data.student.photoUrl ? (
                    <img
                      src={data.student.photoUrl}
                      alt={data.student.fullName}
                      className="h-24 w-24 rounded-2xl border border-[#E3EAF2] object-cover"
                    />
                  ) : (
                    <div className="flex h-24 w-24 items-center justify-center rounded-2xl border border-[#E3EAF2] bg-[#F4F8FF] text-[#477BC4]">
                      <User className="h-10 w-10" />
                    </div>
                  )}
                  <div>
                    <p className="text-xs font-semibold text-[#477BC4]">
                      {data.student.studentRegId || 'Unassigned ID'}
                    </p>
                    <h2 className="mt-1 text-2xl font-bold text-[#29384C]">
                      {data.student.profile?.fullName || data.student.fullName}
                    </h2>
                    <p className="mt-0.5 text-sm text-[#64748B]">
                      {data.student.email}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col items-start gap-3 sm:items-end">
                  <span
                    className={
                      data.student.profile?.isComplete
                        ? 'inline-flex w-fit items-center rounded-xl bg-[#ECFDF5] px-3.5 py-1.5 text-xs font-semibold text-[#059669]'
                        : 'inline-flex w-fit items-center rounded-xl bg-[#FEF3C7] px-3.5 py-1.5 text-xs font-semibold text-[#B45309]'
                    }
                  >
                    {data.student.profile?.isComplete
                      ? 'Profile Complete'
                      : `Incomplete (${data.student.profile?.completionPercentage ?? 0}%)`}
                  </span>

                  {data.student.photoDoc ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={viewingId === data.student.photoDoc.id}
                        onClick={() =>
                          handleViewDocument(
                            data.student.photoDoc!.id,
                            `${data.student.fullName} – Profile Photo`,
                          )
                        }
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#29384C] transition-colors hover:border-[#477BC4]/45 hover:bg-[#F4F8FF] disabled:opacity-60"
                      >
                        {viewingId === data.student.photoDoc.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#477BC4]" />
                        ) : (
                          <Eye
                            className="h-3.5 w-3.5 text-[#477BC4]"
                            aria-hidden="true"
                          />
                        )}
                        <span>View Photo</span>
                      </button>

                      <button
                        type="button"
                        disabled={downloadingId === data.student.photoDoc.id}
                        onClick={() =>
                          handleDownloadDocument(
                            data.student.photoDoc!.id,
                            data.student.photoDoc!.originalName,
                          )
                        }
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-[#F4F8FF] px-3 py-1.5 text-xs font-semibold text-[#477BC4] transition-colors hover:bg-[#E4EDFA] disabled:opacity-60"
                      >
                        {downloadingId === data.student.photoDoc.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>Download Photo</span>
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs font-medium text-[#64748B]">
                      Profile Photo: Not Uploaded
                    </span>
                  )}
                </div>
              </div>
            </section>

            {/* 2. Personal Information */}
            <section className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
              <h3 className="text-base font-semibold text-[#29384C]">
                Personal Information
              </h3>
              <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <DetailItem
                  label="Full Name"
                  value={data.student.profile?.fullName || data.student.fullName}
                />
                <DetailItem
                  label="Student ID"
                  value={data.student.studentRegId || '—'}
                />
                <DetailItem
                  label="Email Address"
                  value={data.student.profile?.email || data.student.email}
                />
                <DetailItem
                  label="Gender"
                  value={data.student.profile?.gender || '—'}
                />
                <DetailItem
                  label="Date of Birth"
                  value={
                    data.student.profile?.dateOfBirth
                      ? new Date(
                          data.student.profile.dateOfBirth,
                        ).toLocaleDateString('en-IN')
                      : '—'
                  }
                />
                <DetailItem
                  label="Mobile Number"
                  value={data.student.profile?.mobileNumber || '—'}
                />
                <DetailItem
                  label="WhatsApp Number"
                  value={data.student.profile?.whatsappNumber || '—'}
                />
              </dl>
            </section>

            {/* 3. Residential Address */}
            <section className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
              <h3 className="text-base font-semibold text-[#29384C]">
                Residential Address
              </h3>
              <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <div className="sm:col-span-2 lg:col-span-3">
                  <DetailItem
                    label="Complete Address"
                    value={data.student.profile?.residentialAddress || '—'}
                  />
                </div>
                <DetailItem
                  label="City / Village"
                  value={data.student.profile?.villageCity || '—'}
                />
                <DetailItem
                  label="Taluka"
                  value={data.student.profile?.taluka || '—'}
                />
                <DetailItem
                  label="District"
                  value={data.student.profile?.district || '—'}
                />
                <DetailItem
                  label="State"
                  value={data.student.profile?.state || '—'}
                />
                <DetailItem
                  label="PIN Code"
                  value={data.student.profile?.pinCode || '—'}
                />
              </dl>
            </section>

            {/* 4. Identity Verification Document (Audited View & Download) */}
            <section className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-[#29384C]">
                    Identity Verification
                  </h3>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Document Type:{' '}
                    <span className="font-semibold text-[#29384C]">
                      {idProofType || 'Not Uploaded'}
                    </span>
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4F8FF] px-3 py-1.5 text-xs font-medium text-[#477BC4]">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Views &amp; Downloads Audited</span>
                </span>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {(
                  [
                    {
                      key: 'front' as const,
                      label: isPanCard ? 'PAN Card (Front Side)' : 'Front Side',
                      doc: data.student.identityDocuments.front,
                    },
                    ...(!isPanCard
                      ? [
                          {
                            key: 'back' as const,
                            label: 'Back Side',
                            doc: data.student.identityDocuments.back,
                          },
                        ]
                      : []),
                  ] as const
                ).map((item) => (
                  <div
                    key={item.key}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-[#E3EAF2] bg-[#F4F8FF]/45 p-4"
                  >
                    <div>
                      <p className="text-xs font-semibold text-[#29384C]">
                        {item.label}
                      </p>
                      {item.doc ? (
                        <p className="mt-1 truncate text-xs text-[#64748B]">
                          {item.doc.originalName}
                        </p>
                      ) : (
                        <p className="mt-1.5 text-xs font-medium text-[#64748B]">
                          Not Uploaded
                        </p>
                      )}
                    </div>

                    {item.doc ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={viewingId === item.doc.id}
                          onClick={() =>
                            handleViewDocument(
                              item.doc!.id,
                              `${idProofType || 'Identity Document'} – ${item.label}`,
                            )
                          }
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E3EAF2] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#29384C] transition-colors hover:border-[#477BC4]/45 hover:bg-[#F4F8FF] disabled:opacity-60"
                        >
                          {viewingId === item.doc.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#477BC4]" />
                          ) : (
                            <Eye
                              className="h-3.5 w-3.5 text-[#477BC4]"
                              aria-hidden="true"
                            />
                          )}
                          <span>View</span>
                        </button>

                        <button
                          type="button"
                          disabled={downloadingId === item.doc.id}
                          onClick={() =>
                            handleDownloadDocument(
                              item.doc!.id,
                              item.doc!.originalName,
                            )
                          }
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E3EAF2] bg-[#F4F8FF] px-3 py-1.5 text-xs font-semibold text-[#477BC4] transition-colors hover:bg-[#E4EDFA] disabled:opacity-60"
                        >
                          {downloadingId === item.doc.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Download
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          )}
                          <span>Download</span>
                        </button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </section>

            {/* 5. Academic Information */}
            <section className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
              <h3 className="text-base font-semibold text-[#29384C]">
                Academic Information
              </h3>
              <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <DetailItem
                  label="Preparing For"
                  value={
                    data.student.profile?.preparingForOther ||
                    data.student.profile?.preparingFor ||
                    '—'
                  }
                />
                <DetailItem
                  label="Highest Completed Education"
                  value={
                    data.student.profile?.highestEducationOther ||
                    data.student.profile?.highestEducation ||
                    '—'
                  }
                />
                <DetailItem
                  label="Course / Degree Name"
                  value={data.student.profile?.courseName || '—'}
                />
                <DetailItem
                  label="Institution Name"
                  value={data.student.profile?.institutionName || '—'}
                />
                <DetailItem
                  label="Year of Completion"
                  value={data.student.profile?.completionYear || '—'}
                />
              </dl>
            </section>

            {/* 6. Seat Allocation & Membership */}
            <section className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
              <h3 className="text-base font-semibold text-[#29384C]">
                Seat Allocation &amp; Membership
              </h3>
              {(() => {
                const activeMembership =
                  data.student.memberships?.find((m) =>
                    ['ACTIVE', 'EXPIRING_SOON', 'UPCOMING'].includes(m.status),
                  ) ?? data.student.memberships?.[0];
                const primaryBooking =
                  data.student.bookings?.find(
                    (b) => b.bookingStatus === 'CONFIRMED',
                  ) ?? data.student.bookings?.[0];

                if (!primaryBooking && !activeMembership) {
                  return (
                    <p className="mt-3 text-sm text-[#64748B]">
                      No seat booking or membership record found for this
                      student.
                    </p>
                  );
                }

                const hallCode =
                  primaryBooking?.hall.code ??
                  activeMembership?.hall.code ??
                  '';
                const hallName =
                  primaryBooking?.hall.name ??
                  activeMembership?.hall.name ??
                  '—';
                const cabin =
                  primaryBooking?.seat.seatNumber ??
                  activeMembership?.seat.seatNumber ??
                  '—';
                const planName =
                  activeMembership?.plan.name ??
                  primaryBooking?.plan.name ??
                  '—';
                const startDate =
                  activeMembership?.startDate ?? primaryBooking?.startDate;
                const endDate =
                  activeMembership?.endDate ?? primaryBooking?.endDate;

                return (
                  <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                    <DetailItem
                      label="Allocated Hall"
                      value={`${hallCode ? `${hallCode} — ` : ''}${hallName}`}
                    />
                    <DetailItem label="Allocated Cabin" value={cabin} />
                    <DetailItem
                      label="Booking Status"
                      value={
                        primaryBooking?.bookingStatus.replace(/_/g, ' ') || '—'
                      }
                    />
                    <DetailItem label="Membership Plan" value={planName} />
                    <DetailItem
                      label="Membership Start Date"
                      value={
                        startDate
                          ? new Date(startDate).toLocaleDateString('en-IN', {
                              timeZone: 'Asia/Kolkata',
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })
                          : '—'
                      }
                    />
                    <DetailItem
                      label="Membership Expiry Date"
                      value={
                        endDate
                          ? new Date(endDate).toLocaleDateString('en-IN', {
                              timeZone: 'Asia/Kolkata',
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })
                          : '—'
                      }
                    />
                  </dl>
                );
              })()}
            </section>

            {/* 7. Payment History */}
            <section className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
              <h3 className="text-base font-semibold text-[#29384C]">
                Payment History
              </h3>
              {!data.student.payments || data.student.payments.length === 0 ? (
                <p className="mt-3 text-sm text-[#64748B]">
                  No payment records submitted yet.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E3EAF2] text-[#64748B]">
                        <th className="py-2 pr-3 font-semibold">Booking</th>
                        <th className="py-2 pr-3 font-semibold">Method</th>
                        <th className="py-2 pr-3 font-semibold">Reference</th>
                        <th className="py-2 pr-3 font-semibold">Amount</th>
                        <th className="py-2 pr-3 font-semibold">Status</th>
                        <th className="py-2 font-semibold">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E3EAF2]">
                      {data.student.payments.map((p) => (
                        <tr key={p.id}>
                          <td className="py-2.5 pr-3 font-semibold text-[#29384C]">
                            {p.booking?.bookingCode || '—'}
                          </td>
                          <td className="py-2.5 pr-3 text-[#64748B]">
                            {p.method === 'CASH' ? 'Cash' : 'UPI / QR'}
                          </td>
                          <td className="py-2.5 pr-3 text-[#64748B]">
                            {p.receiptNumber ||
                              p.cashReceiptNo ||
                              p.transactionRef ||
                              '—'}
                          </td>
                          <td className="tabular-nums-jakarta py-2.5 pr-3 font-semibold text-[#29384C]">
                            ₹{Math.round(p.amountPaise / 100).toLocaleString('en-IN')}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span className="rounded-full bg-[#F4F8FF] px-2 py-0.5 text-[11px] font-semibold text-[#477BC4]">
                              {p.status.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td className="py-2.5 text-[#64748B]">
                            {new Date(p.createdAt).toLocaleDateString('en-IN', {
                              timeZone: 'Asia/Kolkata',
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* 8. Account Information */}
            <section className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
              <h3 className="text-base font-semibold text-[#29384C]">
                Account Information
              </h3>
              <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-5">
                <DetailItem
                  label="Account Status"
                  value={data.student.isActive === false ? 'Inactive' : 'Active'}
                />
                <DetailItem
                  label="Registration Date"
                  value={new Date(data.student.createdAt).toLocaleString(
                    'en-IN',
                  )}
                />
                <DetailItem
                  label="Profile Completion"
                  value={`${data.student.profile?.completionPercentage ?? 0}%`}
                />
                <DetailItem
                  label="Profile Status"
                  value={
                    data.student.profile?.isComplete ? 'Complete' : 'Incomplete'
                  }
                />
                <DetailItem
                  label="Last Updated Date"
                  value={new Date(
                    data.student.profile?.updatedAt || data.student.updatedAt,
                  ).toLocaleString('en-IN')}
                />
              </dl>
            </section>
          </div>
        ) : null}
      </div>

      {/* Secure Light-Theme Document Preview Modal */}
      <AnimatePresence>
        {previewModal ? (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="doc-preview-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setPreviewModal(null)}
              className="fixed inset-0 bg-[#29384C]/35 backdrop-blur-[2px]"
            />

            <motion.div
              initial={
                prefersReducedMotion
                  ? { opacity: 1 }
                  : { opacity: 0, scale: 0.97, y: 8 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.97, y: 8 }
              }
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] shadow-[0_24px_60px_rgba(41,56,76,0.2)]"
            >
              <div className="flex items-center justify-between gap-3 border-b border-[#E3EAF2] px-5 py-4">
                <div className="flex min-w-0 items-center gap-2.5">
                  <FileText
                    className="h-4 w-4 shrink-0 text-[#477BC4]"
                    aria-hidden="true"
                  />
                  <h2
                    id="doc-preview-title"
                    className="truncate text-sm font-semibold text-[#29384C] sm:text-base"
                  >
                    {previewModal.title}
                  </h2>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={downloadingId === previewModal.docId}
                    onClick={() =>
                      handleDownloadDocument(
                        previewModal.docId,
                        previewModal.downloadFilename,
                      )
                    }
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#477BC4] px-3 py-1.5 text-xs font-semibold text-[#FFFFFF] hover:bg-[#3666AB] disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Download</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewModal(null)}
                    aria-label="Close preview"
                    className="cursor-pointer rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F8FF] hover:text-[#29384C]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-auto bg-[#F4F8FF]/50 p-4 sm:p-6">
                {previewModal.mimeType === 'application/pdf' ? (
                  <iframe
                    title={previewModal.title}
                    src={previewModal.url}
                    className="h-[65dvh] w-full rounded-xl border border-[#E3EAF2] bg-[#FFFFFF]"
                  />
                ) : (
                  <div className="flex items-center justify-center">
                    <img
                      src={previewModal.url}
                      alt={previewModal.title}
                      className="max-h-[68dvh] w-auto rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] object-contain"
                    />
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
      <DeleteStudentModal
        studentId={deleteModalOpen && id ? id : null}
        onClose={() => setDeleteModalOpen(false)}
        onDeleted={(msg) => {
          setDeleteModalOpen(false);
          navigate(`/admin/students${backSearch}`, {
            replace: true,
            state: { deletedMessage: msg },
          });
        }}
      />
    </DashboardLayout>
  );
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium text-[#64748B]">{label}</dt>
      <dd className="mt-0.5 font-medium text-[#29384C]">{value}</dd>
    </div>
  );
}
