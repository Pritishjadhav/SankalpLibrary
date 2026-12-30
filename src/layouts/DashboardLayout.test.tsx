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

const mockUseAuth = vi.fn();

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

const defaultStudentAuth = {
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
};

describe('DashboardLayout', () => {
  it('renders fixed sidebar without top navbar or Public Site button, and shows account info above Logout', () => {
    mockUseAuth.mockReturnValue(defaultStudentAuth);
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

    expect(screen.getByText('DESIGNED & DEVELOPED BY')).toBeInTheDocument();
    expect(screen.getByText('Mr. Pritish Navanath Jadhav')).toBeInTheDocument();
    expect(screen.getByText('Full Stack Developer')).toBeInTheDocument();
    expect(screen.getByText('View Portfolio')).toBeInTheDocument();
    const portfolioLink = screen.getByRole('link', {
      name: /Mr\. Pritish Navanath Jadhav/i,
    });
    expect(portfolioLink).toHaveAttribute(
      'href',
      'https://www.pritishjadhav.in/',
    );
    expect(portfolioLink).toHaveAttribute('target', '_blank');
    expect(portfolioLink).toHaveAttribute('rel', 'noopener noreferrer');

    fireEvent.click(screen.getByRole('button', { name: /Logout/i }));
    expect(
      screen.getByText('Are you sure you want to log out?'),
    ).toBeInTheDocument();
  });

  it('displays Sankalp Abhyasika, Primary Administrator, and SA initials for Primary Admin', () => {
    mockUseAuth.mockReturnValue({
      user: {
        id: 'adm-1',
        fullName: 'Pritish Jadhav',
        email: 'pritishjadhav2006@gmail.com',
        role: 'ADMIN',
        isPrimaryAdmin: true,
        createdAt: new Date().toISOString(),
        photoUrl: null,
      },
      loading: false,
      refreshUser: vi.fn(),
      logout: vi.fn(),
    });

    render(
      <MemoryRouter>
        <DashboardLayout
          title="Admin Dashboard"
          navItems={[
            {
              to: '/admin/dashboard',
              label: 'Dashboard',
              icon: LayoutDashboard,
            },
          ]}
        >
          <div>Admin Content</div>
        </DashboardLayout>
      </MemoryRouter>,
    );

    expect(
      screen.getAllByText('Sankalp Abhyasika').length,
    ).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Primary Administrator')).toBeInTheDocument();
    expect(screen.getByText('SA')).toBeInTheDocument();
    expect(screen.queryByText('Pritish Jadhav')).not.toBeInTheDocument();
  });

  it('displays only Sankalp Abhyasika and SA initials without subtitle for additional Admin', () => {
    mockUseAuth.mockReturnValue({
      user: {
        id: 'adm-2',
        fullName: 'Additional Admin',
        email: 'admin2@example.com',
        role: 'ADMIN',
        isPrimaryAdmin: false,
        createdAt: new Date().toISOString(),
        photoUrl: null,
      },
      loading: false,
      refreshUser: vi.fn(),
      logout: vi.fn(),
    });

    render(
      <MemoryRouter>
        <DashboardLayout
          title="Admin Dashboard"
          navItems={[
            {
              to: '/admin/dashboard',
              label: 'Dashboard',
              icon: LayoutDashboard,
            },
          ]}
        >
          <div>Admin Content</div>
        </DashboardLayout>
      </MemoryRouter>,
    );

    expect(
      screen.getAllByText('Sankalp Abhyasika').length,
    ).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('SA')).toBeInTheDocument();
    expect(screen.queryByText('Primary Administrator')).not.toBeInTheDocument();
    expect(screen.queryByText('Administrator')).not.toBeInTheDocument();
    expect(
      screen.queryByText('Secondary Administrator'),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Additional Admin')).not.toBeInTheDocument();
  });
});
