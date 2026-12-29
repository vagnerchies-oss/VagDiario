export function getTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseLocalDate(dateIso: string): Date | null {
  if (!ISO_DATE_RE.test(dateIso)) return null;
  const [year, month, day] = dateIso.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

export function addDaysIso(dateIso: string, delta: number): string {
  const date = parseLocalDate(dateIso);
  if (!date) return dateIso;
  date.setDate(date.getDate() + delta);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDatePtBr(dateIso: string): string {
  const date = parseLocalDate(dateIso);
  if (!date) return dateIso;
  const [, month, day] = dateIso.split('-').map(Number);
  const year = date.getFullYear();
  const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' })
    .format(date)
    .replace(/\.$/, '');
  const dd = String(day).padStart(2, '0');
  const mm = String(month).padStart(2, '0');
  return `${weekday}, ${dd}/${mm}/${year}`;
}
