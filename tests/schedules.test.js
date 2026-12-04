const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSchedule } = require('../src/schedules');

const morning = {
  mode: 'notify',
  type: 'weekday',
  days: [1, 3, 5],
  entry: '08:00',
  exit: '13:00',
};

test('añade ambos tramos solo a los días elegidos', () => {
  const first = buildSchedule([], morning).rules;
  const second = buildSchedule(first, {
    ...morning,
    entry: '14:00',
    exit: '17:00',
  }).rules;
  assert.equal(first.length, 6);
  assert.deepEqual(
    second.map((r) => r.day),
    [1, 1, 3, 3, 5, 5, 1, 1, 3, 3, 5, 5],
  );
  assert.deepEqual(
    second.filter((r) => r.day === 3).map((r) => r.at),
    ['08:00', '13:00', '14:00', '17:00'],
  );
});

test('completa un lote parcialmente añadido y rechaza conflictos sin modificarlo', () => {
  const first = buildSchedule([], { ...morning, days: [5], exit: '' }).rules;
  assert.deepEqual(buildSchedule(first, morning).rules.length, 6);
  assert.equal(
    buildSchedule(first, { ...morning, mode: 'auto' }).error,
    'modeConflict',
  );
  assert.equal(
    buildSchedule(first, { ...morning, days: [5], exit: '' }).error,
    'alreadyAdded',
  );
  assert.equal(first.length, 1);
});

test('una excepción de solo salida conserva su fecha', () => {
  const date = '2026-12-18';
  assert.deepEqual(
    buildSchedule([], { ...morning, entry: '', type: 'exception', date }).rules,
    [{ date, action: 'out', at: '13:00', mode: 'notify' }],
  );
  assert.equal(
    buildSchedule([], { ...morning, exit: '24:00' }).error,
    'invalid',
  );
});
test('día sin acción sin horas y conflicto con excepciones activas', () => {
  const draft = {
    ...morning,
    type: 'exception',
    date: ' 2026-12-10 ',
    entry: '',
    exit: '',
    mode: 'off',
  };
  const result = buildSchedule([], draft).rules;
  assert.equal(result[0].allDay, true);
  assert.equal(result[0].date, '2026-12-10');
  assert.equal(buildSchedule(result, draft).error, 'alreadyAdded');
  const alert = { ...draft, entry: '09:00', mode: 'notify' };
  assert.equal(buildSchedule(result, alert).error, 'dayConflict');
  assert.equal(
    buildSchedule(buildSchedule([], alert).rules, draft).error,
    'dayConflict',
  );
});
