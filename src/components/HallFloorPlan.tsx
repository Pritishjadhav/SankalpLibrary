import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Armchair,
  Check,
  Maximize2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export interface FloorPlanSeat {
  id: string;
  seatNumber: string;
  rowIndex: number;
  colIndex: number;
  side?: string | null;
  positionOrder?: number | null;
  isMySeat?: boolean;
  availabilityStatus: 'AVAILABLE' | 'CONFIRMED' | 'TEMP_RESERVED' | 'MAINTENANCE';
  occupant?: {
    studentName: string;
  } | null;
}

interface HallFloorPlanProps {
  hallCode: string;
  seats: FloorPlanSeat[];
  selectedSeatId?: string;
  onSelectSeat: (seat: FloorPlanSeat) => void;
  allowSelectingUnavailable?: boolean;
  readOnly?: boolean;
  highlightLabel?: string;
  aisleAfterCols?: number[];
  entranceLabel?: string;
}

function shortCabinLabel(seatNumber: string): string {
  const parts = seatNumber.split('-');
  return parts.length > 1 ? parts[1] : seatNumber;
}

function statusHumanLabel(status: FloorPlanSeat['availabilityStatus']): string {
  switch (status) {
    case 'AVAILABLE':
      return 'Available';
    case 'TEMP_RESERVED':
      return 'Temporarily Reserved';
    case 'CONFIRMED':
      return 'Confirmed Booking';
    case 'MAINTENANCE':
    default:
      return 'Blocked / Unavailable';
  }
}

function getCabinColors(
  status: FloorPlanSeat['availabilityStatus'],
  isSelected: boolean,
  clickable: boolean,
  isMySeat?: boolean,
): {
  shell: string;
  desk: string;
  chair: string;
  text: string;
} {
  if (isSelected) {
    return {
      shell:
        'border-[#477BC4] bg-[#E8F1FC] ring-2 ring-[#477BC4]/30 shadow-sm cursor-pointer',
      desk: 'bg-[#477BC4]/22 border-[#477BC4]/40',
      chair: 'bg-[#477BC4]',
      text: 'text-[#1E4E8C]',
    };
  }
  if (isMySeat) {
    return {
      shell: `border-[#C084FC] bg-[#F3E8FF] ${
        clickable
          ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-xs'
          : 'cursor-not-allowed opacity-95'
      }`,
      desk: 'bg-[#E9D5FF] border-[#C084FC]',
      chair: 'bg-[#7E22CE]',
      text: 'text-[#6B21A8]',
    };
  }
  switch (status) {
    case 'AVAILABLE':
      return {
        shell:
          'border-[#86CFA3] bg-[#F2FBF6] hover:border-[#477BC4] hover:bg-[#EDF5FD] hover:-translate-y-0.5 hover:shadow-xs cursor-pointer',
        desk: 'bg-[#D6F0DF] border-[#A7DFBC]',
        chair: 'bg-[#58A677]',
        text: 'text-[#1B5E3A]',
      };
    case 'TEMP_RESERVED':
      return {
        shell: `border-[#F5B971] bg-[#FFF7ED] ${
          clickable
            ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-xs'
            : 'cursor-not-allowed opacity-90'
        }`,
        desk: 'bg-[#FDE6CA] border-[#F7C992]',
        chair: 'bg-[#D9822B]',
        text: 'text-[#9A4A0E]',
      };
    case 'CONFIRMED':
      return {
        shell: `border-[#F2A2AA] bg-[#FFF1F2] ${
          clickable
            ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-xs'
            : 'cursor-not-allowed opacity-95'
        }`,
        desk: 'bg-[#FCDCE0] border-[#F5B5BC]',
        chair: 'bg-[#C95A66]',
        text: 'text-[#9F1239]',
      };
    case 'MAINTENANCE':
    default:
      return {
        shell: `border-[#D1D5DB] bg-[#F3F4F6] ${
          clickable
            ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-xs'
            : 'cursor-not-allowed opacity-85'
        }`,
        desk: 'bg-[#E5E7EB] border-[#D1D5DB]',
        chair: 'bg-[#9CA3AF]',
        text: 'text-[#6B7280]',
      };
  }
}

