/** Web top bar: `Today at 5:53 pm` (no sender line in chrome) */
export function formatWebViewerTopTime(sentAt: number): string {
  const d = new Date(sentAt);
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  const clock = d
    .toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
    .replace(/\s*AM\s*/i, ' am ')
    .replace(/\s*PM\s*/i, ' pm ')
    .trim();
  if (isToday) {
    return `Today at ${clock}`;
  }
  const datePart = d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  return `${datePart} at ${clock}`;
}

export function formatViewerHeaderTime(sentAt: number): string {
  const d = new Date(sentAt);
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  const time = d.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
  if (isToday) {
    return `Today ${time}`;
  }
  const datePart = d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  return `${datePart} ${time}`;
}
