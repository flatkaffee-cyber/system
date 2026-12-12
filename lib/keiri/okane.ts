// お金の見通し（/okane）。手元の現預金が、このままだと何か月もつかを出す。
// 2026-12-04「破綻では？」「P/Lはどこ？」をきっかけに作った。
//
// 考え方:
//   毎月の増減 ＝ 毎月の損益（freee）− 公庫の元金返済 − 立替（役員借入金）の返済 − 一回きりの支払い
//   ・利息は freee の損益に費用として入っているので、公庫は元金だけ引く
//   ・減価償却は今は毎月入れていない（決算でまとめて）ので、損益をそのまま現金の増減とみなす
//   ・損益の見込みは2通り出す（先月と同じ／直近3か月の平均）。1か月だけだとぶれるため
//
// 純粋な関数。実行時に他のファイルを import しない（テストから .ts 付きで読むため）。

export type MonthProfit = { month: string; profit: number };

export type OneOff = { month: string; label: string; amount: number };

export type OkaneInput = {
  /** 今の現預金（現金＋預金） */
  cash: number;
  /** 締まった月の損益。古い順 */
  profits: MonthProfit[];
  /** 見通しを出す月。今月から順に */
  months: string[];
  /** 月ごとの公庫の元金返済（まだ払っていない分だけ） */
  loanPrincipal: Record<string, number>;
  /** 月ごとの立替の返済予定（まだ払っていない分だけ） */
  repay: Record<string, number>;
  /** 期限切れの社会保険など、一回きりの支払い */
  oneOffs: OneOff[];
};

export type ScenarioKey = "last" | "avg3";

export type Scenario = {
  key: ScenarioKey;
  label: string;
  /** 見込みに使う毎月の損益 */
  monthlyProfit: number;
  /** 何か月目の終わりにお金が足りなくなるか（今月＝1）。見通しの期間内に足りなくならなければ null */
  monthsLeft: number | null;
  /** 足りなくなる月 */
  shortMonth: string | null;
};

export type OkaneRow = {
  month: string;
  loan: number;
  repay: number;
  oneOff: number;
  oneOffLabels: string[];
  /** 月末の残りの見込み（シナリオごと） */
  end: Record<ScenarioKey, number>;
};

export type OkaneView = {
  cash: number;
  scenarios: Scenario[];
  rows: OkaneRow[];
};

const sumOf = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

export function buildOkane(input: OkaneInput): OkaneView {
  const recent = input.profits.slice(-3);
  const last = input.profits[input.profits.length - 1]?.profit ?? 0;
  const avg3 = recent.length ? Math.round(sumOf(recent.map((p) => p.profit)) / recent.length) : 0;
  const scenarios: Scenario[] = [
    { key: "last", label: "先月と同じなら", monthlyProfit: last, monthsLeft: null, shortMonth: null },
    { key: "avg3", label: `直近${recent.length || 3}か月の平均なら`, monthlyProfit: avg3, monthsLeft: null, shortMonth: null },
  ];

  const balance: Record<ScenarioKey, number> = { last: input.cash, avg3: input.cash };
  const rows: OkaneRow[] = input.months.map((month, i) => {
    const loan = input.loanPrincipal[month] ?? 0;
    const repay = input.repay[month] ?? 0;
    const offs = input.oneOffs.filter((o) => o.month === month);
    const oneOff = sumOf(offs.map((o) => o.amount));
    const end = {} as Record<ScenarioKey, number>;
    for (const sc of scenarios) {
      balance[sc.key] += sc.monthlyProfit - loan - repay - oneOff;
      end[sc.key] = balance[sc.key];
      if (balance[sc.key] < 0 && sc.monthsLeft === null) {
        sc.monthsLeft = i + 1;
        sc.shortMonth = month;
      }
    }
    return { month, loan, repay, oneOff, oneOffLabels: offs.map((o) => o.label), end };
  });

  return { cash: input.cash, scenarios, rows };
}

/** freee の損益の試算表（月）から、その月の税引前の損益。total_line の closing − opening */
export function monthProfitFromTrial(
  balances: { total_line?: boolean; account_category_name?: string; closing_balance: number; opening_balance: number }[],
): number | null {
  const b = balances.find((x) => x.total_line && x.account_category_name === "税引前当期純損益金額");
  return b ? b.closing_balance - b.opening_balance : null;
}