function WorkstationCabin({
  seat,
  isSelected,
  facing,
  clickable,
  highlightLabel,
  onSelect,
}: {
  seat: FloorPlanSeat;
  isSelected: boolean;
  facing: 'UP' | 'DOWN';
  clickable: boolean;
  highlightLabel?: string;
  onSelect: (seat: FloorPlanSeat) => void;
}) {
  const label = shortCabinLabel(seat.seatNumber);
  const statusText =
    isSelected && highlightLabel
      ? highlightLabel
      : seat.isMySeat
        ? 'My Booked Seat'
        : statusHumanLabel(seat.availabilityStatus);
  const c = getCabinColors(
    seat.availabilityStatus,
    isSelected,
    clickable,
    seat.isMySeat,
  );

  const tooltip = seat.occupant
    ? `Cabin ${label} — ${statusText} (${seat.occupant.studentName})`
    : `Cabin ${label} — ${statusText}`;

  return (
    <button
      type="button"
      disabled={!clickable}
      onClick={() => onSelect(seat)}
      title={tooltip}
      aria-label={tooltip}
      className={`group relative flex h-[58px] w-[52px] shrink-0 flex-col items-center justify-between rounded-[7px] border p-1 transition-all duration-200 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${c.shell}`}
    >
      {/* Selection checkmark or Your Seat label */}
      {isSelected && highlightLabel ? (
        <span className="absolute -top-2.5 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#477BC4] px-1.5 py-0.5 text-[8px] font-bold tracking-wide text-white shadow-xs">
          {highlightLabel}
        </span>
      ) : isSelected ? (
        <span className="absolute -top-1.5 -right-1.5 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-[#477BC4] text-white shadow-xs">
          <Check className="h-2.5 w-2.5 stroke-[3]" />
        </span>
      ) : null}

      {facing === 'UP' ? (
        <>
          {/* Ergonomic Chair (top) */}
          <span className="flex flex-col items-center gap-[1px]">
            <span className={`h-[3px] w-4 rounded-full ${c.chair} opacity-80`} />
            <span className={`h-[4px] w-3 rounded-[2px] ${c.chair} opacity-55`} />
          </span>

          {/* Cabin Number */}
          <span
            className={`tabular-nums text-[11px] font-bold leading-none ${c.text}`}
          >
            {label}
          </span>

          {/* Study Desk against central partition (bottom) */}
          <span
            className={`h-[9px] w-full rounded-[3px] border ${c.desk}`}
          />
        </>
      ) : (
        <>
          {/* Study Desk against central partition (top) */}
          <span
            className={`h-[9px] w-full rounded-[3px] border ${c.desk}`}
          />

          {/* Cabin Number */}
          <span
            className={`tabular-nums text-[11px] font-bold leading-none ${c.text}`}
          >
            {label}
          </span>

          {/* Ergonomic Chair (bottom) */}
          <span className="flex flex-col items-center gap-[1px]">
            <span className={`h-[4px] w-3 rounded-[2px] ${c.chair} opacity-55`} />
            <span className={`h-[3px] w-4 rounded-full ${c.chair} opacity-80`} />
          </span>
        </>
      )}

      {/* Subtle hover tooltip */}
      <span className="pointer-events-none absolute -top-8 left-1/2 z-20 hidden -translate-x-1/2 whitespace-nowrap rounded-md border border-[#E3EAF2] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#29384C] shadow-md group-hover:block group-focus-visible:block">
        Cabin {label} • {statusText}
      </span>
    </button>
  );
}

