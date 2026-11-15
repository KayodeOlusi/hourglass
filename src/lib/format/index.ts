// Display formatting in the device's locale. Inputs are ISO strings or Dates.

type DateInput = string | Date;
const toDate = (value: DateInput) => (typeof value === 'string' ? new Date(value) : value);

const fmt = {
  time: new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }),
  month: new Intl.DateTimeFormat(undefined, { month: 'short' }),
  weekdayDate: new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
  date: new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
  shortDate: new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }),
};

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

function startOfDay(value: DateInput) {
  const d = new Date(toDate(value));
  d.setHours(0, 0, 0, 0);
  return d;
}

// Whole calendar days from today (0 = today, 1 = tomorrow, -1 = yesterday).
function dayOffset(value: DateInput, now = new Date()) {
  return Math.round((startOfDay(value).getTime() - startOfDay(now).getTime()) / (24 * HOUR));
}

const formatTime = (value: DateInput) => fmt.time.format(toDate(value));
const formatMonthShort = (value: DateInput) => fmt.month.format(toDate(value)).toUpperCase().replace('.', '');
const formatDayNumber = (value: DateInput) => String(toDate(value).getDate()).padStart(2, '0');
const formatWeekdayDate = (value: DateInput) => fmt.weekdayDate.format(toDate(value));
const formatDate = (value: DateInput) => fmt.date.format(toDate(value));
const formatShortDate = (value: DateInput) => fmt.shortDate.format(toDate(value));
const formatTimeRange = (start: DateInput, end: DateInput) => `${formatTime(start)} – ${formatTime(end)}`;

// "Today · 2:46 PM", "Yesterday", "Jun 24".
function formatStamp(value: DateInput) {
  const offset = dayOffset(value);
  if (offset === 0) return `Today · ${formatTime(value)}`;
  if (offset === -1) return 'Yesterday';
  return formatShortDate(value);
}

// Activity rows: the time for today, otherwise "Yesterday" / "Jun 24".
function formatActivityTime(value: DateInput) {
  return dayOffset(value) === 0 ? formatTime(value) : formatStamp(value);
}

// Hero pill: "Happening now", "in 25 min", "in 2 hours", "Tomorrow", "Mon, Jun 29".
function formatUntil(start: DateInput, end: DateInput, now = new Date()) {
  const startMs = toDate(start).getTime();
  if (startMs <= now.getTime() && toDate(end).getTime() > now.getTime()) return 'Happening now';
  const diff = startMs - now.getTime();
  if (diff < HOUR) return `in ${Math.max(1, Math.round(diff / MINUTE))} min`;
  const offset = dayOffset(start, now);
  if (offset === 0) {
    const hours = Math.round(diff / HOUR);
    return `in ${hours} hour${hours === 1 ? '' : 's'}`;
  }
  if (offset === 1) return 'Tomorrow';
  return formatWeekdayDate(start);
}

function formatDuration(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h} hr ${m} min` : `${h} hr`;
}

// "15 minutes before", "1 hour before", "At start", "Off".
function formatLeadTime(minutes: number | null) {
  if (minutes === null) return 'Off';
  if (minutes === 0) return 'At start';
  if (minutes % 1440 === 0) return `${minutes / 1440} day${minutes === 1440 ? '' : 's'} before`;
  if (minutes % 60 === 0) return `${minutes / 60} hour${minutes === 60 ? '' : 's'} before`;
  return `${minutes} minutes before`;
}

// Compact lead time for settings rows: "15 min", "1 hr", "1 day", "At start".
function formatLeadShort(minutes: number) {
  if (minutes === 0) return 'At start';
  if (minutes % 1440 === 0) return `${minutes / 1440} day${minutes === 1440 ? '' : 's'}`;
  if (minutes % 60 === 0) return `${minutes / 60} hr`;
  return `${minutes} min`;
}

// Local "YYYY-MM-DD" of a Date.
function toDateKey(value: DateInput) {
  const d = toDate(value);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export {
  dayOffset,
  formatTime,
  formatMonthShort,
  formatDayNumber,
  formatWeekdayDate,
  formatDate,
  formatShortDate,
  formatTimeRange,
  formatStamp,
  formatActivityTime,
  formatUntil,
  formatDuration,
  formatLeadTime,
  formatLeadShort,
  toDateKey,
};
