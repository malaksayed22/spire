const pad = (value: number): string => String(value).padStart(2, '0');

/** HH:mm in local time, as shown beneath a message. */
export const formatTime = (at: number): string => {
  const date = new Date(at);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
};
