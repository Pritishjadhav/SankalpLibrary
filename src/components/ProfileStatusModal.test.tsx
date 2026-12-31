import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ProfileStatusModal } from './ProfileStatusModal';

describe('ProfileStatusModal', () => {
  it('renders error modal with missing/invalid field details and OK button', () => {
    const onClose = vi.fn();
    render(
      <ProfileStatusModal
        modal={{
          type: 'error',
          title: 'Please Check Your Profile Details',
          message: 'Please correct the following before saving:',
          details: [
            'Full Name: Full name must be at least 2 characters.',
            'Mobile Number: Enter a valid 10-digit Indian mobile number.',
          ],
        }}
        onClose={onClose}
      />,
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(
      screen.getByText('Please Check Your Profile Details'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Full Name: Full name must be at least 2 characters.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Mobile Number: Enter a valid 10-digit Indian mobile number.',
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders success modal with exact confirmation message', () => {
    const onClose = vi.fn();
    render(
      <ProfileStatusModal
        modal={{
          type: 'success',
          title: 'Profile Saved Successfully!',
          message: 'Your profile information has been updated successfully.',
        }}
        onClose={onClose}
      />,
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(
      screen.getByText('Profile Saved Successfully!'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Your profile information has been updated successfully.'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
