import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { DateOfBirthPicker } from './DateOfBirthPicker';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

describe('DateOfBirthPicker', () => {
  it('displays full Day, Month, and 4-digit Year without truncation', () => {
    render(<DateOfBirthPicker value="2006-08-10" onChange={vi.fn()} />);

    expect(screen.getByRole('button', { name: '10' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'August' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '2006' })).toBeInTheDocument();
  });

  it('shows full month names and 4-digit years in dropdown options without truncation', () => {
    render(<DateOfBirthPicker value="2006-08-10" onChange={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'August' }));
    expect(screen.getByRole('option', { name: 'September' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'November' })).toBeInTheDocument();
    const dec = screen.getByRole('option', { name: 'December' });
    expect(dec).toBeInTheDocument();
    fireEvent.click(dec);

    fireEvent.click(screen.getByRole('button', { name: '2006' }));
    expect(screen.getByRole('option', { name: '2006' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: '2000' })).toBeInTheDocument();
  });

  it('adjusts day for February in non-leap vs leap years', () => {
    const onChange = vi.fn();
    render(<DateOfBirthPicker value="2004-02-29" onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: '2004' }));
    fireEvent.click(screen.getByRole('option', { name: '2006' }));

    expect(onChange).toHaveBeenCalledWith('2006-02-28');
  });
});