function DoubleSidedBlock({
  firstSeats,
  oppositeSeats,
  selectedSeatId,
  allowSelectingUnavailable,
  readOnly,
  highlightLabel,
  onSelectSeat,
}: {
  firstSeats: FloorPlanSeat[];
  oppositeSeats: FloorPlanSeat[];
  selectedSeatId?: string;
  allowSelectingUnavailable: boolean;
  readOnly: boolean;
  highlightLabel?: string;
  onSelectSeat: (seat: FloorPlanSeat) => void;
}) {
  return (
    <div className="inline-flex flex-col">
      {/* First Side */}
      <div className="flex items-center gap-1">
        {firstSeats.map((seat) => {
          const clickable =
            !readOnly &&
            (allowSelectingUnavailable ||
              seat.availabilityStatus === 'AVAILABLE' ||
              seat.id === selectedSeatId);
          return (
            <WorkstationCabin
              key={seat.id}
              seat={seat}
              isSelected={seat.id === selectedSeatId}
              facing="UP"
              clickable={clickable}
              highlightLabel={highlightLabel}
              onSelect={onSelectSeat}
            />
          );
        })}
      </div>

      {/* Wood/Warm-Grey Back-to-Back Partition (contained strictly to this block) */}
      <div className="my-1 flex items-center">
        <div className="h-[6px] w-full rounded-full border border-[#C6B9A6] bg-[#DDD2C3]" />
      </div>

      {/* Opposite Side */}
      <div className="flex items-center gap-1">
        {oppositeSeats.map((seat) => {
          const clickable =
            !readOnly &&
            (allowSelectingUnavailable ||
              seat.availabilityStatus === 'AVAILABLE' ||
              seat.id === selectedSeatId);
          return (
            <WorkstationCabin
              key={seat.id}
              seat={seat}
              isSelected={seat.id === selectedSeatId}
              facing="DOWN"
              clickable={clickable}
              highlightLabel={highlightLabel}
              onSelect={onSelectSeat}
            />
          );
        })}
      </div>
    </div>
  );
}

