import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import StudentProfilePage from './StudentProfilePage';

const apiFetchMock = vi.fn();
const refreshUserMock = vi.fn().mockResolvedValue(null);

vi.mock('../../services/apiClient', () => ({
  apiFetch: (...args: unknown[]) => apiFetchMock(...args),
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'stu-1',
      studentRegId: 'SL-2026-0001',
      fullName: 'Aarav Kulkarni',
      email: 'aarav@example.com',
      role: 'STUDENT',
      createdAt: '2026-12-01T00:00:00.000Z',
      photoUrl: null,
      profileSummary: null,
    },
    loading: false,
    refreshUser: refreshUserMock,
    logout: vi.fn(),
  }),
}));

vi.mock('../../context/NotificationContext', () => ({
  useNotifications: () => ({
    notifications: [],
    unreadCount: 0,
    loading: false,
    refreshNotifications: vi.fn(),
    markAsRead: vi.fn(),
    markAllAsRead: vi.fn(),
  }),
}));

describe('StudentProfilePage popups', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows centered error popup on missing mandatory fields without scrolling', async () => {
    const scrollToSpy = vi
      .spyOn(window, 'scrollTo')
      .mockImplementation(() => {});

    apiFetchMock.mockResolvedValueOnce({
      success: true,
      user: {
        id: 'stu-1',
        studentRegId: 'SL-2026-0001',
        fullName: 'Aarav Kulkarni',
        email: 'aarav@example.com',
      },
      profile: null,
      documents: { photo: null, idFront: null, idBack: null },
    });

    render(
      <MemoryRouter>
        <StudentProfilePage />
      </MemoryRouter>,
    );

    const saveButton = await screen.findByRole('button', {
      name: /Save Profile/i,
    });
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
    expect(
      screen.getByText('Please Check Your Profile Details'),
    ).toBeInTheDocument();
    expect(scrollToSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    scrollToSpy.mockRestore();
  });

  it('shows centered success popup only after backend confirms save', async () => {
    const fullProfile = {
      fullName: 'Aarav Kulkarni',
      gender: 'Male',
      dateOfBirth: '2004-05-12',
      email: 'aarav@example.com',
      mobileNumber: '9876543210',
      whatsappSameAsMobile: true,
      whatsappNumber: '9876543210',
      residentialAddress: '123 Station Road, Rajgurunagar',
      villageCity: 'Rajgurunagar',
      taluka: 'Khed',
      district: 'Pune',
      pinCode: '410505',
      idProofType: 'PAN Card',
      idNumber: 'ABCDE1234F',
      highestEducation: 'Undergraduate Degree',
      preparingFor: 'MPSC',
      courseName: 'B.Sc.',
      institutionName: 'Fergusson College',
      completionYear: '2024',
      educationOngoing: false,
      privacyAcknowledged: true,
      completionPercentage: 100,
      isComplete: true,
    };

    const docs = {
      photo: {
        id: 'd1',
        kind: 'PHOTO',
        idProofType: null,
        originalName: 'photo.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 1024,
        url: '/api/student/documents/PHOTO/view',
      },
      idFront: {
        id: 'd2',
        kind: 'ID_FRONT',
        idProofType: 'PAN Card',
        originalName: 'pan.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 1024,
        url: '/api/student/documents/ID_FRONT/view',
      },
      idBack: null,
    };

    apiFetchMock
      .mockResolvedValueOnce({
        success: true,
        user: {
          id: 'stu-1',
          studentRegId: 'SL-2026-0001',
          fullName: 'Aarav Kulkarni',
          email: 'aarav@example.com',
        },
        profile: fullProfile,
        documents: docs,
      })
      .mockResolvedValueOnce({
        success: true,
        message: 'Profile saved.',
        user: {
          id: 'stu-1',
          studentRegId: 'SL-2026-0001',
          fullName: 'Aarav Kulkarni',
          email: 'aarav@example.com',
        },
        profile: fullProfile,
        documents: docs,
      });

    render(
      <MemoryRouter>
        <StudentProfilePage />
      </MemoryRouter>,
    );

    const editBtn = await screen.findByRole('button', { name: /Edit Profile/i });
    fireEvent.click(editBtn);

    const updateBtn = await screen.findByRole('button', {
      name: /Update Profile/i,
    });
    fireEvent.click(updateBtn);

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
    expect(
      screen.getByText('Profile Saved Successfully!'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Your profile information has been updated successfully.'),
    ).toBeInTheDocument();
  });

  it('shows centered error popup when backend returns an error and does not show success popup', async () => {
    const fullProfile = {
      fullName: 'Aarav Kulkarni',
      gender: 'Male',
      dateOfBirth: '2004-05-12',
      email: 'aarav@example.com',
      mobileNumber: '9876543210',
      whatsappSameAsMobile: true,
      whatsappNumber: '9876543210',
      residentialAddress: '123 Station Road, Rajgurunagar',
      villageCity: 'Rajgurunagar',
      taluka: 'Khed',
      district: 'Pune',
      pinCode: '410505',
      idProofType: 'PAN Card',
      idNumber: 'ABCDE1234F',
      highestEducation: 'Undergraduate Degree',
      preparingFor: 'MPSC',
      courseName: 'B.Sc.',
      institutionName: 'Fergusson College',
      completionYear: '2024',
      educationOngoing: false,
      privacyAcknowledged: true,
      completionPercentage: 100,
      isComplete: true,
    };

    const docs = {
      photo: {
        id: 'd1',
        kind: 'PHOTO',
        idProofType: null,
        originalName: 'photo.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 1024,
        url: '/api/student/documents/PHOTO/view',
      },
      idFront: {
        id: 'd2',
        kind: 'ID_FRONT',
        idProofType: 'PAN Card',
        originalName: 'pan.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 1024,
        url: '/api/student/documents/ID_FRONT/view',
      },
      idBack: null,
    };

    apiFetchMock
      .mockResolvedValueOnce({
        success: true,
        user: {
          id: 'stu-1',
          studentRegId: 'SL-2026-0001',
          fullName: 'Aarav Kulkarni',
          email: 'aarav@example.com',
        },
        profile: fullProfile,
        documents: docs,
      })
      .mockRejectedValueOnce(new Error('Network timeout while saving profile.'));

    render(
      <MemoryRouter>
        <StudentProfilePage />
      </MemoryRouter>,
    );

    const editBtn = await screen.findByRole('button', { name: /Edit Profile/i });
    fireEvent.click(editBtn);

    const updateBtn = await screen.findByRole('button', {
      name: /Update Profile/i,
    });
    fireEvent.click(updateBtn);

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
    expect(screen.getByText('Unable to Save Profile')).toBeInTheDocument();
    expect(
      screen.getByText('Network timeout while saving profile.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Profile Saved Successfully!'),
    ).not.toBeInTheDocument();
  });

  it('renders Smart Identity Verification Document without pre-upload dropdown and mandatory Section D & E', async () => {
    apiFetchMock.mockResolvedValueOnce({
      success: true,
      user: {
        id: 'stu-1',
        studentRegId: 'SL-2026-0001',
        fullName: 'Aarav Kulkarni',
        email: 'aarav@example.com',
      },
      profile: null,
      documents: { photo: null, idFront: null, idBack: null },
    });

    render(
      <MemoryRouter>
        <StudentProfilePage />
      </MemoryRouter>,
    );

    await screen.findByRole('heading', {
      name: /Section A – Profile Photograph/i,
    });
    expect(
      screen.getByRole('heading', { name: /Identity Verification Document/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('Upload Document')).toBeInTheDocument();
    expect(screen.queryByText(/Select ID Proof/i)).not.toBeInTheDocument();
    expect(
      screen.getByText(/Section D – Competitive Examination Preparation/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Section E – Educational Information/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/\(Optional\)/i).length).toBeGreaterThanOrEqual(
      5,
    );
  });
});
