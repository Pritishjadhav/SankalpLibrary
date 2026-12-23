import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { beforeAll, describe, expect, it } from 'vitest';
import { ENQUIRY_SERVICE_OPTIONS } from '../config/library';
import { ServiceSelect } from './ServiceSelect';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

function TestWrapper({ initial = '' }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <div>
      <label id="test-label" htmlFor="test-select">
        Select Services
      </label>
      <ServiceSelect
        id="test-select"
        labelId="test-label"
        value={value}
        onChange={setValue}
        onBlur={() => {}}
      />
    </div>
  );
}

describe('ServiceSelect', () => {
  it('opens on click, displays all 8 options, and selects an option', async () => {
    render(<TestWrapper />);
    const button = screen.getByRole('button', { name: /Select Services/i });
    expect(button).toHaveTextContent('Choose a service or study hall');

    fireEvent.click(button);

    for (const option of ENQUIRY_SERVICE_OPTIONS) {
      expect(screen.getByRole('option', { name: option })).toBeInTheDocument();
    }

    fireEvent.click(
      screen.getByRole('option', { name: 'Hall 2 – Boys Study Hall' }),
    );
    expect(button).toHaveTextContent('Hall 2 – Boys Study Hall');
    expect(button).toHaveAttribute('aria-expanded', 'false');

    await waitFor(() => {
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });
  });

  it('closes when pressing Escape', async () => {
    render(<TestWrapper />);
    const button = screen.getByRole('button', { name: /Select Services/i });
    fireEvent.click(button);
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
    expect(button).toHaveAttribute('aria-expanded', 'false');

    await waitFor(() => {
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });
  });
});
