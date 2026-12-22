import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isISODate,
  isMonthKey,
  isYearKey,
  parseISODate,
  toISO,
  monthKeyOf,
  yearKeyOf,
  deriveDateKeys,
  addDays,
  addMonths,
  addYears,
  daysBetween,
  lastDayOfMonth,
  rangeOfMonth,
  rangeOfYear,
  enumerateDates,
  enumerateMonthsOfYear,
  weekdayOf,
  daysSince,
  compareISODate,
  sortByDateDesc,
  todayISO,
  currentMonthKey,
} from '../../src/domain/dates.js';

test('isISODate 只接受 YYYY-MM-DD 且日期真實存在', () => {
  assert.equal(isISODate('2026-12-22'), true);
  assert.equal(isISODate('2026-02-30'), false);
  assert.equal(isISODate('2026-13-01'), false);
  assert.equal(isISODate('2026-1-1'), false);
  assert.equal(isISODate(''), false);
  assert.equal(isISODate(null), false);
});

test('isMonthKey / isYearKey', () => {
  assert.equal(isMonthKey('2026-12'), true);
  assert.equal(isMonthKey('2026-13'), false);
  assert.equal(isMonthKey('2026-12-01'), false);
  assert.equal(isYearKey('2026'), true);
  assert.equal(isYearKey('202'), false);
});

test('parseISODate 用 UTC 中午，避免時區跨日', () => {
  const d = parseISODate('2026-03-01');
  assert.equal(d.toISOString(), '2026-03-01T12:00:00.000Z');
  assert.equal(parseISODate('bad'), null);
});

test('toISO 反向轉回字串', () => {
  assert.equal(toISO(new Date(Date.UTC(2026, 0, 5, 12))), '2026-01-05');
  assert.equal(toISO(null), '');
});

test('monthKeyOf / yearKeyOf / deriveDateKeys', () => {
  assert.equal(monthKeyOf('2026-12-22'), '2026-12');
  assert.equal(yearKeyOf('2026-12-22'), '2026');
  assert.deepEqual(deriveDateKeys('2026-12-22'), {
    date: '2026-12-22',
    month_key: '2026-12',
    year_key: '2026',
  });
  assert.equal(deriveDateKeys('bad').date, '');
  assert.equal(deriveDateKeys('bad').month_key, '');
});

test('addDays / addMonths / addYears 跨月跨年正確', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(addDays('2024-02-28', 1), '2024-02-29');
  // 月鍵輸入 → 回月鍵
  assert.equal(addMonths('2026-01', 1), '2026-02');
  assert.equal(addMonths('2026-01', -2), '2025-11');
  // 日期輸入 → 回日期，並把日夾到該月最後一天
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(addYears('2024-02-29', 1), '2025-02-28');
  assert.equal(addYears('2026-12-31', 2), '2028-12-31');
  assert.equal(addMonths('bad', 1), '');
});

test('daysBetween / daysSince', () => {
  assert.equal(daysBetween('2026-01-01', '2026-01-31'), 30);
  assert.equal(daysBetween('2026-01-31', '2026-01-01'), -30);
  assert.equal(daysBetween('bad', '2026-01-01'), null);
  assert.equal(daysSince('bad'), null);
});

test('lastDayOfMonth / rangeOfMonth / rangeOfYear', () => {
  assert.equal(lastDayOfMonth('2026-02'), 28);
  assert.equal(lastDayOfMonth('2024-02'), 29);
  assert.deepEqual(rangeOfMonth('2026-02'), {
    start: '2026-02-01',
    end: '2026-02-28',
    days: 28,
  });
  const year = rangeOfYear('2026');
  assert.equal(year.start, '2026-01-01');
  assert.equal(year.end, '2026-12-31');
  assert.equal(year.months.length, 12);
  assert.deepEqual(year.months.slice(0, 2), ['2026-01', '2026-02']);
});

test('enumerateDates / enumerateMonthsOfYear', () => {
  assert.deepEqual(enumerateDates('2026-01-01', '2026-01-03'), [
    '2026-01-01',
    '2026-01-02',
    '2026-01-03',
  ]);
  assert.equal(enumerateMonthsOfYear('2026').length, 12);
  assert.equal(enumerateMonthsOfYear('2026')[11], '2026-12');
});

test('weekdayOf 回傳星期字（星期一到星期日）', () => {
  // 2026-12-22 是星期二
  assert.equal(weekdayOf('2026-12-22'), '二');
  assert.equal(weekdayOf('2026-12-21'), '一');
  assert.equal(weekdayOf('bad') === null || weekdayOf('bad') === '', true);
});

test('compareISODate / sortByDateDesc', () => {
  assert.equal(compareISODate('2026-01-01', '2026-01-02'), -1);
  assert.equal(compareISODate('2026-01-02', '2026-01-02'), 0);
  const rows = [{ date: '2026-01-01' }, { date: '2026-03-01' }, { date: '2026-02-01' }];
  assert.deepEqual(sortByDateDesc(rows).map((r) => r.date), ['2026-03-01', '2026-02-01', '2026-01-01']);
});

test('todayISO / currentMonthKey 格式正確', () => {
  assert.equal(isISODate(todayISO()), true);
  assert.equal(isMonthKey(currentMonthKey()), true);
  assert.equal(currentMonthKey(), todayISO().slice(0, 7));
});
