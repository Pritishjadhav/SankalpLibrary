import { useCallback, useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileText,
  Loader2,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { Controller, type FieldErrors, useForm } from 'react-hook-form';
import { CustomSelect } from '../../components/CustomSelect';
import { DateOfBirthPicker } from '../../components/DateOfBirthPicker';
import {
  DocumentPreviewModal,
  type PreviewDocumentState,
} from '../../components/DocumentPreviewModal';
import {
  ProfileStatusModal,
  type ProfileModalState,
} from '../../components/ProfileStatusModal';
import { UserAvatar } from '../../components/UserAvatar';
import { useAuth } from '../../context/AuthContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import {
  EDUCATION_OPTIONS,
  EXAM_OPTIONS,
  GENDER_OPTIONS,
  ID_PROOF_OPTIONS,
  ID_PROOF_REQUIRES_BACK,
  studentProfileSchema,
} from '../../schemas/studentProfileSchema';
import type { StudentProfileInput } from '../../schemas/studentProfileSchema';
import { type ApiError, apiFetch } from '../../services/apiClient';
import { cn } from '../../utils/cn';
import { STUDENT_NAV_ITEMS } from './StudentDashboardPage';

interface UploadedDocInfo {
  id: string;
  kind: 'PHOTO' | 'ID_FRONT' | 'ID_BACK';
  idProofType: string | null;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  downloadUrl?: string;
  updatedAt?: string;
}

interface StudentProfileResponse {
  success: boolean;
  message?: string;
  user: {
    id: string;
    studentRegId: string | null;
    fullName: string;
    email: string;
    createdAt: string;
    updatedAt: string;
  };
  profile: {
    fullName: string;
    gender: string;
    dateOfBirth: string | null;
    email: string;
    mobileNumber: string;
    whatsappSameAsMobile: boolean;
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
    privacyAcknowledged: boolean;
    completionPercentage: number;
    isComplete: boolean;
    updatedAt: string;
  } | null;
  documents: {
    photo: UploadedDocInfo | null;
    idFront: UploadedDocInfo | null;
    idBack: UploadedDocInfo | null;
  };
}

