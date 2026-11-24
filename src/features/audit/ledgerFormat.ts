import type { ResponseStatus } from '@/contract/api';

const pad = (value: number): string => String(value).padStart(2, '0');

/** `hh:mm:ss` in the viewer's local time, as printed in a ledger line. */
export const localClock = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--:--';
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

const localDateTimeFormat = new Intl.DateTimeFormat('en-GB', {
  year: 'numeric',
  month: 'short',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
  timeZoneName: 'short',
});

/** Local date and time with the time-zone abbreviation, e.g. "24 Nov 2026, 22:40:02 GMT+4". */
export const localDateTime = (iso: string): string => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : localDateTimeFormat.format(date);
};

export const statusWord = {
  ok: 'OK',
  declined: 'DECLINED',
  failed: 'FAILED',
  blocked: 'BLOCKED',
} as const satisfies Record<ResponseStatus, string>;

export const statusTone = {
  ok: 'success',
  declined: 'muted',
  failed: 'danger',
  blocked: 'danger',
} as const satisfies Record<ResponseStatus, 'success' | 'muted' | 'danger'>;
