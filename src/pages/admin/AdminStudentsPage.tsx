import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { CustomSelect } from '../../components/CustomSelect';
import { DeleteStudentModal } from '../../components/DeleteStudentModal';
import { UserAvatar } from '../../components/UserAvatar';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import {
  EDUCATION_OPTIONS,
  EXAM_OPTIONS,
  GENDER_OPTIONS,
} from '../../schemas/studentProfileSchema';
import { apiFetch } from '../../services/apiClient';
import { ADMIN_NAV_ITEMS } from './AdminDashboardPage';

interface StudentRow {
  id: string;
  studentRegId: string | null;
  fullName: string;
  email: string;
  createdAt: string;
  photoUrl: string | null;
  gender: string;
  mobileNumber: string;
  isComplete: boolean;
  completionPercentage: number;
}

interface StudentsListResponse {
  success: boolean;
  students: StudentRow[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export default function AdminStudentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const initialDeletedMsg =
    (location.state as { deletedMessage?: string } | null)?.deletedMessage ??
    '';
  const [deleteStudentId, setDeleteStudentId] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState(initialDeletedMsg);

  const search = searchParams.get('search') ?? '';
  const gender = searchParams.get('gender') ?? '';
  const preparingFor = searchParams.get('preparingFor') ?? '';
  const highestEducation = searchParams.get('highestEducation') ?? '';
  const status = searchParams.get('status') ?? '';
  const fromDate = searchParams.get('fromDate') ?? '';
  const toDate = searchParams.get('toDate') ?? '';
  const page = Math.max(1, Number(searchParams.get('page') || 1));

  const [data, setData] = useState<StudentsListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  const updateFilter = (key: string, value: string, resetPage = true) => {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    if (resetPage) {
      next.delete('page');
    }
    setSearchParams(next, { replace: true });
  };

  const resetFilters = () => {
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const fetchStudents = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (gender) params.set('gender', gender);
      if (preparingFor) params.set('preparingFor', preparingFor);
      if (highestEducation) params.set('highestEducation', highestEducation);
      if (status) params.set('status', status);
      if (fromDate) params.set('fromDate', fromDate);
      if (toDate) params.set('toDate', toDate);
      params.set('page', String(page));
      params.set('limit', '10');

      const res = await apiFetch<StudentsListResponse>(
        `/api/admin/students?${params.toString()}`,
        { signal: controller.signal },
      );
      if (!controller.signal.aborted) {
        setData(res);
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Unable to load student records. Please try again.',
      );
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, [
    fromDate,
    gender,
    highestEducation,
    page,
    preparingFor,
    search,
    status,
    toDate,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchStudents();
    }, 150);
    return () => {
      window.clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [fetchStudents]);

  const currentQueryString = searchParams.toString();
  const detailLinkSearch = currentQueryString ? `?${currentQueryString}` : '';

  return (
    <DashboardLayout title="Student Management" navItems={ADMIN_NAV_ITEMS}>
      <div className="space-y-5">
        {/* Compact, Aligned Search & Filters */}
        <div className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative sm:col-span-2">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => updateFilter('search', e.target.value)}
                placeholder="Search by name, Student ID, email, or mobile..."
                aria-label="Search students"
                className="min-h-10 w-full rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] py-2 pr-3.5 pl-10 text-sm text-[#29384C] placeholder:text-[#64748B]/75 focus:border-[#477BC4] focus:outline-none focus:ring-2 focus:ring-[#E4EDFA]"
              />
            </div>

            <CustomSelect
              compact
              value={gender}
              onChange={(v) => updateFilter('gender', v)}
              options={[
                { value: '', label: 'All Genders' },
                ...GENDER_OPTIONS.map((g) => ({ value: g, label: g })),
              ]}
              placeholder="All Genders"
            />

            <CustomSelect
              compact
              value={status}
              onChange={(v) => updateFilter('status', v)}
              options={[
                { value: '', label: 'All Statuses' },
                { value: 'complete', label: 'Complete' },
                { value: 'incomplete', label: 'Incomplete' },
              ]}
              placeholder="All Statuses"
            />

            <CustomSelect
              compact
              value={preparingFor}
              onChange={(v) => updateFilter('preparingFor', v)}
              options={[
                { value: '', label: 'All Examinations' },
                ...EXAM_OPTIONS.map((ex) => ({ value: ex, label: ex })),
              ]}
              placeholder="All Examinations"
            />

            <CustomSelect
              compact
              value={highestEducation}
              onChange={(v) => updateFilter('highestEducation', v)}
              options={[
                { value: '', label: 'All Education Levels' },
                ...EDUCATION_OPTIONS.map((ed) => ({ value: ed, label: ed })),
              ]}
              placeholder="All Education Levels"
            />

            <input
              type="date"
              aria-label="Registration from date"
              value={fromDate}
              onChange={(e) => updateFilter('fromDate', e.target.value)}
              className="min-h-10 w-full rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-3 py-2 text-xs text-[#29384C] focus:border-[#477BC4] focus:outline-none"
            />

            <div className="flex items-center gap-2">
              <input
                type="date"
                aria-label="Registration to date"
                value={toDate}
                onChange={(e) => updateFilter('toDate', e.target.value)}
                className="min-h-10 w-full rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-3 py-2 text-xs text-[#29384C] focus:border-[#477BC4] focus:outline-none"
              />
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-10 shrink-0 cursor-pointer rounded-xl border border-[#E3EAF2] bg-[#F4F8FF] px-3.5 text-xs font-semibold text-[#477BC4] transition-colors hover:bg-[#E4EDFA]"
              >
                Reset
              </button>
            </div>
          </div>
        </div>

        {successMessage ? (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-2xl border border-[#BBF7D0] bg-[#ECFDF5] p-4 text-sm font-medium text-[#15803D]"
          >
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <span>{successMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccessMessage('')}
              className="cursor-pointer text-xs font-semibold text-[#15803D] hover:underline"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => void fetchStudents()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#FECACA] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#991B1B] hover:bg-[#FEF2F2]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        ) : null}

        {/* Student Listing Container */}
        <div className="overflow-hidden rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF]">
          {loading ? (
            <div className="space-y-3 p-6">
              <p className="text-xs font-medium text-[#64748B]">
                Loading student records...
              </p>
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-12 animate-pulse rounded-xl bg-[#F4F8FF]"
                />
              ))}
            </div>
          ) : error ? (
            <div className="py-14 text-center">
              <p className="text-sm font-medium text-[#991B1B]">
                Unable to load student records. Please try again.
              </p>
              <button
                type="button"
                onClick={() => void fetchStudents()}
                className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-[#F4F8FF] px-4 py-2 text-xs font-semibold text-[#477BC4] hover:bg-[#E4EDFA]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
            </div>
          ) : !data || data.students.length === 0 ? (
            <div className="py-14 text-center">
              <p className="text-sm font-medium text-[#29384C]">
                No student records found
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Try adjusting your search query or filters.
              </p>
            </div>
          ) : (
            <>
              {/* Desktop 7-Column Table (fits cleanly without horizontal scroll) */}
              <div className="hidden md:block">
                <table className="w-full table-auto border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E3EAF2] bg-[#F4F8FF]/85 text-xs font-semibold text-[#29384C]">
                      <th className="py-3.5 pr-3 pl-5">Profile Photo</th>
                      <th className="px-3 py-3.5">Student Name</th>
                      <th className="px-3 py-3.5">Student ID</th>
                      <th className="px-3 py-3.5">Gender</th>
                      <th className="px-3 py-3.5">Mobile Number</th>
                      <th className="px-3 py-3.5">Status</th>
                      <th className="py-3.5 pr-5 pl-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3EAF2]">
                    {data.students.map((s) => (
                      <tr
                        key={s.id}
                        className="transition-colors hover:bg-[#F4F8FF]/45"
                      >
                        <td className="py-3 pr-3 pl-5">
                          <UserAvatar
                            src={s.photoUrl}
                            name={s.fullName}
                            shape="circle"
                            sizeClass="h-10 w-10"
                            iconClass="h-4 w-4"
                          />
                        </td>
                        <td className="px-3 py-3 font-medium text-[#29384C]">
                          {s.fullName}
                        </td>
                        <td className="tabular-nums-jakarta px-3 py-3 text-xs font-semibold text-[#477BC4] whitespace-nowrap">
                          {s.studentRegId || '—'}
                        </td>
                        <td className="px-3 py-3 text-xs text-[#64748B]">
                          {s.gender}
                        </td>
                        <td className="tabular-nums-jakarta px-3 py-3 text-xs font-medium text-[#29384C] whitespace-nowrap">
                          {s.mobileNumber}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span
                            className={
                              s.isComplete
                                ? 'inline-flex items-center rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-xs font-semibold text-[#059669]'
                                : 'inline-flex items-center rounded-lg bg-[#FEF3C7] px-2.5 py-1 text-xs font-semibold text-[#B45309]'
                            }
                          >
                            {s.isComplete ? 'Complete' : 'Incomplete'}
                          </span>
                        </td>
                        <td className="py-3 pr-5 pl-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            <Link
                              to={`/admin/students/${s.id}`}
                              state={{ backSearch: detailLinkSearch }}
                              className="group inline-flex items-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#477BC4] transition-colors hover:border-[#477BC4]/45 hover:bg-[#F4F8FF]"
                            >
                              <span>View Profile</span>
                              <ArrowRight
                                className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                                aria-hidden="true"
                              />
                            </Link>
                            <button
                              type="button"
                              onClick={() => setDeleteStudentId(s.id)}
                              title={`Delete ${s.fullName}`}
                              aria-label={`Delete ${s.fullName}`}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1.5 text-xs font-semibold text-[#DC2626] transition-colors hover:bg-[#FEE2E2]"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span className="hidden xl:inline">Delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Compact Cards (same 7 required fields) */}
              <div className="divide-y divide-[#E3EAF2] md:hidden">
                {data.students.map((s) => (
                  <div key={s.id} className="space-y-3 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <UserAvatar
                          src={s.photoUrl}
                          name={s.fullName}
                          shape="circle"
                          sizeClass="h-10 w-10"
                          iconClass="h-4 w-4"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#29384C]">
                            {s.fullName}
                          </p>
                          <p className="tabular-nums-jakarta text-xs font-medium text-[#477BC4]">
                            {s.studentRegId || '—'}
                          </p>
                        </div>
                      </div>

                      <span
                        className={
                          s.isComplete
                            ? 'shrink-0 rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-semibold text-[#059669]'
                            : 'shrink-0 rounded-lg bg-[#FEF3C7] px-2.5 py-1 text-[11px] font-semibold text-[#B45309]'
                        }
                      >
                        {s.isComplete ? 'Complete' : 'Incomplete'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-[#64748B]">
                      <span>{s.gender}</span>
                      <span className="tabular-nums-jakarta font-medium text-[#29384C]">
                        {s.mobileNumber}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Link
                        to={`/admin/students/${s.id}`}
                        state={{ backSearch: detailLinkSearch }}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#477BC4] px-4 py-2 text-xs font-semibold text-[#FFFFFF]"
                      >
                        <span>View Profile</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setDeleteStudentId(s.id)}
                        className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2 text-xs font-semibold text-[#DC2626]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Pagination */}
              <div className="flex items-center justify-between border-t border-[#E3EAF2] px-5 py-3.5 text-xs text-[#64748B]">
                <span>
                  Page {data.pagination.page} of {data.pagination.totalPages} (
                  {data.pagination.total} total)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() =>
                      updateFilter('page', String(Math.max(1, page - 1)), false)
                    }
                    aria-label="Previous page"
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E3EAF2] bg-[#FFFFFF] disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={page >= data.pagination.totalPages}
                    onClick={() =>
                      updateFilter('page', String(page + 1), false)
                    }
                    aria-label="Next page"
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E3EAF2] bg-[#FFFFFF] disabled:opacity-40"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <DeleteStudentModal
        studentId={deleteStudentId}
        onClose={() => setDeleteStudentId(null)}
        onDeleted={(msg) => {
          setDeleteStudentId(null);
          setSuccessMessage(msg);
          void fetchStudents();
        }}
      />
    </DashboardLayout>
  );
}
