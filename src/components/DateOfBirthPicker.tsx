import { CustomSelect } from './CustomSelect';

interface DateOfBirthPickerProps {
  value: string; // YYYY-MM-DD
  onChange: (value: string) => void;
  hasError?: boolean;
}

const MONTHS = [
  { value: '01', label: 'January' },
  { value: '02', label: 'February' },
  { value: '03', label: 'March' },
  { value: '04', label: 'April' },
  { value: '05', label: 'May' },
  { value: '06', label: 'June' },
  { value: '07', label: 'July' },
  { value: '08', label: 'August' },
  { value: '09', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
];

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 70 }, (_, idx) => {
  const y = String(CURRENT_YEAR - idx);
  return { value: y, label: y };
});

function getDaysInMonth(year: number, month: number): number {
  if (!year || !month) return 31;
  return new Date(year, month, 0).getDate();
}

export function DateOfBirthPicker({
  value,
  onChange,
  hasError = false,
}: DateOfBirthPickerProps) {
  const [year = '', month = '', day = ''] = value ? value.split('-') : [];
  const maxDays = getDaysInMonth(Number(year), Number(month));

  const days = Array.from({ length: maxDays }, (_, idx) => {
    const d = String(idx + 1).padStart(2, '0');
    return { value: d, label: d };
  });

  const updatePart = (nextYear: string, nextMonth: string, nextDay: string) => {
    const max = getDaysInMonth(Number(nextYear), Number(nextMonth));
    const safeDay =
      nextDay && Number(nextDay) > max ? String(max).padStart(2, '0') : nextDay;

    if (nextYear && nextMonth && safeDay) {
      onChange(`${nextYear}-${nextMonth}-${safeDay}`);
    } else if (!nextYear && !nextMonth && !safeDay) {
      onChange('');
    } else {
      onChange(`${nextYear}-${nextMonth}-${safeDay}`);
    }
  };

  return (
    <div className="mt-1.5 grid grid-cols-12 gap-2 sm:gap-2.5">
      <div className="col-span-4 sm:col-span-3">
        <CustomSelect
          value={day}
          onChange={(d) => updatePart(year, month, d)}
          options={days}
          placeholder="Day"
          hasError={hasError}
          compact
          dense
          noTruncate
          autoScrollSelected
          menuClassName="min-w-full w-max max-w-[calc(100vw-2rem)]"
        />
      </div>
      <div className="col-span-8 sm:col-span-5">
        <CustomSelect
          value={month}
          onChange={(m) => updatePart(year, m, day)}
          options={MONTHS}
          placeholder="Month"
          hasError={hasError}
          compact
          dense
          noTruncate
          autoScrollSelected
          menuClassName="min-w-full w-max max-w-[calc(100vw-2rem)]"
        />
      </div>
      <div className="col-span-12 sm:col-span-4">
        <CustomSelect
          value={year}
          onChange={(y) => updatePart(y, month, day)}
          options={YEARS}
          placeholder="Year"
          hasError={hasError}
          compact
          dense
          noTruncate
          autoScrollSelected
          menuClassName="min-w-full w-max max-w-[calc(100vw-2rem)]"
        />
      </div>
    </div>
  );
}
