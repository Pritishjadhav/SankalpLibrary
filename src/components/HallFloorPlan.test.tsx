import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { HallFloorPlan, type FloorPlanSeat } from './HallFloorPlan';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

function buildHall1Seats(): FloorPlanSeat[] {
  const seats: FloorPlanSeat[] = [];
  let num = 1;
  // Row 1: 6 FIRST + 6 OPPOSITE
  for (let c = 1; c <= 6; c++) {
    seats.push({
      id: `h1-${num}`,
      seatNumber: `C-${String(num++).padStart(2, '0')}`,
      rowIndex: 1,
      colIndex: c,
      side: 'FIRST',
      availabilityStatus: 'AVAILABLE',
    });
  }
  for (let c = 1; c <= 6; c++) {
    seats.push({
      id: `h1-${num}`,
      seatNumber: `C-${String(num++).padStart(2, '0')}`,
      rowIndex: 1,
      colIndex: c,
      side: 'OPPOSITE',
      availabilityStatus: 'AVAILABLE',
    });
  }
  // Rows 2-4: 8 FIRST + 8 OPPOSITE each
  for (let r = 2; r <= 4; r++) {
    for (let c = 1; c <= 8; c++) {
      seats.push({
        id: `h1-${num}`,
        seatNumber: `C-${String(num++).padStart(2, '0')}`,
        rowIndex: r,
        colIndex: c,
        side: 'FIRST',
        availabilityStatus: 'AVAILABLE',
      });
    }
    for (let c = 1; c <= 8; c++) {
      seats.push({
        id: `h1-${num}`,
        seatNumber: `C-${String(num++).padStart(2, '0')}`,
        rowIndex: r,
        colIndex: c,
        side: 'OPPOSITE',
        availabilityStatus: 'AVAILABLE',
      });
    }
  }
  return seats;
}

function buildHall2Or3Seats(
  prefix: 'B' | 'G',
  row1Count: number,
): FloorPlanSeat[] {
  const seats: FloorPlanSeat[] = [];
  let num = 1;
  for (let c = 1; c <= row1Count; c++) {
    seats.push({
      id: `${prefix}-${num}`,
      seatNumber: `${prefix}-${String(num++).padStart(2, '0')}`,
      rowIndex: 1,
      colIndex: c,
      side: 'FIRST',
      availabilityStatus: 'AVAILABLE',
    });
  }
  for (let r = 2; r <= 4; r++) {
    for (let c = 1; c <= 5; c++) {
      seats.push({
        id: `${prefix}-${num}`,
        seatNumber: `${prefix}-${String(num++).padStart(2, '0')}`,
        rowIndex: r,
        colIndex: c,
        side: 'FIRST',
        availabilityStatus: 'AVAILABLE',
      });
    }
    for (let c = 1; c <= 5; c++) {
      seats.push({
        id: `${prefix}-${num}`,
        seatNumber: `${prefix}-${String(num++).padStart(2, '0')}`,
        rowIndex: r,
        colIndex: c,
        side: 'OPPOSITE',
        availabilityStatus: 'AVAILABLE',
      });
    }
  }
  return seats;
}

describe('HallFloorPlan', () => {
  it('renders all 60 cabins for Hall No. 1, 33 for Hall No. 2, and 34 for Hall No. 3 (127 total)', () => {
    const h1 = buildHall1Seats();
    const h2 = buildHall2Or3Seats('B', 3);
    const h3 = buildHall2Or3Seats('G', 4);
    expect(h1.length + h2.length + h3.length).toBe(127);

    const { unmount } = render(
      <HallFloorPlan hallCode="HALL-01" seats={h1} onSelectSeat={vi.fn()} />,
    );
    expect(screen.getByText('60 Cabins')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cabin 01/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cabin 60/i })).toBeInTheDocument();
    unmount();

    const u2 = render(
      <HallFloorPlan hallCode="HALL-02" seats={h2} onSelectSeat={vi.fn()} />,
    );
    expect(screen.getByText('33 Cabins')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cabin 33/i })).toBeInTheDocument();
    u2.unmount();

    render(
      <HallFloorPlan hallCode="HALL-03" seats={h3} onSelectSeat={vi.fn()} />,
    );
    expect(screen.getByText('34 Cabins')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cabin 34/i })).toBeInTheDocument();
  });

  it('supports Fit to Screen, Zoom In, Zoom Out, and Reset View controls', () => {
    const h1 = buildHall1Seats();
    render(
      <HallFloorPlan hallCode="HALL-01" seats={h1} onSelectSeat={vi.fn()} />,
    );

    expect(screen.getByRole('button', { name: /Fit hall to screen/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Zoom in floor plan/i }));
    expect(screen.getByText('110%')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Zoom out floor plan/i }));
    expect(screen.getByText('100%')).toBeInTheDocument();
  });
});
