export const periods = [
  { value: 'morning', label: 'Manhã', icon: 'sunrise' },
  { value: 'afternoon', label: 'Tarde', icon: 'sun' },
  { value: 'evening', label: 'Noite', icon: 'moon' },
] as const;

export type Period = typeof periods[number]['value'];

export function periodLabel(period: Period) {
  return periods.find(item => item.value === period)?.label ?? '';
}

export function localDate(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(part => String(part).padStart(2, '0')).join('-');
}

export function calendarDate(iso: string) {
  return new Date(iso + 'T12:00:00Z');
}

export function dateLabel(date: string) {
  return date.split('-').reverse().join('/');
}

export function monthGrid(date: Date) {
  const first = new Date(date.valueOf());
  first.setUTCDate(1);
  const end = new Date(first.valueOf());
  end.setUTCMonth(end.getUTCMonth() + 1, 0);

  const cells = Array.from({ length: first.getUTCDay() + end.getUTCDate() }, (_, index) => {
    const day = index - first.getUTCDay() + 1;
    if (day < 1) return null;
    const current = new Date(first.valueOf());
    current.setUTCDate(day);
    return { day, iso: current.toISOString().slice(0, 10) };
  });
  while (cells.length % 7) cells.push(null);
  return cells;
}
