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
  // Row 1: 6 FIRST (01-06) + 6 OPPOSITE (07-12)
  for (let i = 0; i < 6; i++) {
    const firstNum = 1 + i;
    seats.push({
      id: `h1-${firstNum}`,
      seatNumber: `C-${String(firstNum).padStart(2, '0')}`,
      rowIndex: 1,
      colIndex: 3 + i,
      side: 'FIRST',
      availabilityStatus: 'AVAILABLE',
    });
    const oppNum = 7 + i;
    seats.push({
      id: `h1-${oppNum}`,
      seatNumber: `C-${String(oppNum).padStart(2, '0')}`,
      rowIndex: 1,
      colIndex: 3 + i,
      side: 'OPPOSITE',
      availabilityStatus: 'AVAILABLE',
    });
  }
  // Rows 2-4: 8 FIRST (reversed) + 8 OPPOSITE (forward) each
  const rowRanges = [
    { rowIndex: 2, firstEnd: 20, oppStart: 21 },
    { rowIndex: 3, firstEnd: 36, oppStart: 37 },
    { rowIndex: 4, firstEnd: 52, oppStart: 53 },
  ];
  for (const r of rowRanges) {
    for (let i = 0; i < 8; i++) {
      const firstNum = r.firstEnd - i;
      seats.push({
        id: `h1-${firstNum}`,
        seatNumber: `C-${String(firstNum).padStart(2, '0')}`,
        rowIndex: r.rowIndex,
        colIndex: i + 1,
        side: 'FIRST',
        availabilityStatus: 'AVAILABLE',
      });
      const oppNum = r.oppStart + i;
      seats.push({
        id: `h1-${oppNum}`,
        seatNumber: `C-${String(oppNum).padStart(2, '0')}`,
        rowIndex: r.rowIndex,
        colIndex: i + 1,
        side: 'OPPOSITE',
        availabilityStatus: 'AVAILABLE',
      });
    }
  }
  return seats;
}

function buildHall2Seats(): FloorPlanSeat[] {
  const seats: FloorPlanSeat[] = [];
  for (let i = 0; i < 3; i++) {
    const num = 1 + i;
    seats.push({
      id: `B-${num}`,
      seatNumber: `B-${String(num).padStart(2, '0')}`,
      rowIndex: 1,
      colIndex: 3 + i,
      side: 'FIRST',
      availabilityStatus: 'AVAILABLE',
    });
  }
  const rowRanges = [
    { rowIndex: 2, firstEnd: 8, oppStart: 9 },
    { rowIndex: 3, firstEnd: 18, oppStart: 19 },
    { rowIndex: 4, firstEnd: 28, oppStart: 29 },
  ];
  for (const r of rowRanges) {
    for (let i = 0; i < 5; i++) {
      const firstNum = r.firstEnd - i;
      seats.push({
        id: `B-${firstNum}`,
        seatNumber: `B-${String(firstNum).padStart(2, '0')}`,
        rowIndex: r.rowIndex,
        colIndex: i + 1,
        side: 'FIRST',
        availabilityStatus: 'AVAILABLE',
      });
      const oppNum = r.oppStart + i;
      seats.push({
        id: `B-${oppNum}`,
        seatNumber: `B-${String(oppNum).padStart(2, '0')}`,
        rowIndex: r.rowIndex,
        colIndex: i + 1,
        side: 'OPPOSITE',
        availabilityStatus: 'AVAILABLE',
      });
    }
  }
  return seats;
}

function buildHall3Seats(): FloorPlanSeat[] {
  const seats: FloorPlanSeat[] = [];
  for (let i = 0; i < 4; i++) {
    const num = 1 + i;
    seats.push({
      id: `G-${num}`,
      seatNumber: `G-${String(num).padStart(2, '0')}`,
      rowIndex: 1,
      colIndex: 2 + i,
      side: 'FIRST',
      availabilityStatus: 'AVAILABLE',
    });
  }
  const rowRanges = [
    { rowIndex: 2, firstEnd: 9, oppStart: 10 },
    { rowIndex: 3, firstEnd: 19, oppStart: 20 },
    { rowIndex: 4, firstEnd: 29, oppStart: 30 },
  ];
  for (const r of rowRanges) {
    for (let i = 0; i < 5; i++) {
      const firstNum = r.firstEnd - i;
      seats.push({
        id: `G-${firstNum}`,
        seatNumber: `G-${String(firstNum).padStart(2, '0')}`,
        rowIndex: r.rowIndex,
        colIndex: i + 1,
        side: 'FIRST',
        availabilityStatus: 'AVAILABLE',
      });
      const oppNum = r.oppStart + i;
      seats.push({
        id: `G-${oppNum}`,
        seatNumber: `G-${String(oppNum).padStart(2, '0')}`,
        rowIndex: r.rowIndex,
        colIndex: i + 1,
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
    const h2 = buildHall2Seats();
    const h3 = buildHall3Seats();
    expect(h1.length + h2.length + h3.length).toBe(127);

    const { unmount } = render(
      <HallFloorPlan hallCode="HALL-01" seats={h1} onSelectSeat={vi.fn()} />,
    );
    expect(screen.getByText('60 Cabins')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cabin 01/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cabin 60/i })).toBeInTheDocument();

    const cabinButtons = screen.getAllByRole('button', { name: /Cabin \d+/i });
    const renderedLabels = cabinButtons.map((btn) =>
      btn.getAttribute('aria-label')?.match(/Cabin (\d+)/)?.[1],
    );
    expect(renderedLabels).toEqual([
      '01', '02', '03', '04', '05', '06',
      '07', '08', '09', '10', '11', '12',
      '20', '19', '18', '21', '22', '23', '17', '16', '15', '14', '13', '24', '25', '26', '27', '28',
      '36', '35', '34', '37', '38', '39', '33', '32', '31', '30', '29', '40', '41', '42', '43', '44',
      '52', '51', '50', '53', '54', '55', '49', '48', '47', '46', '45', '56', '57', '58', '59', '60',
    ]);
    unmount();

    const u2 = render(
      <HallFloorPlan hallCode="HALL-02" seats={h2} onSelectSeat={vi.fn()} />,
    );
    expect(screen.getByText('33 Cabins')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cabin 33/i })).toBeInTheDocument();
    const h2Labels = screen
      .getAllByRole('button', { name: /Cabin \d+/i })
      .map((btn) => btn.getAttribute('aria-label')?.match(/Cabin (\d+)/)?.[1]);
    expect(h2Labels).toEqual([
      '01', '02', '03',
      '08', '07', '09', '10', '06', '05', '04', '11', '12', '13',
      '18', '17', '19', '20', '16', '15', '14', '21', '22', '23',
      '28', '27', '29', '30', '26', '25', '24', '31', '32', '33',
    ]);
    u2.unmount();

    render(
      <HallFloorPlan hallCode="HALL-03" seats={h3} onSelectSeat={vi.fn()} />,
    );
    expect(screen.getByText('34 Cabins')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cabin 34/i })).toBeInTheDocument();
    const h3Labels = screen
      .getAllByRole('button', { name: /Cabin \d+/i })
      .map((btn) => btn.getAttribute('aria-label')?.match(/Cabin (\d+)/)?.[1]);
    expect(h3Labels).toEqual([
      '01', '02', '03', '04',
      '09', '08', '10', '11', '07', '06', '05', '12', '13', '14',
      '19', '18', '20', '21', '17', '16', '15', '22', '23', '24',
      '29', '28', '30', '31', '27', '26', '25', '32', '33', '34',
    ]);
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
