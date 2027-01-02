import '@testing-library/jest-dom/vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from './AuthContext';

const apiFetchMock = vi.fn();

vi.mock('../services/apiClient', () => ({
  apiFetch: (...args: unknown[]) => apiFetchMock(...args),
}));

function AuthProbe() {
  const { user, loading, refreshUser } = useAuth();
  return (
    <div>
      <span data-testid="loading">{String(loading)}</span>
      <span data-testid="user">{user ? user.email : 'null'}</span>
      <button type="button" onClick={() => void refreshUser()}>
        Refresh
      </button>
    </div>
  );
}

describe('AuthContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('preserves authenticated user on temporary 503/network errors and only logs out on 401', async () => {
    const mockUser = {
      id: 'stu-1',
      studentRegId: 'SL-2027-0001',
      fullName: 'Aarav Kulkarni',
      email: 'aarav@example.com',
      role: 'STUDENT' as const,
      createdAt: '2027-01-01T00:00:00.000Z',
      photoUrl: null,
      profileSummary: null,
    };

    apiFetchMock.mockResolvedValueOnce({ success: true, user: mockUser });

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('user')).toHaveTextContent(
        'aarav@example.com',
      );
    });

    // Simulate temporary 503 errors on refreshUser -> user must NOT be logged out
    const err503 = Object.assign(
      new Error('Temporary connection issue while verifying your session.'),
      { status: 503 },
    );
    apiFetchMock.mockRejectedValueOnce(err503).mockRejectedValueOnce(err503);

    await act(async () => {
      screen.getByRole('button', { name: 'Refresh' }).click();
    });

    await waitFor(() => {
      expect(apiFetchMock).toHaveBeenCalledTimes(3);
    });
    expect(screen.getByTestId('user')).toHaveTextContent(
      'aarav@example.com',
    );

    // Simulate genuine 401 expired session -> user MUST be cleared
    const err401 = Object.assign(new Error('Your session has expired.'), {
      status: 401,
    });
    apiFetchMock.mockRejectedValueOnce(err401);

    await act(async () => {
      screen.getByRole('button', { name: 'Refresh' }).click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('user')).toHaveTextContent('null');
    });
  });
});
