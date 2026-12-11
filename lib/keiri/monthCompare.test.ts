import { test } from "node:test";
import assert from "node:assert/strict";
import {
  prevMonthOf,
  daysInMonth,
  mergeDays,
  changeRate,
  compareByDate,
  sumUpTo,
  weekdayAverages,
} from "./monthCompare.ts";

test("先月は年をまたぐ", () => {
  assert.equal(prevMonthOf("2026-12"), "2026-11");
  assert.equal(prevMonthOf("2027-01"), "2026-12");
  assert.equal(daysInMonth("2026-11"), 30);
  assert.equal(daysInMonth("2027-02"), 28);
});

test("Square・Uber・出店を日ごとにまとめ、出店は別に持つ", () => {
  const days = mergeDays(
    [{ day: "2026-11-21", sales: 30000, count: 20 }],
    [{ date: "2026-11-21", subtotal: 1500 }, { date: "2026-11-22", subtotal: 900 }],
    [{ date: "2026-11-21", amount: 35300 }],
  );
  assert.deepEqual(days, [
    { day: "2026-11-21", sales: 66800, count: 21, event: 35300 },
    { day: "2026-11-22", sales: 900, count: 1, event: 0 },
  ]);
});

test("増減は片方が 0 なら出さない", () => {
  assert.equal(changeRate(110, 100), 10);
  assert.equal(changeRate(92, 100), -8);
  assert.equal(changeRate(0, 100), null);
  assert.equal(changeRate(100, 0), null);
});

test("同じ日付で並べる。先月に無い日付は null", () => {
  const cur = [{ day: "2026-12-31", sales: 5000, count: 3, event: 0 }];
  const prev = [{ day: "2026-11-30", sales: 4000, count: 2, event: 0 }];
  const rows = compareByDate("2026-12", cur, prev, 31);
  assert.equal(rows.length, 31);
  assert.deepEqual(rows[29], { day: "2026-12-30", cur: 0, curEvent: 0, prevDay: "2026-11-30", prev: 4000, prevEvent: 0 });
  assert.deepEqual(rows[30], { day: "2026-12-31", cur: 5000, curEvent: 0, prevDay: null, prev: 0, prevEvent: 0 });
});

test("upto 日までの合計と、出店を除いた店の分", () => {
  const days = [
    { day: "2026-11-01", sales: 20000, count: 10, event: 0 },
    { day: "2026-11-08", sales: 60000, count: 12, event: 41000 },
    { day: "2026-11-12", sales: 30000, count: 15, event: 0 },
  ];
  assert.deepEqual(sumUpTo(days, 11), { total: 80000, store: 39000 });
  assert.deepEqual(sumUpTo(days, 30), { total: 110000, store: 69000 });
});

test("曜日の平均は店の分だけ、売上のない日と今日を数えない", () => {
  const days = [
    { day: "2026-11-07", sales: 30000, count: 10, event: 0 }, // 土
    { day: "2026-11-14", sales: 50000, count: 15, event: 0 }, // 土
    { day: "2026-11-08", sales: 60000, count: 12, event: 41000 }, // 日（出店を除くと 19000）
    { day: "2026-11-21", sales: 35300, count: 0, event: 35300 }, // 土（出店だけの日は数えない）
    { day: "2026-11-28", sales: 9000, count: 3, event: 0 }, // 土（今日＝途中）
  ];
  const w = weekdayAverages(days, "2026-11-28");
  assert.deepEqual(w[6], { days: 2, total: 80000, avg: 40000 });
  assert.deepEqual(w[0], { days: 1, total: 19000, avg: 19000 });
  assert.deepEqual(w[1], { days: 0, total: 0, avg: 0 });
});
