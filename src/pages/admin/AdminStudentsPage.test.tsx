import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminStudentsPage from './AdminStudentsPage';

const apiFetchMock = vi.fn();

vi.mock('../../services/apiClient', () => ({
  apiFetch: (...args: unknown[]) => apiFetchMock(...args),
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'adm-1',
      fullName: 'Sankalp Abhyasika',
      email: 'sankalpabhyasika25@gmail.com',
      role: 'ADMIN',
      isPrimaryAdmin: true,
      createdAt: '2026-12-01T00:00:00.000Z',
      photoUrl: null,
      profileSummary: null,
    },
    loading: false,
    refreshUser: vi.fn(),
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

describe('AdminStudentsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows error with Retry button and never shows "No student records found" on API failure', async () => {
    let studentCalls = 0;
    apiFetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/admin/students')) {
        studentCalls += 1;
        if (studentCalls === 1) {
          return Promise.reject(
            new Error('Unable to load student records. Please try again.'),
          );
        }
        return Promise.resolve({
          success: true,
          students: [
            {
              id: 'stu-1',
              studentRegId: 'SL-2027-0001',
              fullName: 'Aarav Kulkarni',
              email: 'aarav@example.com',
              createdAt: '2027-01-01T00:00:00.000Z',
              photoUrl: null,
              gender: 'Male',
              mobileNumber: '+91 9876543210',
              isComplete: true,
              completionPercentage: 100,
            },
          ],
          pagination: { total: 1, page: 1, limit: 10, totalPages: 1 },
        });
      }
      return Promise.resolve({ success: true, count: 0 });
    });

    render(
      <MemoryRouter>
        <AdminStudentsPage />
      </MemoryRouter>,
    );

    expect(
      await screen.findAllByText(
        'Unable to load student records. Please try again.',
      ),
    ).toHaveLength(1);
    expect(
      screen.queryByText('No student records found'),
    ).not.toBeInTheDocument();

    const retryButtons = screen.getAllByRole('button', { name: /Retry/i });
    expect(retryButtons).toHaveLength(1);
    fireEvent.click(retryButtons[0]);

    await waitFor(() => {
      expect(screen.getAllByText('Aarav Kulkarni').length).toBeGreaterThan(0);
    });
  });

  it('displays "No student records found" only when API succeeds with empty list', async () => {
    apiFetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/admin/students')) {
        return Promise.resolve({
          success: true,
          students: [],
          pagination: { total: 0, page: 1, limit: 10, totalPages: 1 },
        });
      }
      return Promise.resolve({ success: true, count: 0 });
    });

    render(
      <MemoryRouter>
        <AdminStudentsPage />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText('No student records found'),
    ).toBeInTheDocument();
  });
});
