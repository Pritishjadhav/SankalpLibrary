import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { LayoutDashboard } from 'lucide-react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { DashboardLayout } from './DashboardLayout';

vi.mock('../context/NotificationContext', () => ({
  useNotifications: () => ({
    notifications: [],
    unreadCount: 0,
    loading: false,
    refreshNotifications: vi.fn(),
    markAsRead: vi.fn(),
    markAllAsRead: vi.fn(),
    deleteNotification: vi.fn(),
    clearAllNotifications: vi.fn(),
  }),
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'stu-1',
      studentRegId: 'SL-2026-0001',
      fullName: 'Riya Deshmukh',
      email: 'riya@example.com',
      role: 'STUDENT',
      createdAt: new Date().toISOString(),
      photoUrl: null,
      profileSummary: null,
    },
    loading: false,
    refreshUser: vi.fn(),
    logout: vi.fn(),
  }),
}));

describe('DashboardLayout', () => {
  it('renders fixed sidebar without top navbar or Public Site button, and shows account info above Logout', () => {
    render(
      <MemoryRouter>
        <DashboardLayout
          title="Student Dashboard"
          navItems={[
            {
              to: '/student/dashboard',
              label: 'Dashboard',
              icon: LayoutDashboard,
            },
          ]}
        >
          <div>Dashboard Content</div>
        </DashboardLayout>
      </MemoryRouter>,
    );

    expect(screen.queryByText('Public Site')).not.toBeInTheDocument();
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Student Dashboard' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Riya Deshmukh')).toBeInTheDocument();
    expect(screen.getByText('SL-2026-0001')).toBeInTheDocument();
    expect(screen.getByText('Student Account')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Logout/i }));
    expect(
      screen.getByText('Are you sure you want to log out?'),
    ).toBeInTheDocument();
  });
});