export function HallFloorPlan({
  hallCode,
  seats,
  selectedSeatId,
  onSelectSeat,
  allowSelectingUnavailable = false,
  readOnly = false,
  highlightLabel,
  aisleAfterCols = [],
  entranceLabel = 'Main Entrance',
}: HallFloorPlanProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartScaleRef = useRef<number>(1);

  const [containerWidth, setContainerWidth] = useState(0);
  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });
  const [fitMode, setFitMode] = useState(true);
  const [manualScale, setManualScale] = useState(1);

  const isHall1 = hallCode === 'HALL-01';
  const isHall2 = hallCode === 'HALL-02';
  const isHall3 = hallCode === 'HALL-03';
  const isArchitectural = isHall1 || isHall2 || isHall3;

  const measureLayout = useCallback(() => {
    const vp = viewportRef.current;
    const ct = contentRef.current;
    if (vp) {
      const style = window.getComputedStyle(vp);
      const padX =
        parseFloat(style.paddingLeft || '0') +
        parseFloat(style.paddingRight || '0');
      setContainerWidth(Math.max(0, vp.clientWidth - padX));
    }
    if (ct) {
      setNaturalSize({
        width: ct.offsetWidth,
        height: ct.offsetHeight,
      });
    }
  }, []);

  useEffect(() => {
    measureLayout();
    const vp = viewportRef.current;
    const ct = contentRef.current;
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        measureLayout();
      });
      if (vp) ro.observe(vp);
      if (ct) ro.observe(ct);
    }
    window.addEventListener('resize', measureLayout);
    window.addEventListener('orientationchange', measureLayout);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measureLayout);
      window.removeEventListener('orientationchange', measureLayout);
    };
  }, [measureLayout, hallCode, seats.length]);

  const fitScale = useMemo(() => {
    if (!containerWidth || !naturalSize.width) return 1;
    const raw = containerWidth / naturalSize.width;
    return Math.min(1, Math.max(0.35, Number(raw.toFixed(3))));
  }, [containerWidth, naturalSize.width]);

  const activeScale = fitMode ? fitScale : manualScale;

  const handleZoomOut = () => {
    const next = Math.max(0.35, Number((activeScale - 0.1).toFixed(2)));
    setFitMode(false);
    setManualScale(next);
  };

  const handleZoomIn = () => {
    const next = Math.min(1.5, Number((activeScale + 0.1).toFixed(2)));
    setFitMode(false);
    setManualScale(next);
  };

  const handleFitToScreen = () => {
    setFitMode(true);
  };

  const handleResetView = () => {
    if (fitScale < 1) {
      setFitMode(true);
    } else {
      setFitMode(false);
      setManualScale(1);
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartDistRef.current = Math.hypot(dx, dy);
      pinchStartScaleRef.current = activeScale;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStartDistRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const ratio = dist / pinchStartDistRef.current;
      const next = Math.min(
        1.5,
        Math.max(0.35, Number((pinchStartScaleRef.current * ratio).toFixed(2))),
      );
      setFitMode(false);
      setManualScale(next);
    }
  };

  const handleTouchEnd = () => {
    pinchStartDistRef.current = null;
  };

  const hallStats = useMemo(() => {
    let available = 0;
    let tempReserved = 0;
    let confirmed = 0;
    let blocked = 0;
    for (const s of seats) {
      if (s.availabilityStatus === 'AVAILABLE') available++;
      else if (s.availabilityStatus === 'TEMP_RESERVED') tempReserved++;
      else if (s.availabilityStatus === 'CONFIRMED') confirmed++;
      else blocked++;
    }
    return {
      total: seats.length,
      available,
      tempReserved,
      confirmed,
      blocked,
    };
  }, [seats]);

  const architecturalRows = useMemo(() => {
    if (!isArchitectural) return [];
    return [1, 2, 3, 4].map((rowNum) => {
      const rowSeats = seats.filter((s) => s.rowIndex === rowNum);
      const firstSide = rowSeats
        .filter((s) => s.side === 'FIRST')
        .sort((a, b) => (a.colIndex ?? 0) - (b.colIndex ?? 0));
      const oppositeSide = rowSeats
        .filter((s) => s.side === 'OPPOSITE')
        .sort((a, b) => (a.colIndex ?? 0) - (b.colIndex ?? 0));
      return { rowNum, firstSide, oppositeSide };
    });
  }, [isArchitectural, seats]);

  const genericRows = useMemo(() => {
    if (isArchitectural) return [];
    const byRow = new Map<number, FloorPlanSeat[]>();
    for (const s of seats) {
      const list = byRow.get(s.rowIndex) ?? [];
      list.push(s);
      byRow.set(s.rowIndex, list);
    }
    return Array.from(byRow.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([rowIndex, rowSeats]) => ({
        rowIndex,
        seats: rowSeats.sort((a, b) => a.colIndex - b.colIndex),
      }));
  }, [isArchitectural, seats]);

  return (
    <div className="space-y-4">
      {/* Hall No. 1 & Hall No. 2 Compact PostgreSQL Overview */}
      {isArchitectural ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E3EAF2] bg-[#FAF8F4] px-4 py-3">
          <div>
            <p className="text-xs font-bold text-[#29384C]">
              {isHall1 ? (
                <>
                  Hall No. 1 • Combined Study Hall{' '}
                  <span className="font-medium text-[#64748B]">
                    (Boys &amp; Girls)
                  </span>
                </>
              ) : isHall2 ? (
                <>
                  Hall No. 2 • Boys-Only Study Hall{' '}
                  <span className="font-medium text-[#64748B]">
                    (Boys Only)
                  </span>
                </>
              ) : (
                <>
                  Hall No. 3 • Girls Study Hall{' '}
                  <span className="font-medium text-[#64748B]">
                    (Girls Only)
                  </span>
                </>
              )}
            </p>
            <p className="mt-0.5 text-[11px] text-[#64748B]">
              Total Capacity:{' '}
              <span className="font-semibold text-[#29384C]">
                {hallStats.total} Cabins
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px]">
            <span className="rounded-lg border border-[#86CFA3]/70 bg-[#F2FBF6] px-2.5 py-1 font-semibold text-[#1B5E3A]">
              Available: {hallStats.available}
            </span>
            <span className="rounded-lg border border-[#F5B971]/70 bg-[#FFF7ED] px-2.5 py-1 font-semibold text-[#9A4A0E]">
              Reserved: {hallStats.tempReserved}
            </span>
            <span className="rounded-lg border border-[#F2A2AA]/70 bg-[#FFF1F2] px-2.5 py-1 font-semibold text-[#9F1239]">
              Confirmed: {hallStats.confirmed}
            </span>
            <span className="rounded-lg border border-[#D1D5DB] bg-[#F3F4F6] px-2.5 py-1 font-semibold text-[#6B7280]">
              Blocked: {hallStats.blocked}
            </span>
          </div>
        </div>
      ) : null}

      {/* Legend + Zoom / Reset Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-[#64748B]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded-[4px] border border-[#86CFA3] bg-[#F2FBF6]" />
            Available
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded-[4px] border border-[#477BC4] bg-[#E8F1FC]" />
            Selected
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded-[4px] border border-[#F5B971] bg-[#FFF7ED]" />
            Temporarily Reserved
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded-[4px] border border-[#F2A2AA] bg-[#FFF1F2]" />
            Confirmed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded-[4px] border border-[#D1D5DB] bg-[#F3F4F6]" />
            Blocked
          </span>
          {!allowSelectingUnavailable ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3.5 w-3.5 rounded-[4px] border border-[#C084FC] bg-[#F3E8FF]" />
              My Booked Seat
            </span>
          ) : null}
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] p-1 text-xs shadow-2xs">
          <button
            type="button"
            onClick={handleZoomOut}
            aria-label="Zoom out floor plan"
            title="Zoom out"
            className="cursor-pointer rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-[#F4F8FF] hover:text-[#29384C]"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="tabular-nums-jakarta min-w-[42px] text-center text-[11px] font-semibold text-[#29384C]">
            {Math.round(activeScale * 100)}%
          </span>
          <button
            type="button"
            onClick={handleZoomIn}
            aria-label="Zoom in floor plan"
            title="Zoom in"
            className="cursor-pointer rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-[#F4F8FF] hover:text-[#29384C]"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleFitToScreen}
            aria-label="Fit hall to screen"
            title="Fit to screen"
            className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
              fitMode
                ? 'bg-[#E4EDFA] text-[#477BC4]'
                : 'text-[#64748B] hover:bg-[#F4F8FF] hover:text-[#477BC4]'
            }`}
          >
            <Maximize2 className="h-3 w-3" />
            <span>Fit</span>
          </button>
          <button
            type="button"
            onClick={handleResetView}
            aria-label="Reset zoom"
            title="Reset view"
            className="cursor-pointer rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-[#F4F8FF] hover:text-[#477BC4]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Unified Floor Plan Viewport (auto-fit centered, touch-pannable when zoomed) */}
      <div
        ref={viewportRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="w-full overflow-auto rounded-2xl border border-[#E3EAF2] bg-[#F4F6F9]/70 p-2 sm:p-4"
      >
        <div className="flex min-w-full justify-center">
          <div
            style={
              naturalSize.width > 0 && naturalSize.height > 0
                ? {
                    width: `${Math.ceil(naturalSize.width * activeScale)}px`,
                    height: `${Math.ceil(naturalSize.height * activeScale)}px`,
                  }
                : undefined
            }
            className="relative shrink-0 overflow-visible"
          >
            <div
              ref={contentRef}
              style={{
                transform: `scale(${activeScale})`,
                transformOrigin: 'top left',
              }}
              className={
                isArchitectural
                  ? 'relative inline-flex flex-col gap-5 rounded-xl border-2 border-[#D2C9BC] bg-[#FAF8F4] p-4 shadow-[0_6px_24px_rgba(41,56,76,0.05)] transition-transform duration-200 sm:p-5 motion-reduce:transition-none'
                  : 'relative inline-flex flex-col items-center gap-3 rounded-xl border border-[#E3EAF2] bg-[#FAF8F4] p-4 transition-transform duration-200 motion-reduce:transition-none'
              }
            >
              {isArchitectural ? (
                <>
                  {architecturalRows.map((row) => {
                const isRow1 = row.rowNum === 1;
                if (isRow1) {
                  return (
                    <div
                      key={row.rowNum}
                      className="flex items-stretch justify-between gap-4"
                    >
                      {/* Minimal Architectural Entrance Door + Open Space */}
                      <div
                        className={`relative flex shrink-0 flex-col items-start justify-start ${
                          isHall1 ? 'pt-1' : '-mt-5 pt-0'
                        } ${isHall3 ? 'w-[72px]' : 'w-[132px]'}`}
                      >
                        {isHall1 ? (
                          <div className="flex items-center gap-2">
                            <svg
                              width="34"
                              height="34"
                              viewBox="0 0 34 34"
                              fill="none"
                              aria-hidden="true"
                              className="text-[#477BC4]"
                            >
                              <line
                                x1="2"
                                y1="2"
                                x2="2"
                                y2="30"
                                stroke="currentColor"
                                strokeWidth="2.5"
                                strokeLinecap="round"
                              />
                              <path
                                d="M2 30C18.5685 30 32 16.5685 32 0"
                                stroke="currentColor"
                                strokeWidth="1.4"
                                strokeDasharray="3 3"
                              />
                            </svg>
                            <div className="leading-tight">
                              <span className="block text-[10px] font-bold tracking-wide text-[#477BC4]">
                                ENTRANCE
                              </span>
                              <span className="text-[9px] text-[#8A8175]">
                                Row 1
                              </span>
                            </div>
                          </div>
                        ) : (
                          /* Hall 2 & Hall 3: Top-boundary entrance rotated 90° opening inward */
                          <div
                            className={`flex ${
                              isHall3
                                ? 'flex-col items-start gap-1'
                                : 'items-start gap-2'
                            }`}
                          >
                            <svg
                              width="32"
                              height="32"
                              viewBox="0 0 32 32"
                              fill="none"
                              aria-hidden="true"
                              className="shrink-0 text-[#477BC4]"
                            >
                              {/* Top boundary wall threshold */}
                              <line
                                x1="2"
                                y1="1.5"
                                x2="30"
                                y2="1.5"
                                stroke="#FAF8F4"
                                strokeWidth="3"
                              />
                              {/* Door leaf rotated 90° opening inward (downward) */}
                              <line
                                x1="2"
                                y1="2"
                                x2="2"
                                y2="28"
                                stroke="currentColor"
                                strokeWidth="2.5"
                                strokeLinecap="round"
                              />
                              {/* Inward door swing arc */}
                              <path
                                d="M28 2C28 16.3594 16.3594 28 2 28"
                                stroke="currentColor"
                                strokeWidth="1.4"
                                strokeDasharray="3 3"
                              />
                            </svg>
                            <div className="pt-1 leading-tight">
                              <span className="block text-[9px] font-bold tracking-wide text-[#477BC4]">
                                ENTRANCE
                              </span>
                              <span className="text-[8px] text-[#8A8175]">
                                Top Entry
                              </span>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Row 1 Cabins: Double-sided (6+6) for Hall 1, Single-sided (3) for Hall 2 */}
                      {isHall1 ? (
                        <DoubleSidedBlock
                          firstSeats={row.firstSide}
                          oppositeSeats={row.oppositeSide}
                          selectedSeatId={selectedSeatId}
                          allowSelectingUnavailable={allowSelectingUnavailable}
                          readOnly={readOnly}
                          highlightLabel={highlightLabel}
                          onSelectSeat={onSelectSeat}
                        />
                      ) : (
                        <div className="inline-flex flex-col">
                          <div className="flex items-center gap-1">
                            {row.firstSide.map((seat) => {
                              const clickable =
                                !readOnly &&
                                (allowSelectingUnavailable ||
                                  seat.availabilityStatus === 'AVAILABLE' ||
                                  seat.id === selectedSeatId);
                              return (
                                <WorkstationCabin
                                  key={seat.id}
                                  seat={seat}
                                  isSelected={seat.id === selectedSeatId}
                                  facing="UP"
                                  clickable={clickable}
                                  highlightLabel={highlightLabel}
                                  onSelect={onSelectSeat}
                                />
                              );
                            })}
                          </div>
                          <div className="mt-1 h-[6px] w-full rounded-full border border-[#C6B9A6] bg-[#DDD2C3]" />
                        </div>
                      )}
                    </div>
                  );
                }

                // Rows 2, 3, 4:
                // Hall 1 -> Left block (3+3) — Passage — Right block (5+5)
                // Hall 2 -> Left block (2+2) — Passage — Right block (3+3)
                const splitIndex = isHall1 ? 3 : 2;
                const leftFirst = row.firstSide.slice(0, splitIndex);
                const rightFirst = row.firstSide.slice(splitIndex);
                const leftOpp = row.oppositeSide.slice(0, splitIndex);
                const rightOpp = row.oppositeSide.slice(splitIndex);

                return (
                  <div key={row.rowNum} className="flex items-center">
                    <DoubleSidedBlock
                      firstSeats={leftFirst}
                      oppositeSeats={leftOpp}
                      selectedSeatId={selectedSeatId}
                      allowSelectingUnavailable={allowSelectingUnavailable}
                      readOnly={readOnly}
                      highlightLabel={highlightLabel}
                      onSelectSeat={onSelectSeat}
                    />

                    {/* Open Vertical Walking Passage (no partition across it) */}
                    <div className="flex w-9 shrink-0 flex-col items-center justify-center self-stretch">
                      <span className="text-[8px] font-semibold tracking-widest text-[#B5ABA0] [writing-mode:vertical-rl]">
                        ROW {row.rowNum}
                      </span>
                    </div>

                    <DoubleSidedBlock
                      firstSeats={rightFirst}
                      oppositeSeats={rightOpp}
                      selectedSeatId={selectedSeatId}
                      allowSelectingUnavailable={allowSelectingUnavailable}
                      readOnly={readOnly}
                      highlightLabel={highlightLabel}
                      onSelectSeat={onSelectSeat}
                    />
                  </div>
                );
              })}
            </>
          ) : (
            /* Existing Standard Layout for custom/generic halls */
            <>
              <span className="rounded-full border border-[#E3EAF2] bg-[#FFFFFF] px-4 py-1 text-[11px] font-semibold text-[#477BC4]">
                {entranceLabel}
              </span>
              <div className="mx-auto inline-flex flex-col items-center gap-2">
                {genericRows.map((row) => (
                  <div key={row.rowIndex} className="flex items-center gap-1.5">
                    <span className="w-6 text-right text-[10px] font-semibold text-[#94A3B8]">
                      R{row.rowIndex}
                    </span>
                    {row.seats.map((seat) => {
                      const isSelected = seat.id === selectedSeatId;
                      const clickable =
                        !readOnly &&
                        (allowSelectingUnavailable ||
                          seat.availabilityStatus === 'AVAILABLE' ||
                          isSelected);
                      const hasAisle = aisleAfterCols.includes(seat.colIndex);
                      const c = getCabinColors(
                        seat.availabilityStatus,
                        isSelected,
                        clickable,
                      );
                      return (
                        <div
                          key={seat.id}
                          className={hasAisle ? 'mr-4 sm:mr-6' : ''}
                        >
                          <button
                            type="button"
                            disabled={!clickable}
                            onClick={() => onSelectSeat(seat)}
                            aria-label={`Seat ${seat.seatNumber} — ${seat.availabilityStatus}`}
                            className={`flex h-10 w-11 flex-col items-center justify-center rounded-lg border text-[10px] font-bold transition-all sm:h-11 sm:w-12 ${c.shell} ${c.text}`}
                          >
                            <Armchair className="h-3 w-3 opacity-80" />
                            <span className="mt-0.5 leading-none">
                              {seat.seatNumber}
                            </span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </>
          )}
            </div>
          </div>
        </div>
      </div>

      {/* Accessible Quick Cabin Selector on Small Screens */}
      {!readOnly && !allowSelectingUnavailable ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E3EAF2] bg-[#FAFBFD] px-3.5 py-2.5 text-xs sm:hidden">
          <label
            htmlFor={`quick-cabin-${hallCode}`}
            className="font-semibold text-[#29384C]"
          >
            Quick Select Available Cabin:
          </label>
          <select
            id={`quick-cabin-${hallCode}`}
            value={selectedSeatId ?? ''}
            onChange={(e) => {
              const found = seats.find((s) => s.id === e.target.value);
              if (found) onSelectSeat(found);
            }}
            className="min-h-9 rounded-lg border border-[#E3EAF2] bg-white px-2.5 py-1 text-xs font-semibold text-[#29384C] focus:border-[#477BC4] focus:outline-none"
          >
            <option value="">Choose cabin...</option>
            {seats
              .filter(
                (s) =>
                  s.availabilityStatus === 'AVAILABLE' ||
                  s.id === selectedSeatId,
              )
              .map((s) => (
                <option key={s.id} value={s.id}>
                  Cabin {s.seatNumber} (Row {s.rowIndex})
                </option>
              ))}
          </select>
        </div>
      ) : null}
    </div>
  );
}
