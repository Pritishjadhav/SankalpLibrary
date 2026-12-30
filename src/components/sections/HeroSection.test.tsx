import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { HeroSection } from './HeroSection';

class MockIntersectionObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

describe('HeroSection', () => {
  it('renders Student Login, Register, Explore Study Halls, and Enquire Now actions', () => {
    render(
      <MemoryRouter>
        <HeroSection onExploreClick={vi.fn()} onEnquireClick={vi.fn()} />
      </MemoryRouter>,
    );

    const loginLink = screen.getByRole('link', { name: /Student Login/i });
    const registerLink = screen.getByRole('link', { name: /Register/i });

    expect(loginLink).toHaveAttribute('href', '/student/login');
    expect(registerLink).toHaveAttribute('href', '/student/signup');
    expect(
      screen.getByRole('button', { name: /Explore Study Halls/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Enquire Now/i }),
    ).toBeInTheDocument();
  });
});
