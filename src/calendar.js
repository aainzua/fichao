function isoDay(date) {
  return date.toISOString().slice(0, 10);
}
function moveMonth(day, offset) {
  const d = new Date(day + 'T12:00:00Z');
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + offset);
  return isoDay(d);
}
function monthDays(day) {
  const d = new Date(moveMonth(day, 0) + 'T12:00:00Z');
  const month = d.getUTCMonth();
  const cells = Array((d.getUTCDay() + 6) % 7).fill(null);
  while (d.getUTCMonth() === month) {
    cells.push(isoDay(d));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  while (cells.length % 7) cells.push(null);
  return cells;
}
// Split intervals at civil midnight in the workplace time zone.
function summarize(history, zone = 'UTC') {
  const days = new Map();
  const get = (day) => {
    if (!days.has(day))
      days.set(day, { rows: [], minutes: 0, incomplete: false });
    return days.get(day);
  };
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const instant = (wall) => {
    let candidate = wall;
    for (let i = 0; i < 3; i++) {
      const p = Object.fromEntries(
        formatter
          .formatToParts(new Date(candidate))
          .map((v) => [v.type, v.value]),
      );
      const observed = Date.UTC(
        +p.year,
        +p.month - 1,
        +p.day,
        +p.hour % 24,
        +p.minute,
        +p.second,
      );
      if (observed === wall) break;
      candidate += wall - observed;
    }
    return candidate;
  };
  let open;
  for (const record of history) {
    const day = record.time.slice(0, 10);
    get(day).rows.push(record);
    if (record.action === 'in') {
      if (open) get(open.time.slice(0, 10)).incomplete = true;
      open = record;
      continue;
    }
    if (!open) {
      get(day).incomplete = true;
      continue;
    }
    let start = Date.parse(open.time.replace(' ', 'T') + 'Z');
    const end = Date.parse(record.time.replace(' ', 'T') + 'Z');
    while (start < end) {
      const key = isoDay(new Date(start));
      const boundary = Math.min(end, Date.parse(key + 'T00:00:00Z') + 86400000);
      const detail = get(key);
      detail.minutes += (instant(boundary) - instant(start)) / 60000;
      if (key !== open.time.slice(0, 10)) detail.rows.push(open);
      if (key !== day) detail.rows.push(record);
      start = boundary;
    }
    open = null;
  }
  if (open) get(open.time.slice(0, 10)).incomplete = true;
  return days;
}
module.exports = { monthDays, moveMonth, summarize };
