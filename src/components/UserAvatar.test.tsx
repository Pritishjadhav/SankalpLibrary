import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { UserAvatar } from './UserAvatar';

describe('UserAvatar', () => {
  it('renders circular profile photograph when src is provided', () => {
    render(
      <UserAvatar
        src="/api/auth/me/photo?v=123"
        name="Pritish Jadhav"
        shape="circle"
      />,
    );
    const img = screen.getByRole('img', { name: 'Pritish Jadhav' });
    expect(img).toHaveAttribute('src', '/api/auth/me/photo?v=123');
    expect(img.className).toContain('object-cover');
  });

  it('falls back to initials on image error and updates when src changes', () => {
    const { rerender } = render(
      <UserAvatar src="/api/auth/me/photo?v=old" name="Pritish Jadhav" />,
    );
    const img = screen.getByRole('img', { name: 'Pritish Jadhav' });
    fireEvent.error(img);
    expect(screen.getByText('PJ')).toBeInTheDocument();

    rerender(
      <UserAvatar src="/api/auth/me/photo?v=new" name="Pritish Jadhav" />,
    );
    expect(screen.getByRole('img', { name: 'Pritish Jadhav' })).toHaveAttribute(
      'src',
      '/api/auth/me/photo?v=new',
    );
  });
});
