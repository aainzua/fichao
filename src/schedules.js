function buildSchedule(rules, { mode, type, days, date, entry, exit }) {
  const cleanDate = date?.trim();
  if (type === 'exception' && !/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    return { error: 'invalid' };
  }
  if (type === 'exception') {
    const sameDate = rules.filter((rule) => rule.date === cleanDate);
    if (mode === 'off') {
      if (sameDate.some((rule) => rule.mode !== 'off'))
        return { error: 'dayConflict' };
      if (sameDate.length) return { error: 'alreadyAdded' };
      return {
        rules: [
          ...rules,
          { date: cleanDate, mode, action: 'in', at: '00:00', allDay: true },
        ],
      };
    }
    if (sameDate.some((rule) => rule.allDay)) return { error: 'dayConflict' };
  }
  const times = [
    ['in', entry.trim()],
    ['out', exit.trim()],
  ].filter(([, at]) => at);
  if (
    !times.length ||
    times.some(([, at]) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(at)) ||
    (type === 'weekday' && !days.length)
  ) {
    return { error: 'invalid' };
  }
  const next = [...rules];
  for (const period of type === 'weekday'
    ? days.map((day) => ({ day }))
    : [{ date: cleanDate }]) {
    for (const [action, at] of times) {
      const existing = rules.find(
        (r) =>
          r.day === period.day &&
          r.date === period.date &&
          r.at === at &&
          r.action === action,
      );
      if (existing && existing.mode !== mode) {
        return { error: 'modeConflict' };
      }
      if (!existing) next.push({ ...period, at, action, mode });
    }
  }
  if (next.length === rules.length) {
    return { error: 'alreadyAdded' };
  }
  return { rules: next };
}

module.exports = { buildSchedule };