export default function StudentProfilePage() {
  const { refreshUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [hasSavedProfile, setHasSavedProfile] = useState(false);
  const [serverData, setServerData] = useState<StudentProfileResponse | null>(
    null,
  );
  const [previewDoc, setPreviewDoc] = useState<PreviewDocumentState | null>(
    null,
  );
  const [docs, setDocs] = useState<{
    photo: UploadedDocInfo | null;
    idFront: UploadedDocInfo | null;
    idBack: UploadedDocInfo | null;
  }>({ photo: null, idFront: null, idBack: null });

  const [uploadProgress, setUploadProgress] = useState<
    Record<'PHOTO' | 'ID_FRONT' | 'ID_BACK', number | null>
  >({ PHOTO: null, ID_FRONT: null, ID_BACK: null });
  const [uploadError, setUploadError] = useState('');
  const [modalState, setModalState] = useState<ProfileModalState | null>(null);
  const [submitState, setSubmitState] = useState<
    | { status: 'idle' }
    | { status: 'submitting' }
    | { status: 'success'; message: string }
    | { status: 'error'; message: string }
  >({ status: 'idle' });

  const {
    control,
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<StudentProfileInput>({
    resolver: zodResolver(studentProfileSchema) as never,
    mode: 'onBlur',
    shouldFocusError: false,
    defaultValues: {
      fullName: '',
      gender: '',
      dateOfBirth: '',
      email: '',
      mobileNumber: '',
      whatsappSameAsMobile: false,
      whatsappNumber: '',
      residentialAddress: '',
      villageCity: '',
      taluka: '',
      district: '',
      state: 'Maharashtra',
      pinCode: '',
      idProofType: '',
      preparingFor: '',
      preparingForOther: '',
      highestEducation: '',
      highestEducationOther: '',
      courseName: '',
      institutionName: '',
      completionYear: '',
      privacyAcknowledged: false,
    },
  });

  const populateFormFromResponse = useCallback(
    (res: StudentProfileResponse) => {
      const p = res.profile;
      const dob = p?.dateOfBirth ? p.dateOfBirth.slice(0, 10) : '';
      reset({
        fullName: p?.fullName || res.user.fullName || '',
        gender: p?.gender || '',
        dateOfBirth: dob,
        email: p?.email || res.user.email || '',
        mobileNumber: p?.mobileNumber || '',
        whatsappSameAsMobile: p?.whatsappSameAsMobile ?? false,
        whatsappNumber: p?.whatsappNumber || '',
        residentialAddress: p?.residentialAddress || '',
        villageCity: p?.villageCity || '',
        taluka: p?.taluka || '',
        district: p?.district || '',
        state: p?.state || 'Maharashtra',
        pinCode: p?.pinCode || '',
        idProofType: p?.idProofType || '',
        preparingFor: p?.preparingFor || '',
        preparingForOther: p?.preparingForOther || '',
        highestEducation: p?.highestEducation || '',
        highestEducationOther: p?.highestEducationOther || '',
        courseName: p?.courseName || '',
        institutionName: p?.institutionName || '',
        completionYear: p?.completionYear || '',
        privacyAcknowledged: p?.privacyAcknowledged ?? false,
      });
    },
    [reset],
  );

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<StudentProfileResponse>('/api/student/profile');
      setServerData(res);
      setDocs(res.documents);
      const exists = Boolean(res.profile);
      setHasSavedProfile(exists);
      setIsEditing(!exists);
      populateFormFromResponse(res);
    } catch (err) {
      setSubmitState({
        status: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to load your student profile.',
      });
    } finally {
      setLoading(false);
    }
  }, [populateFormFromResponse]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const mobileNumber = watch('mobileNumber');
  const whatsappSame = watch('whatsappSameAsMobile');
  const idProofType = watch('idProofType');
  const preparingFor = watch('preparingFor');
  const highestEducation = watch('highestEducation');

  useEffect(() => {
    if (whatsappSame) {
      setValue('whatsappNumber', mobileNumber, { shouldValidate: true });
    }
  }, [mobileNumber, whatsappSame, setValue]);

  const requiresBackUpload =
    idProofType && idProofType in ID_PROOF_REQUIRES_BACK
      ? ID_PROOF_REQUIRES_BACK[
          idProofType as (typeof ID_PROOF_OPTIONS)[number]
        ]
      : false;

  const showUploadError = (msg: string) => {
    setUploadError(msg);
    setModalState({
      type: 'error',
      title: 'Document Upload Failed',
      message: msg,
    });
  };

  const handleFileUpload = (
    kind: 'PHOTO' | 'ID_FRONT' | 'ID_BACK',
    file: File | undefined,
  ) => {
    if (!file) return;
    setUploadError('');

    const maxBytes = 5 * 1024 * 1024;
    if (file.size > maxBytes) {
      showUploadError('File size must be 5 MB or less.');
      return;
    }

    const allowedTypes =
      kind === 'PHOTO'
        ? ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
        : ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'];

    if (!allowedTypes.includes(file.type)) {
      showUploadError(
        kind === 'PHOTO'
          ? 'Profile photo must be JPG, JPEG, PNG, or WebP.'
          : 'Identity document must be JPG, JPEG, PNG, or PDF.',
      );
      return;
    }

    const formData = new FormData();
    formData.append('kind', kind);
    if (kind !== 'PHOTO' && idProofType) {
      formData.append('idProofType', idProofType);
    }
    formData.append('file', file);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/student/upload');
    xhr.withCredentials = true;

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const pct = Math.round((event.loaded / event.total) * 100);
        setUploadProgress((prev) => ({ ...prev, [kind]: pct }));
      }
    };

    xhr.onload = () => {
      setUploadProgress((prev) => ({ ...prev, [kind]: null }));
      try {
        const parsed = JSON.parse(xhr.responseText) as {
          success: boolean;
          message?: string;
          document?: UploadedDocInfo;
        };
        if (xhr.status >= 200 && xhr.status < 300 && parsed.document) {
          const doc = parsed.document;
          setDocs((prev) => ({
            ...prev,
            ...(kind === 'PHOTO'
              ? { photo: doc }
              : kind === 'ID_FRONT'
                ? { idFront: doc }
                : { idBack: doc }),
          }));
          void refreshUser();
        } else {
          showUploadError(parsed.message || 'Upload failed.');
        }
      } catch {
        showUploadError('Upload failed. Please try again.');
      }
    };

    xhr.onerror = () => {
      setUploadProgress((prev) => ({ ...prev, [kind]: null }));
      showUploadError('Network error during file upload.');
    };

    xhr.send(formData);
  };

  const handleRemoveFile = async (kind: 'PHOTO' | 'ID_FRONT' | 'ID_BACK') => {
    setUploadError('');
    try {
      await apiFetch(`/api/student/upload/${kind}`, { method: 'DELETE' });
      setDocs((prev) => ({
        ...prev,
        ...(kind === 'PHOTO'
          ? { photo: null }
          : kind === 'ID_FRONT'
            ? { idFront: null }
            : { idBack: null }),
      }));
      await refreshUser();
    } catch (err) {
      showUploadError(
        err instanceof Error ? err.message : 'Unable to remove file.',
      );
    }
  };

  const onInvalid = (fieldErrors: FieldErrors<StudentProfileInput>) => {
    if (submitState.status === 'submitting') return;
    const details = formatFieldErrorList(fieldErrors);
    if (!docs.photo) {
      details.push('Profile Photograph: Please upload your profile photograph in Section A.');
    }
    if (!docs.idFront) {
      details.push('Identity Document (Front): Please upload the front side in Section D.');
    }
    if (requiresBackUpload && !docs.idBack) {
      details.push(`Identity Document (Back): Please upload the back side of your ${idProofType} in Section D.`);
    }
    setModalState({
      type: 'error',
      title: 'Please Check Your Profile Details',
      message:
        'Some required fields are missing or invalid. Please review the details below and try again.',
      details,
    });
  };

  const onSubmit = async (values: StudentProfileInput) => {
    if (submitState.status === 'submitting') return;
    setUploadError('');

    const missingDocs: string[] = [];
    if (!docs.photo) {
      missingDocs.push(
        'Profile Photograph: Please upload your profile photograph in Section A.',
      );
    }
    if (!docs.idFront) {
      missingDocs.push(
        'Identity Document (Front): Please upload the front side of your selected identity document in Section D.',
      );
    }
    if (requiresBackUpload && !docs.idBack) {
      missingDocs.push(
        `Identity Document (Back): Please upload the back side of your ${values.idProofType} in Section D.`,
      );
    }
    if (missingDocs.length > 0) {
      setModalState({
        type: 'error',
        title: 'Missing Required Documents',
        message: 'Please upload the required document(s) before saving your profile:',
        details: missingDocs,
      });
      return;
    }

    setSubmitState({ status: 'submitting' });
    try {
      const res = await apiFetch<StudentProfileResponse>(
        '/api/student/profile',
        {
          method: 'PUT',
          body: JSON.stringify(values),
        },
      );
      setServerData(res);
      setDocs(res.documents);
      setHasSavedProfile(true);
      setIsEditing(false);
      populateFormFromResponse(res);
      await refreshUser();
      setSubmitState({ status: 'idle' });
      setModalState({
        type: 'success',
        title: 'Profile Saved Successfully!',
        message: 'Your profile information has been updated successfully.',
      });
    } catch (err) {
      const apiErr = err as ApiError;
      const details = formatBackendErrors(apiErr?.errors);
      setSubmitState({ status: 'idle' });
      setModalState({
        type: 'error',
        title: 'Unable to Save Profile',
        message:
          err instanceof Error
            ? err.message
            : 'Failed to save profile. Please try again.',
        ...(details.length > 0 ? { details } : {}),
      });
    }
  };

  const inputClass =
    'mt-1.5 block min-h-[46px] w-full rounded-xl border bg-[#FFFFFF] px-3.5 py-2 text-sm text-[#29384C] placeholder:text-[#64748B]/70 focus:outline-none focus:ring-3';

  if (loading) {
    return (
      <DashboardLayout title="My Profile" navItems={STUDENT_NAV_ITEMS}>
        <div className="space-y-4">
          <div className="h-32 animate-pulse rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF]" />
          <div className="h-64 animate-pulse rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF]" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title="My Profile" navItems={STUDENT_NAV_ITEMS}>
      <div className="space-y-6">
        {/* Read-Only Profile View after saving */}
        {hasSavedProfile && !isEditing && serverData?.profile ? (
          <div className="space-y-6">
            <div className="flex flex-col justify-between gap-4 rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6 sm:flex-row sm:items-center">
              <div className="flex items-center gap-4">
                <UserAvatar
                  src={docs.photo?.url}
                  name={serverData.profile.fullName}
                  shape="circle"
                  sizeClass="h-20 w-20"
                  iconClass="h-9 w-9"
                />
                <div>
                  <span className="inline-block rounded-lg bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-semibold text-[#059669]">
                    {serverData.profile.completionPercentage}% Complete
                  </span>
                  <h2 className="mt-1.5 text-xl font-bold text-[#29384C]">
                    {serverData.profile.fullName}
                  </h2>
                  <p className="text-xs font-medium text-[#64748B]">
                    Student ID:{' '}
                    <span className="font-semibold text-[#29384C]">
                      {serverData.user.studentRegId}
                    </span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSubmitState({ status: 'idle' });
                  setIsEditing(true);
                }}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#477BC4] px-5 py-2.5 text-sm font-semibold text-[#FFFFFF] transition-colors hover:bg-[#3666AB]"
              >
                <Edit3 className="h-4 w-4" aria-hidden="true" />
                <span>Edit Profile</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
                <h3 className="text-base font-semibold text-[#29384C]">
                  Personal Information
                </h3>
                <dl className="mt-4 space-y-3 text-sm">
                  <div className="flex justify-between gap-4 border-b border-[#E3EAF2] pb-2">
                    <dt className="text-[#64748B]">Full Name</dt>
                    <dd className="font-medium text-[#29384C]">
                      {serverData.profile.fullName}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 border-b border-[#E3EAF2] pb-2">
                    <dt className="text-[#64748B]">Gender</dt>
                    <dd className="font-medium text-[#29384C]">
                      {serverData.profile.gender}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 border-b border-[#E3EAF2] pb-2">
                    <dt className="text-[#64748B]">Date of Birth</dt>
                    <dd className="font-medium text-[#29384C]">
                      {serverData.profile.dateOfBirth
                        ? new Date(
                            serverData.profile.dateOfBirth,
                          ).toLocaleDateString('en-IN')
                        : '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 border-b border-[#E3EAF2] pb-2">
                    <dt className="text-[#64748B]">Email Address</dt>
                    <dd className="font-medium text-[#29384C]">
                      {serverData.profile.email}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 border-b border-[#E3EAF2] pb-2">
                    <dt className="text-[#64748B]">Mobile Number</dt>
                    <dd className="font-medium text-[#29384C]">
                      {serverData.profile.mobileNumber}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#64748B]">WhatsApp Number</dt>
                    <dd className="font-medium text-[#29384C]">
                      {serverData.profile.whatsappNumber}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
                <h3 className="text-base font-semibold text-[#29384C]">
                  Residential Address
                </h3>
                <dl className="mt-4 space-y-3 text-sm">
                  <div className="border-b border-[#E3EAF2] pb-2">
                    <dt className="text-[#64748B]">Full Residential Address</dt>
                    <dd className="mt-1 font-medium text-[#29384C]">
                      {serverData.profile.residentialAddress}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 border-b border-[#E3EAF2] pb-2">
                    <dt className="text-[#64748B]">Village / City</dt>
                    <dd className="font-medium text-[#29384C]">
                      {serverData.profile.villageCity}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 border-b border-[#E3EAF2] pb-2">
                    <dt className="text-[#64748B]">Taluka &amp; District</dt>
                    <dd className="font-medium text-[#29384C]">
                      {serverData.profile.taluka}, {serverData.profile.district}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#64748B]">State &amp; PIN Code</dt>
                    <dd className="font-medium text-[#29384C]">
                      {serverData.profile.state} – {serverData.profile.pinCode}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
                <h3 className="text-base font-semibold text-[#29384C]">
                  Examination &amp; Education
                </h3>
                <dl className="mt-4 space-y-3 text-sm">
                  <div className="flex justify-between gap-4 border-b border-[#E3EAF2] pb-2">
                    <dt className="text-[#64748B]">Preparing For</dt>
                    <dd className="font-medium text-[#29384C]">
                      {serverData.profile.preparingForOther ||
                        serverData.profile.preparingFor}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 border-b border-[#E3EAF2] pb-2">
                    <dt className="text-[#64748B]">Highest Education</dt>
                    <dd className="font-medium text-[#29384C]">
                      {serverData.profile.highestEducationOther ||
                        serverData.profile.highestEducation}
                    </dd>
                  </div>
                  {serverData.profile.courseName ? (
                    <div className="flex justify-between gap-4 border-b border-[#E3EAF2] pb-2">
                      <dt className="text-[#64748B]">Course / Degree</dt>
                      <dd className="font-medium text-[#29384C]">
                        {serverData.profile.courseName}
                      </dd>
                    </div>
                  ) : null}
                  {serverData.profile.institutionName ? (
                    <div className="flex justify-between gap-4 border-b border-[#E3EAF2] pb-2">
                      <dt className="text-[#64748B]">Institution</dt>
                      <dd className="font-medium text-[#29384C]">
                        {serverData.profile.institutionName}
                      </dd>
                    </div>
                  ) : null}
                  {serverData.profile.completionYear ? (
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#64748B]">Year of Completion</dt>
                      <dd className="font-medium text-[#29384C]">
                        {serverData.profile.completionYear}
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </div>

              <div className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
                <h3 className="text-base font-semibold text-[#29384C]">
                  Identity Verification Document
                </h3>
                <p className="mt-1 text-xs text-[#64748B]">
                  Document Type:{' '}
                  <span className="font-semibold text-[#29384C]">
                    {serverData.profile.idProofType}
                  </span>
                </p>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {docs.idFront ? (
                    <DocumentPreviewCard
                      label={`${serverData.profile.idProofType} – Front Side`}
                      doc={docs.idFront}
                      onView={() =>
                        setPreviewDoc({
                          title: `${serverData.profile!.idProofType} – Front Side`,
                          url: docs.idFront!.url,
                          mimeType: docs.idFront!.mimeType,
                          downloadUrl: docs.idFront!.downloadUrl,
                        })
                      }
                    />
                  ) : null}
                  {docs.idBack ? (
                    <DocumentPreviewCard
                      label={`${serverData.profile.idProofType} – Back Side`}
                      doc={docs.idBack}
                      onView={() =>
                        setPreviewDoc({
                          title: `${serverData.profile!.idProofType} – Back Side`,
                          url: docs.idBack!.url,
                          mimeType: docs.idBack!.mimeType,
                          downloadUrl: docs.idBack!.downloadUrl,
                        })
                      }
                    />
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Edit / Complete Profile Form (Sections A–G) */
          <form
            onSubmit={handleSubmit(onSubmit, onInvalid)}
            noValidate
            className="space-y-6"
          >
            {uploadError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3.5 text-xs text-[#991B1B]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{uploadError}</span>
              </div>
            ) : null}

            {/* Section A – Profile Photograph */}
            <section className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
              <h2 className="text-base font-semibold text-[#29384C]">
                Section A – Profile Photograph
              </h2>
              <p className="mt-1 text-xs text-[#64748B]">
                Accepted formats: JPG, JPEG, PNG, WebP (Max 5 MB).
              </p>

              <div className="mt-4 flex flex-col items-start gap-5 sm:flex-row sm:items-center">
                <UserAvatar
                  src={docs.photo?.url}
                  name={serverData?.profile?.fullName || serverData?.user.fullName}
                  shape="circle"
                  sizeClass="h-24 w-24"
                  iconClass="h-9 w-9"
                />

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-[#477BC4] px-4 py-2 text-xs font-semibold text-[#FFFFFF] transition-colors hover:bg-[#3666AB]">
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {docs.photo ? 'Change Photo' : 'Upload Profile Photo'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/jpg,image/png,image/webp"
                        className="sr-only"
                        onChange={(e) =>
                          handleFileUpload('PHOTO', e.target.files?.[0])
                        }
                      />
                    </label>

                    {docs.photo ? (
                      <button
                        type="button"
                        onClick={() => handleRemoveFile('PHOTO')}
                        className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-3.5 py-2 text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Remove Photo</span>
                      </button>
                    ) : null}
                  </div>

                  {uploadProgress.PHOTO !== null ? (
                    <div className="w-48">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E4EDFA]">
                        <div
                          className="h-full bg-[#477BC4] transition-all"
                          style={{ width: `${uploadProgress.PHOTO}%` }}
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </section>

            {/* Section B – Personal Information */}
            <section className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
              <h2 className="text-base font-semibold text-[#29384C]">
                Section B – Personal Information
              </h2>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {/* 1. Full Name */}
                <div>
                  <label
                    htmlFor="profile-fullName"
                    className="block text-sm font-medium text-[#29384C]"
                  >
                    1. Full Name <span className="text-[#477BC4]">*</span>
                  </label>
                  <input
                    id="profile-fullName"
                    type="text"
                    {...register('fullName')}
                    className={cn(
                      inputClass,
                      errors.fullName
                        ? 'border-[#DC2626] focus:ring-[#FEE2E2]'
                        : 'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                    )}
                  />
                  {errors.fullName ? (
                    <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                      {errors.fullName.message}
                    </p>
                  ) : null}
                </div>

                {/* 2. Gender */}
                <div>
                  <label
                    id="profile-gender-label"
                    htmlFor="profile-gender"
                    className="block text-sm font-medium text-[#29384C]"
                  >
                    2. Gender <span className="text-[#477BC4]">*</span>
                  </label>
                  <Controller
                    name="gender"
                    control={control}
                    render={({ field }) => (
                      <CustomSelect
                        id="profile-gender"
                        labelId="profile-gender-label"
                        value={field.value}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        options={GENDER_OPTIONS}
                        placeholder="Select gender"
                        hasError={Boolean(errors.gender)}
                      />
                    )}
                  />
                  {errors.gender ? (
                    <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                      {errors.gender.message}
                    </p>
                  ) : null}
                </div>

                {/* 3. Date of Birth */}
                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-[#29384C]">
                    3. Date of Birth <span className="text-[#477BC4]">*</span>
                  </label>
                  <Controller
                    name="dateOfBirth"
                    control={control}
                    render={({ field }) => (
                      <DateOfBirthPicker
                        value={field.value}
                        onChange={field.onChange}
                        hasError={Boolean(errors.dateOfBirth)}
                      />
                    )}
                  />
                  {errors.dateOfBirth ? (
                    <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                      {errors.dateOfBirth.message}
                    </p>
                  ) : null}
                </div>

                {/* 4. Email Address */}
                <div>
                  <label
                    htmlFor="profile-email"
                    className="block text-sm font-medium text-[#29384C]"
                  >
                    4. Email Address <span className="text-[#477BC4]">*</span>
                  </label>
                  <input
                    id="profile-email"
                    type="email"
                    {...register('email')}
                    className={cn(
                      inputClass,
                      errors.email
                        ? 'border-[#DC2626] focus:ring-[#FEE2E2]'
                        : 'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                    )}
                  />
                  {errors.email ? (
                    <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                      {errors.email.message}
                    </p>
                  ) : null}
                </div>

                {/* 5. Mobile Number */}
                <div>
                  <label
                    htmlFor="profile-mobile"
                    className="block text-sm font-medium text-[#29384C]"
                  >
                    5. Mobile Number <span className="text-[#477BC4]">*</span>
                  </label>
                  <input
                    id="profile-mobile"
                    type="tel"
                    inputMode="tel"
                    placeholder="+91 9876543210"
                    {...register('mobileNumber')}
                    className={cn(
                      inputClass,
                      errors.mobileNumber
                        ? 'border-[#DC2626] focus:ring-[#FEE2E2]'
                        : 'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                    )}
                  />
                  {errors.mobileNumber ? (
                    <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                      {errors.mobileNumber.message}
                    </p>
                  ) : null}
                </div>

                {/* 6. WhatsApp Number */}
                <div className="sm:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="profile-whatsapp"
                      className="block text-sm font-medium text-[#29384C]"
                    >
                      6. WhatsApp Number <span className="text-[#477BC4]">*</span>
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#29384C]">
                      <input
                        type="checkbox"
                        {...register('whatsappSameAsMobile')}
                        className="h-4 w-4 rounded border-[#E3EAF2] accent-[#477BC4]"
                      />
                      <span>WhatsApp number is the same as mobile number.</span>
                    </label>
                  </div>
                  <input
                    id="profile-whatsapp"
                    type="tel"
                    inputMode="tel"
                    readOnly={whatsappSame}
                    placeholder="+91 9876543210"
                    {...register('whatsappNumber')}
                    className={cn(
                      inputClass,
                      whatsappSame && 'bg-[#F4F8FF]/70 text-[#64748B]',
                      errors.whatsappNumber
                        ? 'border-[#DC2626] focus:ring-[#FEE2E2]'
                        : 'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                    )}
                  />
                  {errors.whatsappNumber ? (
                    <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                      {errors.whatsappNumber.message}
                    </p>
                  ) : null}
                </div>
              </div>
            </section>

            {/* Section C – Residential Address */}
            <section className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
              <h2 className="text-base font-semibold text-[#29384C]">
                Section C – Residential Address
              </h2>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="profile-address"
                    className="block text-sm font-medium text-[#29384C]"
                  >
                    1. Full Residential Address{' '}
                    <span className="text-[#477BC4]">*</span>
                  </label>
                  <textarea
                    id="profile-address"
                    rows={2}
                    placeholder="House / Flat No., Street, Landmark"
                    {...register('residentialAddress')}
                    className={cn(
                      'mt-1.5 block w-full rounded-xl border bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#29384C] focus:outline-none focus:ring-3',
                      errors.residentialAddress
                        ? 'border-[#DC2626] focus:ring-[#FEE2E2]'
                        : 'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                    )}
                  />
                  {errors.residentialAddress ? (
                    <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                      {errors.residentialAddress.message}
                    </p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="profile-villageCity"
                    className="block text-sm font-medium text-[#29384C]"
                  >
                    2. Village / City <span className="text-[#477BC4]">*</span>
                  </label>
                  <input
                    id="profile-villageCity"
                    type="text"
                    placeholder="e.g., Rajgurunagar"
                    {...register('villageCity')}
                    className={cn(
                      inputClass,
                      errors.villageCity
                        ? 'border-[#DC2626] focus:ring-[#FEE2E2]'
                        : 'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                    )}
                  />
                  {errors.villageCity ? (
                    <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                      {errors.villageCity.message}
                    </p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="profile-taluka"
                    className="block text-sm font-medium text-[#29384C]"
                  >
                    3. Taluka <span className="text-[#477BC4]">*</span>
                  </label>
                  <input
                    id="profile-taluka"
                    type="text"
                    placeholder="e.g., Khed"
                    {...register('taluka')}
                    className={cn(
                      inputClass,
                      errors.taluka
                        ? 'border-[#DC2626] focus:ring-[#FEE2E2]'
                        : 'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                    )}
                  />
                  {errors.taluka ? (
                    <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                      {errors.taluka.message}
                    </p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="profile-district"
                    className="block text-sm font-medium text-[#29384C]"
                  >
                    4. District <span className="text-[#477BC4]">*</span>
                  </label>
                  <input
                    id="profile-district"
                    type="text"
                    placeholder="e.g., Pune"
                    {...register('district')}
                    className={cn(
                      inputClass,
                      errors.district
                        ? 'border-[#DC2626] focus:ring-[#FEE2E2]'
                        : 'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                    )}
                  />
                  {errors.district ? (
                    <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                      {errors.district.message}
                    </p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="profile-state"
                    className="block text-sm font-medium text-[#29384C]"
                  >
                    5. State <span className="text-[#477BC4]">*</span>
                  </label>
                  <input
                    id="profile-state"
                    type="text"
                    {...register('state')}
                    className={cn(
                      inputClass,
                      errors.state
                        ? 'border-[#DC2626] focus:ring-[#FEE2E2]'
                        : 'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                    )}
                  />
                  {errors.state ? (
                    <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                      {errors.state.message}
                    </p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="profile-pinCode"
                    className="block text-sm font-medium text-[#29384C]"
                  >
                    6. PIN Code <span className="text-[#477BC4]">*</span>
                  </label>
                  <input
                    id="profile-pinCode"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="410505"
                    {...register('pinCode')}
                    className={cn(
                      inputClass,
                      errors.pinCode
                        ? 'border-[#DC2626] focus:ring-[#FEE2E2]'
                        : 'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                    )}
                  />
                  {errors.pinCode ? (
                    <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                      {errors.pinCode.message}
                    </p>
                  ) : null}
                </div>
              </div>
            </section>

            {/* Section D – Identity Verification Document */}
            <section className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#477BC4]" />
                <div>
                  <h2 className="text-base font-semibold text-[#29384C]">
                    Section D – Identity Verification Document
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                    If uploading Aadhaar, please prefer a masked Aadhaar (with
                    first 8 digits hidden) or choose PAN Card, Driving Licence,
                    or Voter ID Card. Documents are stored privately and
                    accessible only to you and authorized Sankalp Library
                    administrators. Accepted formats: JPG, JPEG, PNG, PDF (Max 5
                    MB).
                  </p>
                </div>
              </div>

              <div className="mt-4 max-w-md">
                <label
                  id="profile-idProof-label"
                  htmlFor="profile-idProof"
                  className="block text-sm font-medium text-[#29384C]"
                >
                  Select ID Proof <span className="text-[#477BC4]">*</span>
                </label>
                <Controller
                  name="idProofType"
                  control={control}
                  render={({ field }) => (
                    <CustomSelect
                      id="profile-idProof"
                      labelId="profile-idProof-label"
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      options={ID_PROOF_OPTIONS}
                      placeholder="Select ID Proof"
                      hasError={Boolean(errors.idProofType)}
                    />
                  )}
                />
                {errors.idProofType ? (
                  <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                    {errors.idProofType.message}
                  </p>
                ) : null}
              </div>

              {idProofType ? (
                <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <DocumentUploadBox
                    title={`${idProofType} – Front Side`}
                    doc={docs.idFront}
                    progress={uploadProgress.ID_FRONT}
                    onUpload={(file) => handleFileUpload('ID_FRONT', file)}
                    onRemove={() => handleRemoveFile('ID_FRONT')}
                    onView={() =>
                      docs.idFront &&
                      setPreviewDoc({
                        title: `${idProofType} – Front Side`,
                        url: docs.idFront.url,
                        mimeType: docs.idFront.mimeType,
                        downloadUrl: docs.idFront.downloadUrl,
                      })
                    }
                  />

                  {requiresBackUpload ? (
                    <DocumentUploadBox
                      title={`${idProofType} – Back Side`}
                      doc={docs.idBack}
                      progress={uploadProgress.ID_BACK}
                      onUpload={(file) => handleFileUpload('ID_BACK', file)}
                      onRemove={() => handleRemoveFile('ID_BACK')}
                      onView={() =>
                        docs.idBack &&
                        setPreviewDoc({
                          title: `${idProofType} – Back Side`,
                          url: docs.idBack.url,
                          mimeType: docs.idBack.mimeType,
                          downloadUrl: docs.idBack.downloadUrl,
                        })
                      }
                    />
                  ) : null}
                </div>
              ) : null}
            </section>

            {/* Section E – Competitive Examination Preparation */}
            <section className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
              <h2 className="text-base font-semibold text-[#29384C]">
                Section E – Competitive Examination Preparation
              </h2>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label
                    id="profile-exam-label"
                    htmlFor="profile-exam"
                    className="block text-sm font-medium text-[#29384C]"
                  >
                    Which examination are you preparing for?{' '}
                    <span className="text-[#477BC4]">*</span>
                  </label>
                  <Controller
                    name="preparingFor"
                    control={control}
                    render={({ field }) => (
                      <CustomSelect
                        id="profile-exam"
                        labelId="profile-exam-label"
                        value={field.value}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        options={EXAM_OPTIONS}
                        placeholder="Select examination"
                        hasError={Boolean(errors.preparingFor)}
                      />
                    )}
                  />
                  {errors.preparingFor ? (
                    <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                      {errors.preparingFor.message}
                    </p>
                  ) : null}
                </div>

                {preparingFor === 'Other' ||
                preparingFor === 'Other Competitive Examination' ? (
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="profile-preparingForOther"
                      className="block text-sm font-medium text-[#29384C]"
                    >
                      Specify Examination Name{' '}
                      <span className="text-[#477BC4]">*</span>
                    </label>
                    <input
                      id="profile-preparingForOther"
                      type="text"
                      placeholder="Enter examination name"
                      {...register('preparingForOther')}
                      className={cn(
                        inputClass,
                        errors.preparingForOther
                          ? 'border-[#DC2626] focus:ring-[#FEE2E2]'
                          : 'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                      )}
                    />
                    {errors.preparingForOther ? (
                      <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                        {errors.preparingForOther.message}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </section>

            {/* Section F – Educational Information */}
            <section className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
              <h2 className="text-base font-semibold text-[#29384C]">
                Section F – Educational Information
              </h2>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    id="profile-edu-label"
                    htmlFor="profile-edu"
                    className="block text-sm font-medium text-[#29384C]"
                  >
                    Highest Completed Education{' '}
                    <span className="text-[#477BC4]">*</span>
                  </label>
                  <Controller
                    name="highestEducation"
                    control={control}
                    render={({ field }) => (
                      <CustomSelect
                        id="profile-edu"
                        labelId="profile-edu-label"
                        value={field.value}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        options={EDUCATION_OPTIONS}
                        placeholder="Select highest education"
                        hasError={Boolean(errors.highestEducation)}
                      />
                    )}
                  />
                  {errors.highestEducation ? (
                    <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                      {errors.highestEducation.message}
                    </p>
                  ) : null}
                </div>

                {highestEducation === 'Other' ? (
                  <div>
                    <label
                      htmlFor="profile-eduOther"
                      className="block text-sm font-medium text-[#29384C]"
                    >
                      Specify Education <span className="text-[#477BC4]">*</span>
                    </label>
                    <input
                      id="profile-eduOther"
                      type="text"
                      placeholder="Enter education qualification"
                      {...register('highestEducationOther')}
                      className={cn(
                        inputClass,
                        errors.highestEducationOther
                          ? 'border-[#DC2626] focus:ring-[#FEE2E2]'
                          : 'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                      )}
                    />
                    {errors.highestEducationOther ? (
                      <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                        {errors.highestEducationOther.message}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                <div>
                  <label
                    htmlFor="profile-courseName"
                    className="block text-sm font-medium text-[#29384C]"
                  >
                    Course / Degree Name{' '}
                    <span className="text-xs font-normal text-[#64748B]">
                      (Optional)
                    </span>
                  </label>
                  <input
                    id="profile-courseName"
                    type="text"
                    placeholder="e.g., B.Sc. / B.A. / B.Com"
                    {...register('courseName')}
                    className={cn(
                      inputClass,
                      'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                    )}
                  />
                </div>

                <div>
                  <label
                    htmlFor="profile-institutionName"
                    className="block text-sm font-medium text-[#29384C]"
                  >
                    School / College / University Name{' '}
                    <span className="text-xs font-normal text-[#64748B]">
                      (Optional)
                    </span>
                  </label>
                  <input
                    id="profile-institutionName"
                    type="text"
                    placeholder="Enter institution name"
                    {...register('institutionName')}
                    className={cn(
                      inputClass,
                      'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                    )}
                  />
                </div>

                <div>
                  <label
                    htmlFor="profile-completionYear"
                    className="block text-sm font-medium text-[#29384C]"
                  >
                    Year of Completion{' '}
                    <span className="text-xs font-normal text-[#64748B]">
                      (Optional)
                    </span>
                  </label>
                  <input
                    id="profile-completionYear"
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="e.g., 2024"
                    {...register('completionYear')}
                    className={cn(
                      inputClass,
                      errors.completionYear
                        ? 'border-[#DC2626] focus:ring-[#FEE2E2]'
                        : 'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                    )}
                  />
                  {errors.completionYear ? (
                    <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                      {errors.completionYear.message}
                    </p>
                  ) : null}
                </div>
              </div>
            </section>

            {/* Section G – Privacy Acknowledgement & Save */}
            <section className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
              <label className="flex cursor-pointer items-start gap-3 text-sm text-[#29384C]">
                <input
                  type="checkbox"
                  {...register('privacyAcknowledged')}
                  className="mt-1 h-4 w-4 shrink-0 rounded border-[#E3EAF2] accent-[#477BC4]"
                />
                <span className="leading-relaxed">
                  I acknowledge the{' '}
                  <a
                    href="/privacy-policy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-[#477BC4] underline"
                  >
                    Privacy Notice
                  </a>{' '}
                  and consent to Sankalp Library collecting and securely storing
                  my profile details and identity verification document solely
                  for student registration and library administration.
                </span>
              </label>
              {errors.privacyAcknowledged ? (
                <p role="alert" className="mt-2 text-xs text-[#DC2626]">
                  {errors.privacyAcknowledged.message}
                </p>
              ) : null}

              <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
                {hasSavedProfile ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (serverData) populateFormFromResponse(serverData);
                      setIsEditing(false);
                      setSubmitState({ status: 'idle' });
                    }}
                    className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-5 py-2.5 text-sm font-semibold text-[#29384C] hover:bg-[#F4F8FF]"
                  >
                    Cancel
                  </button>
                ) : null}

                <button
                  type="submit"
                  disabled={submitState.status === 'submitting'}
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#477BC4] px-6 py-2.5 text-sm font-semibold text-[#FFFFFF] shadow-[0_8px_20px_rgba(71,123,196,0.24)] transition-colors hover:bg-[#3666AB] disabled:opacity-70"
                >
                  {submitState.status === 'submitting' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {hasSavedProfile ? 'Update Profile' : 'Save Profile'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </section>
          </form>
        )}
      </div>

      <DocumentPreviewModal
        doc={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />
      <ProfileStatusModal
        modal={modalState}
        onClose={() => setModalState(null)}
      />
    </DashboardLayout>
  );
}

function formatUploadDateIst(iso?: string): string {
  if (!iso) return 'Uploaded';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(iso));
}

function DocumentUploadBox({
  title,
  doc,
  progress,
  onUpload,
  onRemove,
  onView,
}: {
  title: string;
  doc: UploadedDocInfo | null;
  progress: number | null;
  onUpload: (file: File | undefined) => void;
  onRemove: () => void;
  onView: () => void;
}) {
  const [imgFailedUrl, setImgFailedUrl] = useState<string | null>(null);
  const imgBroken = Boolean(doc && imgFailedUrl === doc.url);

  return (
    <div className="rounded-2xl border border-[#E3EAF2] bg-[#F4F8FF]/45 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-[#29384C]">{title}</p>
        {doc ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D]">
            <CheckCircle2 className="h-3 w-3" />
            Document Uploaded Successfully
          </span>
        ) : null}
      </div>

      {doc ? (
        <div className="mt-3 space-y-3">
          {doc.mimeType === 'application/pdf' ? (
            <button
              type="button"
              onClick={onView}
              className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] p-3 text-left text-xs text-[#29384C] hover:border-[#477BC4]"
            >
              <FileText className="h-5 w-5 shrink-0 text-[#477BC4]" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{doc.originalName}</p>
                <p className="text-[11px] text-[#64748B]">
                  {formatUploadDateIst(doc.updatedAt)}
                </p>
              </div>
            </button>
          ) : imgBroken ? (
            <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E]">
              Document preview unavailable in storage. Please replace/re-upload
              your document.
            </div>
          ) : (
            <button
              type="button"
              onClick={onView}
              className="block w-full cursor-pointer overflow-hidden rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] p-1"
            >
              <img
                src={doc.url}
                alt={title}
                onError={() => setImgFailedUrl(doc.url)}
                className="h-36 w-full rounded-lg object-contain"
              />
            </button>
          )}

          <div className="text-[11px] text-[#64748B]">
            <span className="font-medium text-[#29384C]">
              {doc.originalName}
            </span>
            {doc.updatedAt ? ` • ${formatUploadDateIst(doc.updatedAt)}` : ''}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onView}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E3EAF2] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#29384C] hover:bg-[#F4F8FF]"
            >
              <Eye className="h-3.5 w-3.5 text-[#477BC4]" />
              <span>View Document</span>
            </button>
            {doc.downloadUrl ? (
              <a
                href={doc.downloadUrl}
                download
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E3EAF2] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#29384C] hover:bg-[#F4F8FF]"
              >
                <Download className="h-3.5 w-3.5 text-[#477BC4]" />
                <span>Download Document</span>
              </a>
            ) : null}
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E3EAF2] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#477BC4] hover:bg-[#F4F8FF]">
              <Upload className="h-3.5 w-3.5" />
              <span>Replace Document</span>
              <input
                type="file"
                accept="image/jpeg,image/jpg,image/png,application/pdf"
                className="sr-only"
                onChange={(e) => {
                  onUpload(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
            <button
              type="button"
              onClick={onRemove}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E3EAF2] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Remove Document</span>
            </button>
          </div>
        </div>
      ) : (
        <label className="mt-3 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-[#FFFFFF] px-4 py-6 text-center transition-colors hover:border-[#477BC4]">
          <Upload className="h-5 w-5 text-[#477BC4]" />
          <span className="mt-2 text-xs font-semibold text-[#29384C]">
            Upload Document
          </span>
          <span className="mt-0.5 text-[11px] text-[#64748B]">
            JPG, PNG or PDF (max 5 MB)
          </span>
          <input
            type="file"
            accept="image/jpeg,image/jpg,image/png,application/pdf"
            className="sr-only"
            onChange={(e) => {
              onUpload(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
      )}

      {progress !== null ? (
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E4EDFA]">
          <div
            className="h-full bg-[#477BC4] transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}

function DocumentPreviewCard({
  label,
  doc,
  onView,
}: {
  label: string;
  doc: UploadedDocInfo;
  onView: () => void;
}) {
  const [imgFailedUrl, setImgFailedUrl] = useState<string | null>(null);
  const imgBroken = imgFailedUrl === doc.url;

  return (
    <div className="rounded-xl border border-[#E3EAF2] bg-[#F4F8FF]/40 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-[#29384C]">{label}</p>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#15803D]">
          <CheckCircle2 className="h-3 w-3" />
          Uploaded
        </span>
      </div>

      {doc.mimeType === 'application/pdf' ? (
        <button
          type="button"
          onClick={onView}
          className="mt-2.5 flex w-full cursor-pointer items-center gap-2 rounded-lg border border-[#E3EAF2] bg-[#FFFFFF] p-2.5 text-left text-xs font-medium text-[#477BC4] hover:border-[#477BC4]"
        >
          <FileText className="h-4 w-4 shrink-0" />
          <span className="truncate">{doc.originalName}</span>
        </button>
      ) : imgBroken ? (
        <div className="mt-2.5 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-2.5 text-[11px] text-[#92400E]">
          Document preview unavailable. Click Edit Profile to re-upload.
        </div>
      ) : (
        <button
          type="button"
          onClick={onView}
          className="mt-2.5 block w-full cursor-pointer overflow-hidden rounded-lg border border-[#E3EAF2] bg-[#FFFFFF] p-1"
        >
          <img
            src={doc.url}
            alt={label}
            onError={() => setImgFailedUrl(doc.url)}
            className="h-32 w-full rounded object-contain"
          />
        </button>
      )}

      <p className="mt-2 truncate text-[11px] text-[#64748B]">
        {doc.originalName}
        {doc.updatedAt ? ` • ${formatUploadDateIst(doc.updatedAt)}` : ''}
      </p>

      <div className="mt-2.5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onView}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E3EAF2] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#477BC4] hover:bg-[#F4F8FF]"
        >
          <Eye className="h-3 w-3" />
          <span>View Document</span>
        </button>
        {doc.downloadUrl ? (
          <a
            href={doc.downloadUrl}
            download
            className="inline-flex items-center gap-1 rounded-lg border border-[#E3EAF2] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#29384C] hover:bg-[#F4F8FF]"
          >
            <Download className="h-3 w-3 text-[#477BC4]" />
            <span>Download</span>
          </a>
        ) : null}
      </div>
    </div>
  );
}

const PROFILE_FIELD_LABELS: Record<string, string> = {
  fullName: 'Full Name',
  gender: 'Gender',
  dateOfBirth: 'Date of Birth',
  email: 'Email Address',
  mobileNumber: 'Mobile Number',
  whatsappNumber: 'WhatsApp Number',
  residentialAddress: 'Residential Address',
  villageCity: 'Village / City',
  taluka: 'Taluka',
  district: 'District',
  pinCode: 'PIN Code',
  idProofType: 'Identity Proof Type',
  idNumber: 'Identity Number',
  highestEducation: 'Highest Education',
  preparingFor: 'Preparing For',
  examOther: 'Other Exam Details',
  collegeName: 'College / Institute Name',
  parentFullName: 'Parent / Guardian Full Name',
  parentMobile: 'Parent / Guardian Mobile Number',
  parentOccupation: 'Parent / Guardian Occupation',
  privacyAcknowledged: 'Privacy & Document Declaration',
};

function formatFieldErrorList(
  fieldErrors: FieldErrors<StudentProfileInput>,
): string[] {
  const details: string[] = [];
  for (const [key, err] of Object.entries(fieldErrors)) {
    if (!err || typeof err !== 'object') continue;
    const msg =
      'message' in err && typeof err.message === 'string'
        ? err.message
        : undefined;
    if (msg) {
      const label = PROFILE_FIELD_LABELS[key] || key;
      details.push(`${label}: ${msg}`);
    }
  }
  return details;
}

function formatBackendErrors(errors?: Record<string, string[]>): string[] {
  if (!errors) return [];
  const details: string[] = [];
  for (const [key, messages] of Object.entries(errors)) {
    if (!Array.isArray(messages) || messages.length === 0) continue;
    const label = PROFILE_FIELD_LABELS[key] || key;
    details.push(`${label}: ${messages[0]}`);
  }
  return details;
}
