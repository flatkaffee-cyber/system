// 「今月の成績」の先月比。日付ごと・曜日ごとに、今月と先月の売上を並べる。
// 売上は Square＋Uber＋店の外の出店（freee に手で記帳した分）。曜日の比べ方だけは出店を除いて店の力で見る。
// node --test でそのまま動かすため、実行時に他のファイルを import しない。

export type DaySales = {
  /** YYYY-MM-DD */
  day: string;
  /** その日の売上の合計（出店を含む） */
  sales: number;
  /** 注文の数（出店は数えない） */
  count: number;
  /** うち店の外の出店の売上 */
  event: number;
};

/** "2026-12" → "2026-11"、"2027-01" → "2026-12" */
export function prevMonthOf(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Square の日別・Uber の注文・出店を、日ごとの売上にまとめる（日付順） */
export function mergeDays(
  square: { day: string; sales: number; count: number }[],
  uber: { date: string; subtotal: number }[],
  events: { date: string; amount: number }[],
): DaySales[] {
  const m = new Map<string, DaySales>();
  const at = (day: string) => {
    const d = m.get(day) ?? { day, sales: 0, count: 0, event: 0 };
    m.set(day, d);
    return d;
  };
  for (const s of square) {
    const d = at(s.day);
    d.sales += s.sales;
    d.count += s.count;
  }
  for (const o of uber) {
    const d = at(o.date);
    d.sales += o.subtotal;
    d.count += 1;
  }
  for (const e of events) {
    const d = at(e.date);
    d.sales += e.amount;
    d.event += e.amount;
  }
  return [...m.values()].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}

/** 増減の割合（%）。どちらかが 0 のときは比べられないので null */
export function changeRate(cur: number, prev: number): number | null {
  if (cur <= 0 || prev <= 0) return null;
  return Math.round(((cur - prev) / prev) * 100);
}

export type DateRow = {
  /** 今月の日付 */
  day: string;
  cur: number;
  curEvent: number;
  /** 先月の同じ日付。先月にその日が無い（31日など）ときは null */
  prevDay: string | null;
  prev: number;
  prevEvent: number;
};

/** 1日〜upto日を、先月の同じ日付と並べる */
export function compareByDate(month: string, cur: DaySales[], prev: DaySales[], upto: number): DateRow[] {
  const pm = prevMonthOf(month);
  const pLast = daysInMonth(pm);
  const cm = new Map(cur.map((d) => [d.day, d]));
  const pmap = new Map(prev.map((d) => [d.day, d]));
  const rows: DateRow[] = [];
  for (let i = 1; i <= upto; i++) {
    const dd = String(i).padStart(2, "0");
    const c = cm.get(`${month}-${dd}`);
    const prevDay = i <= pLast ? `${pm}-${dd}` : null;
    const p = prevDay ? pmap.get(prevDay) : undefined;
    rows.push({
      day: `${month}-${dd}`,
      cur: c?.sales ?? 0,
      curEvent: c?.event ?? 0,
      prevDay,
      prev: p?.sales ?? 0,
      prevEvent: p?.event ?? 0,
    });
  }
  return rows;
}

/** その月の1日〜upto日の合計。store は出店を除いた店の分 */
export function sumUpTo(days: DaySales[], upto: number): { total: number; store: number } {
  let total = 0;
  let event = 0;
  for (const d of days) {
    if (Number(d.day.slice(8, 10)) > upto) continue;
    total += d.sales;
    event += d.event;
  }
  return { total, store: total - event };
}

export type WeekdayAvg = { days: number; total: number; avg: number };

/**
 * 曜日ごとの1日平均（0=日〜6=土）。出店を除いた店の売上で、売上のあった日だけで割る（定休日を数えない）。
 * exclude の日（営業中の今日）は途中なので入れない
 */
export function weekdayAverages(days: DaySales[], exclude?: string): WeekdayAvg[] {
  const out: WeekdayAvg[] = Array.from({ length: 7 }, () => ({ days: 0, total: 0, avg: 0 }));
  for (const d of days) {
    if (d.day === exclude) continue;
    const store = d.sales - d.event;
    if (store <= 0) continue;
    const wd = new Date(`${d.day}T00:00:00Z`).getUTCDay();
    out[wd].days += 1;
    out[wd].total += store;
  }
  for (const w of out) w.avg = w.days ? Math.round(w.total / w.days) : 0;
  return out;
}
