import { NextRequest, NextResponse } from "next/server";
import { pickSource } from "@/lib/freeeMirror/source";
import { jstDate, jstMonth, periodOf, shiftMonth } from "@/lib/keiri/period";
import { buildOkane, monthProfitFromTrial, type MonthProfit, type OkaneView } from "@/lib/keiri/okane";
import { personAdvances } from "@/lib/kariire";
import { paymentsIn } from "@/lib/loans";
import { overdueNotices, totalOf } from "@/lib/shaho";

export const runtime = "nodejs";

/** 見通しを出す月数（今月を含む） */
const HORIZON = 12;

export type OkaneResponse = OkaneView & {
  today: string;
  /** 見込みに使った締まった月の損益（古い順） */
  profits: MonthProfit[];
  /** 公庫の返済（利息込み）。表に出す */
  loanTotal: Record<string, number>;
  /** 立替の返済予定が読めたか */
  repayOk: boolean;
  warnings: string[];
};

// GET /api/okane … 手元のお金がこのままだと何か月もつか（/okane の画面用）
export async function GET(req: NextRequest) {
  try {
    const src = await pickSource(req);
    const today = jstDate();
    const thisMonth = jstMonth();
    const warnings: string[] = [];

    // 現預金: 貸借の試算表で、科目の分類が「現金・預金」のものの残高の合計
    const [items, bs] = await Promise.all([src.accountItems(), src.trialBsPartner(periodOf(thisMonth).fiscalYear)]);
    if (!bs) return NextResponse.json({ error: "freee の貸借の数字が読めませんでした" }, { status: 502 });
    const cashIds = new Set(items.filter((i) => i.categories?.includes("現金・預金")).map((i) => i.id));
    const cash = bs.trial_bs.balances
      .filter((b) => b.account_item_id !== undefined && cashIds.has(b.account_item_id))
      .reduce((s, b) => s + (b.closing_balance ?? 0), 0);
    if (!bs.up_to_date) warnings.push("freee の集計が更新中です。少し待って開き直すと最新になります。");

    // 締まった月の損益（先月から3か月さかのぼる）
    const past = [3, 2, 1].map((n) => shiftMonth(thisMonth, -n));
    const trials = await Promise.all(past.map((m) => src.trialPl(m).catch(() => null)));
    const profits: MonthProfit[] = [];
    past.forEach((month, i) => {
      const t = trials[i];
      const profit = t ? monthProfitFromTrial(t.trial_pl.balances) : null;
      if (profit !== null) profits.push({ month, profit });
    });
    if (profits.length === 0) warnings.push("締まった月の損益が読めませんでした。損益は0円として計算しています。");

    const months = Array.from({ length: HORIZON }, (_, i) => shiftMonth(thisMonth, i));

    // 公庫: まだ払っていない回だけ（今日より後の支払日）
    const loanPrincipal: Record<string, number> = {};
    const loanTotal: Record<string, number> = {};
    for (const m of months) {
      const pays = paymentsIn(m).filter((p) => p.date >= today);
      loanPrincipal[m] = pays.reduce((s, p) => s + p.principal, 0);
      loanTotal[m] = pays.reduce((s, p) => s + p.total, 0);
    }

    // 立替の返済予定（人ごとの予定を月で合計）
    const persons = await personAdvances(req);
    const repay: Record<string, number> = {};
    for (const p of persons ?? []) {
      for (const pay of p.plan) {
        const m = pay.date.slice(0, 7);
        repay[m] = (repay[m] ?? 0) + pay.amount;
      }
    }
    if (!persons) warnings.push("立替の返済予定が読めませんでした。立替の返済は0円として計算しています。");

    // 期限を過ぎた社会保険は、今月に一回で出ていくものとして入れる
    const oneOffs = overdueNotices(today).map((n) => ({
      month: thisMonth,
      label: `社会保険 ${Number(n.month.slice(5))}月分（期限切れ）`,
      amount: totalOf(n),
    }));

    const view = buildOkane({ cash, profits, months, loanPrincipal, repay, oneOffs });
    const res: OkaneResponse = { ...view, today, profits, loanTotal, repayOk: !!persons, warnings };
    return NextResponse.json(res);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "読み込みに失敗しました" }, { status: 500 });
  }
}
