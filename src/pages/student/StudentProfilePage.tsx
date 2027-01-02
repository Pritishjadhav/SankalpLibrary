import { useCallback, useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  Camera,
  Edit3,
  Loader2,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { Controller, type FieldErrors, useForm } from 'react-hook-form';
import { CameraCaptureModal } from '../../components/CameraCaptureModal';
import { CustomSelect } from '../../components/CustomSelect';
import { DateOfBirthPicker } from '../../components/DateOfBirthPicker';
import {
  IdentityDocumentSection,
  type IdentityDocInfo,
} from '../../components/IdentityDocumentSection';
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
  studentProfileSchema,
} from '../../schemas/studentProfileSchema';
import type { StudentProfileInput } from '../../schemas/studentProfileSchema';
import { type ApiError, apiFetch } from '../../services/apiClient';
import { cn } from '../../utils/cn';
import type { ExtractedProfileFields } from '../../utils/documentClassifier';
import { compressImageFileIfNeeded } from '../../utils/documentOcr';
import { STUDENT_NAV_ITEMS } from './StudentDashboardPage';

interface UploadedDocInfo {
  id: string;
  kind: 'PHOTO' | 'ID_FRONT' | 'ID_BACK';
  idProofType: string | null;
  idProofName?: string | null;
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
  completion?: {
    completionPercentage: number;
    isComplete: boolean;
    completedSections: string[];
    incompleteSections: string[];
    missingFields: string[];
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
    detectedIdProofType?: string | null;
    idProofName?: string | null;
    idDetectionStatus?: string | null;
    idOcrStatus?: string | null;
    idConfirmedByStudent?: boolean;
    preparingFor: string;
    preparingForOther: string | null;
    highestEducation: string;
    highestEducationOther: string | null;
    courseName: string | null;
    institutionName: string | null;
    completionYear: string | null;
    educationOngoing?: boolean;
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
  const [cameraModal, setCameraModal] = useState<{
    open: boolean;
    target: 'PHOTO' | 'ID_FRONT' | 'ID_BACK';
  }>({ open: false, target: 'PHOTO' });
  const [pendingIdCameraFile, setPendingIdCameraFile] = useState<{
    kind: 'ID_FRONT' | 'ID_BACK';
    file: File;
  } | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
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
      detectedIdProofType: '',
      idProofName: '',
      idDetectionStatus: '',
      idOcrStatus: '',
      idConfirmedByStudent: false,
      preparingFor: '',
      preparingForOther: '',
      highestEducation: '',
      highestEducationOther: '',
      courseName: '',
      institutionName: '',
      educationOngoing: false,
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
        idProofType: p?.idProofType || res.documents.idFront?.idProofType || '',
        detectedIdProofType: p?.detectedIdProofType || '',
        idProofName: p?.idProofName || res.documents.idFront?.idProofName || '',
        idDetectionStatus: p?.idDetectionStatus || '',
        idOcrStatus: p?.idOcrStatus || '',
        idConfirmedByStudent: p?.idConfirmedByStudent ?? false,
        preparingFor: p?.preparingFor || '',
        preparingForOther: p?.preparingForOther || '',
        highestEducation: p?.highestEducation || '',
        highestEducationOther: p?.highestEducationOther || '',
        courseName: p?.courseName || '',
        institutionName: p?.institutionName || '',
        educationOngoing: p?.educationOngoing ?? false,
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
  const preparingFor = watch('preparingFor');
  const highestEducation = watch('highestEducation');
  const educationOngoing = watch('educationOngoing');
  const idProofTypeVal = watch('idProofType') || '';
  const idProofNameVal = watch('idProofName') || '';
  const detectedIdProofTypeVal = watch('detectedIdProofType') || '';
  const idDetectionStatusVal = watch('idDetectionStatus') || '';
  const idOcrStatusVal = watch('idOcrStatus') || '';
  const idConfirmedVal = watch('idConfirmedByStudent') ?? false;
  const fullNameVal = watch('fullName') || '';
  const genderVal = watch('gender') || '';
  const dobVal = watch('dateOfBirth') || '';
  const addressVal = watch('residentialAddress') || '';
  const cityVal = watch('villageCity') || '';
  const talukaVal = watch('taluka') || '';
  const districtVal = watch('district') || '';
  const stateVal = watch('state') || '';
  const pinCodeVal = watch('pinCode') || '';
  const institutionVal = watch('institutionName') || '';
  const courseVal = watch('courseName') || '';

  useEffect(() => {
    if (whatsappSame) {
      setValue('whatsappNumber', mobileNumber, { shouldValidate: true });
    }
  }, [mobileNumber, whatsappSame, setValue]);

  const showUploadError = (msg: string) => {
    setUploadError(msg);
    setModalState({
      type: 'error',
      title: 'Document Upload Failed',
      message: msg,
    });
  };

  const handleFileUpload = async (
    kind: 'PHOTO' | 'ID_FRONT' | 'ID_BACK',
    rawFile: File | undefined,
    meta?: { idProofType?: string; idProofName?: string },
  ): Promise<void> => {
    if (!rawFile) return;
    setUploadError('');

    const file =
      rawFile.type.startsWith('image/')
        ? await compressImageFileIfNeeded(rawFile, {
            maxDimension: kind === 'PHOTO' ? 900 : 1800,
            targetMaxBytes: 4.5 * 1024 * 1024,
            quality: 0.86,
          })
        : rawFile;

    const maxBytes = 5 * 1024 * 1024;
    if (file.size > maxBytes) {
      showUploadError('File size must be 5 MB or less.');
      return;
    }

    const allowedTypes =
      kind === 'PHOTO'
        ? ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
        : [
            'image/jpeg',
            'image/jpg',
            'image/png',
            'image/webp',
            'application/pdf',
          ];

    if (!allowedTypes.includes(file.type)) {
      showUploadError(
        kind === 'PHOTO'
          ? 'Profile photo must be JPG, JPEG, PNG, or WebP.'
          : 'Identity document must be JPG, JPEG, PNG, WebP, or PDF.',
      );
      return;
    }

    const formData = new FormData();
    formData.append('kind', kind);
    if (meta?.idProofType) formData.append('idProofType', meta.idProofType);
    if (meta?.idProofName) formData.append('idProofName', meta.idProofName);
    formData.append('file', file);

    await new Promise<void>((resolve) => {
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
        resolve();
      };

      xhr.onerror = () => {
        setUploadProgress((prev) => ({ ...prev, [kind]: null }));
        showUploadError('Network error during file upload.');
        resolve();
      };

      xhr.send(formData);
    });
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
      details.push('Profile Photograph: Please upload or capture your profile photograph in Section A.');
    }
    if (!docs.idFront) {
      details.push('Identity Verification Document: Please upload or capture your identity document.');
    }
    setModalState({
      type: 'error',
      title: 'Please Check Your Profile Details',
      message:
        'Some required fields are missing or invalid. Please review the details below and try again.',
      details,
    });
  };

  const handleSaveDraft = async () => {
    if (savingDraft || submitState.status === 'submitting') return;
    setSavingDraft(true);
    try {
      const values = watch();
      const res = await apiFetch<StudentProfileResponse>(
        '/api/student/profile/draft',
        {
          method: 'PUT',
          body: JSON.stringify(values),
        },
      );
      setServerData(res);
      setDocs(res.documents);
      await refreshUser();
      setModalState({
        type: 'success',
        title: 'Draft Saved',
        message: `Your profile draft has been saved (${res.completion?.completionPercentage ?? res.profile?.completionPercentage ?? 0}% complete). Complete all required fields to reach 100% before booking a seat.`,
      });
    } catch (err) {
      setModalState({
        type: 'error',
        title: 'Unable to Save Draft',
        message:
          err instanceof Error
            ? err.message
            : 'Failed to save profile draft. Please try again.',
      });
    } finally {
      setSavingDraft(false);
    }
  };

  const handleApplyExtractedFields = (fields: ExtractedProfileFields) => {
    if (fields.fullName) setValue('fullName', fields.fullName, { shouldValidate: true });
    if (fields.dateOfBirth) setValue('dateOfBirth', fields.dateOfBirth, { shouldValidate: true });
    if (fields.gender) setValue('gender', fields.gender, { shouldValidate: true });
    if (fields.residentialAddress) setValue('residentialAddress', fields.residentialAddress, { shouldValidate: true });
    if (fields.villageCity) setValue('villageCity', fields.villageCity, { shouldValidate: true });
    if (fields.taluka) setValue('taluka', fields.taluka, { shouldValidate: true });
    if (fields.district) setValue('district', fields.district, { shouldValidate: true });
    if (fields.state) setValue('state', fields.state, { shouldValidate: true });
    if (fields.pinCode) setValue('pinCode', fields.pinCode, { shouldValidate: true });
    if (fields.institutionName) setValue('institutionName', fields.institutionName, { shouldValidate: true });
    if (fields.courseName) setValue('courseName', fields.courseName, { shouldValidate: true });
    if (fields.idProofName) setValue('idProofName', fields.idProofName, { shouldValidate: true });
  };

  const onSubmit = async (values: StudentProfileInput) => {
    if (submitState.status === 'submitting') return;
    setUploadError('');

    const missingDocs: string[] = [];
    if (!docs.photo) {
      missingDocs.push(
        'Profile Photograph: Please upload or capture your profile photograph in Section A.',
      );
    }
    if (!docs.idFront) {
      missingDocs.push(
        'Identity Verification Document: Please upload or capture your identity document.',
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
                  <span
                    className={cn(
                      'inline-block rounded-lg px-2.5 py-0.5 text-xs font-semibold',
                      (serverData.completion?.isComplete ?? serverData.profile.isComplete)
                        ? 'bg-[#ECFDF5] text-[#059669]'
                        : 'bg-[#FFFBEB] text-[#B45309]',
                    )}
                  >
                    {serverData.completion?.completionPercentage ??
                      serverData.profile.completionPercentage}
                    % Complete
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
                  <div className="flex justify-between gap-4 border-b border-[#E3EAF2] pb-2">
                    <dt className="text-[#64748B]">Identity Document</dt>
                    <dd className="font-medium text-[#29384C]">
                      {serverData.profile.idProofType
                        ? serverData.profile.idProofType === 'Other' &&
                          serverData.profile.idProofName
                          ? `Other (${serverData.profile.idProofName})`
                          : serverData.profile.idProofType
                        : 'Not Uploaded'}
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
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#64748B]">Year of Completion</dt>
                    <dd className="font-medium text-[#29384C]">
                      {serverData.profile.educationOngoing
                        ? serverData.profile.completionYear
                          ? `Ongoing (Expected ${serverData.profile.completionYear})`
                          : 'Ongoing'
                        : serverData.profile.completionYear || '—'}
                    </dd>
                  </div>
                </dl>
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

            {serverData?.completion && !serverData.completion.isComplete ? (
              <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-xs text-[#92400E]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold">
                    Profile Completion: {serverData.completion.completionPercentage}%
                  </span>
                  <span>Complete all required fields to unlock seat booking.</span>
                </div>
                {serverData.completion.missingFields.length > 0 ? (
                  <p className="mt-1.5">
                    <strong>Missing required fields:</strong>{' '}
                    {serverData.completion.missingFields.join(', ')}
                  </p>
                ) : null}
              </div>
            ) : null}

            {/* Section A – Profile Photograph */}
            <section className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
              <h2 className="text-base font-semibold text-[#29384C]">
                Section A – Profile Photograph <span className="text-[#477BC4]">*</span>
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
                        {docs.photo ? 'Replace Photo' : 'Upload Profile Photo'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/jpg,image/png,image/webp"
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          void handleFileUpload('PHOTO', f);
                        }}
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() =>
                        setCameraModal({ open: true, target: 'PHOTO' })
                      }
                      className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-[#477BC4]/35 bg-[#F4F8FF] px-4 py-2 text-xs font-semibold text-[#477BC4] transition-colors hover:bg-[#E4EDFA]"
                    >
                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Take Photo</span>
                    </button>

                    {docs.photo ? (
                      <button
                        type="button"
                        onClick={() => void handleRemoveFile('PHOTO')}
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

            {/* Smart Identity Verification Document */}
            <IdentityDocumentSection
              idFront={docs.idFront as IdentityDocInfo | null}
              idBack={docs.idBack as IdentityDocInfo | null}
              idProofType={idProofTypeVal}
              idProofName={idProofNameVal}
              detectedIdProofType={detectedIdProofTypeVal}
              idDetectionStatus={idDetectionStatusVal}
              idOcrStatus={idOcrStatusVal}
              idConfirmedByStudent={idConfirmedVal}
              existingValues={{
                fullName: fullNameVal,
                gender: genderVal,
                dateOfBirth: dobVal,
                residentialAddress: addressVal,
                villageCity: cityVal,
                taluka: talukaVal,
                district: districtVal,
                state: stateVal,
                pinCode: pinCodeVal,
                institutionName: institutionVal,
                courseName: courseVal,
              }}
              uploadProgress={{
                ID_FRONT: uploadProgress.ID_FRONT,
                ID_BACK: uploadProgress.ID_BACK,
              }}
              onUploadFile={(kind, file, meta) =>
                handleFileUpload(kind, file, meta)
              }
              onRemoveFile={(kind) => handleRemoveFile(kind)}
              onOpenCamera={(kind) =>
                setCameraModal({ open: true, target: kind })
              }
              onUpdateIdMeta={(meta) => {
                if (meta.idProofType !== undefined) {
                  setValue('idProofType', meta.idProofType, {
                    shouldValidate: true,
                  });
                }
                if (meta.idProofName !== undefined) {
                  setValue('idProofName', meta.idProofName, {
                    shouldValidate: true,
                  });
                }
                if (meta.detectedIdProofType !== undefined) {
                  setValue('detectedIdProofType', meta.detectedIdProofType);
                }
                if (meta.idDetectionStatus !== undefined) {
                  setValue('idDetectionStatus', meta.idDetectionStatus);
                }
                if (meta.idOcrStatus !== undefined) {
                  setValue('idOcrStatus', meta.idOcrStatus);
                }
                if (meta.idConfirmedByStudent !== undefined) {
                  setValue('idConfirmedByStudent', meta.idConfirmedByStudent);
                }
              }}
              onApplyExtractedFields={handleApplyExtractedFields}
              idProofTypeError={errors.idProofType?.message}
              idProofNameError={errors.idProofName?.message}
              pendingCameraFile={pendingIdCameraFile}
              onClearPendingCameraFile={() => setPendingIdCameraFile(null)}
            />

            {/* Section D – Competitive Examination Preparation */}
            <section className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[#29384C]">
                  Section D – Competitive Examination Preparation
                </h2>
                <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-medium text-[#64748B]">
                  Optional
                </span>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label
                    id="profile-exam-label"
                    htmlFor="profile-exam"
                    className="block text-sm font-medium text-[#29384C]"
                  >
                    Which examination are you preparing for?{' '}
                    <span className="text-xs font-normal text-[#64748B]">
                      (Optional)
                    </span>
                  </label>
                  <Controller
                    name="preparingFor"
                    control={control}
                    render={({ field }) => (
                      <CustomSelect
                        id="profile-exam"
                        labelId="profile-exam-label"
                        value={field.value || ''}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        options={EXAM_OPTIONS}
                        placeholder="Select Examination"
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
                preparingFor === 'Other Competitive Examination' ||
                preparingFor === 'Other / General Studies' ? (
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="profile-preparingForOther"
                      className="block text-sm font-medium text-[#29384C]"
                    >
                      Examination Name{' '}
                      <span className="text-xs font-normal text-[#64748B]">
                        (Optional)
                      </span>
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

            {/* Section E – Educational Information */}
            <section className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[#29384C]">
                  Section E – Educational Information
                </h2>
                <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-medium text-[#64748B]">
                  Optional
                </span>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    id="profile-edu-label"
                    htmlFor="profile-edu"
                    className="block text-sm font-medium text-[#29384C]"
                  >
                    Highest Completed Education{' '}
                    <span className="text-xs font-normal text-[#64748B]">
                      (Optional)
                    </span>
                  </label>
                  <Controller
                    name="highestEducation"
                    control={control}
                    render={({ field }) => (
                      <CustomSelect
                        id="profile-edu"
                        labelId="profile-edu-label"
                        value={field.value || ''}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        options={EDUCATION_OPTIONS}
                        placeholder="Select Highest Completed Education"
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
                      Specify Education{' '}
                      <span className="text-xs font-normal text-[#64748B]">
                        (Optional)
                      </span>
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
                    placeholder="e.g., B.Sc. / B.A. / B.Com / 12th Standard"
                    {...register('courseName')}
                    className={cn(
                      inputClass,
                      errors.courseName
                        ? 'border-[#DC2626] focus:ring-[#FEE2E2]'
                        : 'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                    )}
                  />
                  {errors.courseName ? (
                    <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                      {errors.courseName.message}
                    </p>
                  ) : null}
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
                    placeholder="Enter school, college or university name"
                    {...register('institutionName')}
                    className={cn(
                      inputClass,
                      errors.institutionName
                        ? 'border-[#DC2626] focus:ring-[#FEE2E2]'
                        : 'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                    )}
                  />
                  {errors.institutionName ? (
                    <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                      {errors.institutionName.message}
                    </p>
                  ) : null}
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="profile-completionYear"
                    className="block text-sm font-medium text-[#29384C]"
                  >
                    {educationOngoing
                      ? 'Expected Year of Completion'
                      : 'Year of Completion'}{' '}
                    <span className="text-xs font-normal text-[#64748B]">
                      (Optional)
                    </span>
                  </label>
                  <div className="mt-1.5 flex flex-col gap-3 sm:flex-row sm:items-center">
                    <input
                      id="profile-completionYear"
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      placeholder={
                        educationOngoing
                          ? 'Expected year (optional if ongoing)'
                          : 'e.g., 2024'
                      }
                      {...register('completionYear')}
                      className={cn(
                        inputClass,
                        'mt-0 sm:max-w-xs',
                        errors.completionYear
                          ? 'border-[#DC2626] focus:ring-[#FEE2E2]'
                          : 'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                      )}
                    />
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#29384C]">
                      <input
                        type="checkbox"
                        {...register('educationOngoing')}
                        className="h-4 w-4 rounded border-[#E3EAF2] accent-[#477BC4]"
                      />
                      <span>My education is currently ongoing</span>
                    </label>
                  </div>
                  {errors.completionYear ? (
                    <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                      {errors.completionYear.message}
                    </p>
                  ) : null}
                </div>
              </div>
            </section>

            {/* Section F – Privacy Acknowledgement & Save */}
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
                  my profile details solely for student registration and library
                  administration.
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
                  type="button"
                  disabled={savingDraft || submitState.status === 'submitting'}
                  onClick={() => void handleSaveDraft()}
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#477BC4]/35 bg-[#F4F8FF] px-5 py-2.5 text-sm font-semibold text-[#477BC4] transition-colors hover:bg-[#E4EDFA] disabled:opacity-60"
                >
                  {savingDraft ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Saving Draft...</span>
                    </>
                  ) : (
                    <span>Save as Draft</span>
                  )}
                </button>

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

      <ProfileStatusModal
        modal={modalState}
        onClose={() => setModalState(null)}
      />

      <CameraCaptureModal
        open={cameraModal.open}
        mode={cameraModal.target === 'PHOTO' ? 'profile' : 'document'}
        title={
          cameraModal.target === 'PHOTO'
            ? 'Take Profile Photo'
            : cameraModal.target === 'ID_BACK'
              ? 'Capture Document Back Side'
              : 'Capture Identity Document'
        }
        onClose={() => setCameraModal((prev) => ({ ...prev, open: false }))}
        onCapture={(file) => {
          const target = cameraModal.target;
          setCameraModal((prev) => ({ ...prev, open: false }));
          if (target === 'PHOTO') {
            void handleFileUpload('PHOTO', file);
          } else {
            setPendingIdCameraFile({ kind: target, file });
          }
        }}
      />
    </DashboardLayout>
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
  idProofType: 'Identity Document Type',
  idProofName: 'Identity Proof Name',
  highestEducation: 'Highest Completed Education',
  highestEducationOther: 'Specify Highest Education',
  courseName: 'Course / Degree Name',
  institutionName: 'School / College / University Name',
  completionYear: 'Year of Completion',
  preparingFor: 'Preparing For',
  preparingForOther: 'Examination Name',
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
