const WITH_ZONE: Intl.DateTimeFormatOptions = {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZoneName: 'short',
};

/** A server timestamp in the viewer's local time with the zone abbreviation, e.g. "24 Nov 2026, 18:36 GST". */
export const formatLocalTime = (iso: string): string => {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('en-GB', WITH_ZONE).format(at);
  } catch {
    return at.toString();
  }
};
