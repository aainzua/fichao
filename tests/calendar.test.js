const test = require('node:test');
const assert = require('node:assert/strict');
const { monthDays, moveMonth, summarize } = require('../src/calendar');
const p = (time, action) => ({ time, action });
test('mes bisiesto y navegación diciembre-enero', () => {
  const cells = monthDays('2024-02-20');
  assert.equal(cells[3], '2024-02-01');
  assert.equal(cells.filter(Boolean).length, 29);
  assert.equal(moveMonth('2025-01-31', -1), '2024-12-01');
});
test('varios tramos y entrada pendiente', () => {
  const date = '2026-03-20 ';
  const day = summarize([
    p(date + '08:00:00', 'in'),
    p(date + '13:00:00', 'out'),
    p(date + '15:00:00', 'in'),
  ]).get(date.trim());
  assert.equal(day.minutes, 300);
  assert.equal(day.incomplete, true);
});
test('turno nocturno y cambio horario del centro de trabajo', () => {
  const days = summarize(
    [p('2026-03-28 22:00:00', 'in'), p('2026-03-29 06:00:00', 'out')],
    'Europe/Madrid',
  );
  assert.equal(days.get('2026-03-28').minutes, 120);
  assert.equal(days.get('2026-03-29').minutes, 300);
  assert.equal(days.get('2026-03-28').rows.length, 2);
});
test('salida aislada y entrada repetida', () => {
  const day = summarize([
    p('2026-05-01 06:30:00', 'out'),
    p('2026-05-01 08:00:00', 'in'),
    p('2026-05-01 09:00:00', 'in'),
    p('2026-05-01 10:00:00', 'out'),
  ]).get('2026-05-01');
  assert.equal(day.minutes, 60);
  assert.equal(day.incomplete, true);
});
