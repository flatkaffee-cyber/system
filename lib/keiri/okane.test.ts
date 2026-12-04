import { test } from "node:test";
import assert from "node:assert/strict";
import { buildOkane, monthProfitFromTrial } from "./okane.ts";

// 2026-12-03 の freee の数字（現預金 145,300・9〜11月の損益）に近い形
const base = {
  cash: 145_300,
  profits: [
    { month: "2026-09", profit: -162_355 },
    { month: "2026-10", profit: -414_257 },
    { month: "2026-11", profit: -10_724 },
  ],
  months: ["2026-12", "2027-01", "2027-02", "2027-03"],
  loanPrincipal: { "2027-01": 47_000, "2027-02": 58_000, "2027-03": 58_000 },
  repay: { "2026-12": 90_000, "2027-01": 90_000, "2027-02": 90_000, "2027-03": 90_000 },
  oneOffs: [{ month: "2026-12", label: "社会保険 9月分", amount: 66_853 }],
};

test("先月と同じ・3か月平均の2通りで、月末の残りを積み上げる", () => {
  const v = buildOkane(base);
  assert.equal(v.scenarios[0].monthlyProfit, -10_724);
  assert.equal(v.scenarios[1].monthlyProfit, Math.round((-162_355 - 414_257 - 10_724) / 3));
  // 12月: 145,300 − 10,724 − 90,000 − 66,853
  assert.equal(v.rows[0].end.last, 145_300 - 10_724 - 90_000 - 66_853);
  assert.equal(v.rows[0].oneOff, 66_853);
  assert.deepEqual(v.rows[0].oneOffLabels, ["社会保険 9月分"]);
  // 1月は公庫の元金も引く
  assert.equal(v.rows[1].end.last, v.rows[0].end.last - 10_724 - 47_000 - 90_000);
});

test("足りなくなる最初の月と、何か月目かを出す", () => {
  const v = buildOkane(base);
  // 先月と同じ: 12月末 −22,277 → 今月中に足りなくなる
  assert.equal(v.scenarios[0].shortMonth, "2026-12");
  assert.equal(v.scenarios[0].monthsLeft, 1);
  assert.equal(v.scenarios[1].shortMonth, "2026-12");
});

test("お金が減らなければ monthsLeft は null", () => {
  const v = buildOkane({ ...base, profits: [{ month: "2026-11", profit: 300_000 }], oneOffs: [] });
  assert.equal(v.scenarios[0].monthsLeft, null);
  assert.equal(v.scenarios[0].shortMonth, null);
  assert.equal(v.scenarios[1].label, "直近1か月の平均なら");
});

test("損益が無いときは0として扱う", () => {
  const v = buildOkane({ ...base, profits: [] });
  assert.equal(v.scenarios[0].monthlyProfit, 0);
  assert.equal(v.scenarios[1].monthlyProfit, 0);
});

test("試算表の税引前の行から、その月の損益を出す", () => {
  const balances = [
    { total_line: true, account_category_name: "売上高", closing_balance: 3_008_102, opening_balance: 2_169_133 },
    { total_line: true, account_category_name: "税引前当期純損益金額", closing_balance: -3_198_658, opening_balance: -3_187_934 },
  ];
  assert.equal(monthProfitFromTrial(balances), -10_724);
  assert.equal(monthProfitFromTrial([]), null);
});
