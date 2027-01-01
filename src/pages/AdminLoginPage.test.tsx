import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminLoginPage from './AdminLoginPage';

const navigateMock = vi.fn();
const apiFetchMock = vi.fn();
const verifySessionAfterLoginMock = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual =
    await vi.importActual<typeof import('react-router-dom')>(
      'react-router-dom',
    );
  return {
    ...actual,
    useNavigate: () => navigateMock,
  };
});

vi.mock('../services/apiClient', () => ({
  apiFetch: (...args: unknown[]) => apiFetchMock(...args),
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    loading: false,
    refreshUser: vi.fn(),
    setAuthenticatedUser: vi.fn(),
    verifySessionAfterLogin: (...args: unknown[]) =>
      verifySessionAfterLoginMock(...args),
    logout: vi.fn(),
  }),
}));

describe('AdminLoginPage login & redirection reliability', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('redirects to /admin/dashboard immediately after login and session verification', async () => {
    const adminUser = {
      id: 'admin-1',
      fullName: 'Mayur Ghumatkar',
      email: 'sankalpabhyasika25@gmail.com',
      role: 'ADMIN' as const,
      isPrimaryAdmin: true,
      mustChangePassword: false,
      studentRegId: null,
      createdAt: '2026-12-01T00:00:00.000Z',
      photoUrl: null,
      profileSummary: null,
    };
    apiFetchMock.mockResolvedValueOnce({ success: true, user: adminUser });
    verifySessionAfterLoginMock.mockResolvedValueOnce(adminUser);

    render(
      <MemoryRouter>
        <AdminLoginPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Admin Email Address'), {
      target: { value: 'sankalpabhyasika25@gmail.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'StrongAdminPass#2027' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    await waitFor(() => {
      expect(verifySessionAfterLoginMock).toHaveBeenCalledWith(adminUser);
      expect(navigateMock).toHaveBeenCalledWith('/admin/dashboard', {
        replace: true,
      });
    });
  });

  it('shows clear error and does not redirect when session cookie verification fails', async () => {
    const adminUser = {
      id: 'admin-1',
      fullName: 'Mayur Ghumatkar',
      email: 'sankalpabhyasika25@gmail.com',
      role: 'ADMIN' as const,
      mustChangePassword: false,
    };
    apiFetchMock.mockResolvedValueOnce({ success: true, user: adminUser });
    verifySessionAfterLoginMock.mockRejectedValueOnce(
      new Error(
        'Sign in succeeded, but your browser did not keep the session cookie. Please allow cookies and try again.',
      ),
    );

    render(
      <MemoryRouter>
        <AdminLoginPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Admin Email Address'), {
      target: { value: 'sankalpabhyasika25@gmail.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'StrongAdminPass#2027' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    expect(
      await screen.findByText(/did not keep the session cookie/i),
    ).toBeInTheDocument();
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it('shows a Retry Sign In button on temporary network/5xx failure and retries cleanly', async () => {
    const adminUser = {
      id: 'admin-1',
      fullName: 'Mayur Ghumatkar',
      email: 'sankalpabhyasika25@gmail.com',
      role: 'ADMIN' as const,
      mustChangePassword: false,
    };
    const netErr = Object.assign(
      new Error('Unable to reach authentication service. Please try again.'),
      { status: 502 },
    );
    apiFetchMock
      .mockRejectedValueOnce(netErr)
      .mockResolvedValueOnce({ success: true, user: adminUser });
    verifySessionAfterLoginMock.mockResolvedValueOnce(adminUser);

    render(
      <MemoryRouter>
        <AdminLoginPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Admin Email Address'), {
      target: { value: 'sankalpabhyasika25@gmail.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'StrongAdminPass#2027' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    const retryBtn = await screen.findByRole('button', {
      name: /Retry Sign In/i,
    });
    expect(retryBtn).toBeInTheDocument();
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalledWith('/admin/dashboard', {
        replace: true,
      });
    });
  });
});
