"use client";

import { useState, useEffect, useCallback } from "react";
import Nav from "@/components/Nav";
import { changeRate, daysInMonth, type DateRow, type WeekdayAvg } from "@/lib/keiri/monthCompare";

// みんなで見る「今月の成績」。
// 数字を全員に開くためのページなので、細かい会計用語は使わず
// 「いくら売れて、いくら残るか」だけが分かるようにしている。

type Data = {
  month: string;
  today: string;
  settings: {
    costRate: number; fixedCost: number; laborCost: number;
    targets: Record<string, number>;
    breakdown: { label: string; amount: number }[];
  };
  days: { total: number; done: number; left: number };
  sales: {
    total: number; orderCount: number; avgPerDay: number; byDay: { day: string; sales: number; count: number; event: number }[];
    square?: number; uber?: { total: number; count: number; lastDate: string | null };
    events?: { ok: boolean; total: number; list: { date: string; label: string; amount: number }[] };
  };
  target: number;
  achieveRate: number | null;
  needPerDay: number;
  pnl: { sales: number; cogs: number; gross: number; fixed: number; labor: number; profit: number };
  loan: { total: number; principal: number; interest: number };
  split: { カフェ: { sales: number; qty: number }; 物販: { sales: number; qty: number } };
  cashLeft: number;
  forecast: { sales: number; profit: number };
  breakEven: number;
  /** 先月比。先月の売上が取れなかったときは ok=false */
  compare?:
    | { ok: false; prevMonth: string }
    | {
        ok: true;
        prevMonth: string;
        upto: number;
        cur: { total: number; store: number };
        prev: { total: number; store: number };
        prevMonthTotal: number;
        eventsOk: boolean;
        days: DateRow[];
        weekdays: { cur: WeekdayAvg[]; prev: WeekdayAvg[] };
      };
};

const fmt = (n: number) => `¥${Math.round(n).toLocaleString()}`;
const monthJST = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 7);
const WD = ["日", "月", "火", "水", "木", "金", "土"];
/** 曜日の表は月曜から */
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const md = (day: string) => `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`;
/** 先月比の表示。片方が 0 の日は比べられないので「—」。符号を付けて色だけに頼らない */
const delta = (cur: number, prev: number) => {
  const r = changeRate(cur, prev);
  if (r === null) return { t: "—", c: "flat" };
  if (r === 0) return { t: "±0%", c: "flat" };
  return r > 0 ? { t: `+${r}%`, c: "up" } : { t: `−${Math.abs(r)}%`, c: "down" };
};

export default function Seiseki() {
  const [month, setMonth] = useState(monthJST());
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState(false);
  const [form, setForm] = useState({ target: "", fixedCost: "", laborCost: "", costRate: "" });

  const load = useCallback(async (m: string) => {
    setBusy(true); setErr("");
    try {
      const res = await fetch(`/api/seiseki?month=${m}`);
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "取得に失敗");
      setD(j);
      setForm({
        target: String(j.target || ""),
        fixedCost: String(j.settings.fixedCost),
        laborCost: String(j.settings.laborCost),
        costRate: String(Math.round(j.settings.costRate * 100)),
      });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "取得に失敗");
    } finally { setBusy(false); }
  }, []);

  useEffect(() => { load(month); }, [month, load]);

  const save = async () => {
    if (!d) return;
    setBusy(true);
    try {
      const targets = { ...d.settings.targets, [month]: Number(form.target) || 0 };
      const res = await fetch("/api/seiseki", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targets,
          fixedCost: Number(form.fixedCost) || 0,
          laborCost: Number(form.laborCost) || 0,
          costRate: (Number(form.costRate) || 30) / 100,
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error || "保存に失敗");
      setEdit(false);
      await load(month);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "保存に失敗");
    } finally { setBusy(false); }
  };

  const cmp = d?.compare?.ok ? d.compare : null;
  const maxDay = d
    ? Math.max(1, ...(cmp ? cmp.days.flatMap((r) => [r.cur, r.prev]) : d.sales.byDay.map((x) => x.sales)))
    : 1;
  // 先月の何日分と比べたか。先月より今月が長い・同じなら先月まるごと
  const prevLabel = cmp
    ? cmp.upto >= daysInMonth(cmp.prevMonth)
      ? `先月（${Number(cmp.prevMonth.slice(5))}月）`
      : `先月の同じ日まで（${Number(cmp.prevMonth.slice(5))}/1〜${cmp.upto}）`
    : "";
  const hasEvents = !!cmp && (cmp.cur.total !== cmp.cur.store || cmp.prev.total !== cmp.prev.store);
  const profitPositive = (d?.pnl.profit ?? 0) >= 0;

  return (
    <main>
      <Nav />
      <h1>🏅 今月の成績</h1>
      <p className="lead">
        売上はレジ（Square）・Uber Eats・イベント出店の実績。原価と経費は決められた前提での概算です。
      </p>

      <div className="bar">
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        <button onClick={() => load(month)} disabled={busy}>{busy ? "…" : "更新"}</button>
        <button className="ghost" onClick={() => setEdit(!edit)}>
          {edit ? "閉じる" : "前提を変える"}
        </button>
      </div>

      {err && <p className="err">{err}</p>}

      {edit && d && (
        <section className="card edit">
          <label>今月の売上目標<input value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} inputMode="numeric" /></label>
          <label>運営経費（月・初期投資は含めない）<input value={form.fixedCost} onChange={(e) => setForm({ ...form, fixedCost: e.target.value })} inputMode="numeric" /></label>
          <label>人件費（月・役員報酬＋社保＋委託＋バイト）<input value={form.laborCost} onChange={(e) => setForm({ ...form, laborCost: e.target.value })} inputMode="numeric" /></label>
          <label>原材料費率（%）<input value={form.costRate} onChange={(e) => setForm({ ...form, costRate: e.target.value })} inputMode="numeric" /></label>
          <button onClick={save} disabled={busy}>保存</button>
        </section>
      )}

      {d && (
        <>
          <section className="hero">
            <div className="big">
              <div className="cap">今月の売上</div>
              <div className="num">{fmt(d.sales.total)}</div>
              <div className="sub">{d.sales.orderCount}件 ／ 1日平均 {fmt(d.sales.avgPerDay)}</div>
              {((d.sales.uber?.total ?? 0) > 0 || (d.sales.events?.total ?? 0) > 0) && (
                <div className="sub">
                  店内 {fmt(d.sales.square ?? 0)}
                  {d.sales.uber && d.sales.uber.total > 0 && (
                    <> ＋ Uber {fmt(d.sales.uber.total)}（{d.sales.uber.lastDate?.slice(5).replace("-", "/")}まで取り込み済み）</>
                  )}
                  {d.sales.events && d.sales.events.total > 0 && <> ＋ イベント {fmt(d.sales.events.total)}</>}
                </div>
              )}
              {d.sales.events && !d.sales.events.ok && (
                <div className="sub warn">イベントの売上を読み込めなかったので、入っていません</div>
              )}
              {cmp && cmp.upto > 0 && (
                <div className="vs">
                  <div>
                    <span>{prevLabel} {fmt(cmp.prev.total)}</span>
                    <b className={delta(cmp.cur.total, cmp.prev.total).c}>{delta(cmp.cur.total, cmp.prev.total).t}</b>
                  </div>
                  {hasEvents && (
                    <div>
                      <span>出店を除くと {fmt(cmp.cur.store)} ／ 先月 {fmt(cmp.prev.store)}</span>
                      <b className={delta(cmp.cur.store, cmp.prev.store).c}>{delta(cmp.cur.store, cmp.prev.store).t}</b>
                    </div>
                  )}
                </div>
              )}
              {d.compare && !d.compare.ok && <div className="sub warn">先月の売上を読み込めなかったので、先月比は出していません</div>}
            </div>
            <div className="big">
              <div className="cap">目標 {d.target ? fmt(d.target) : "未設定"}</div>
              <div className={`num ${(d.achieveRate ?? 0) >= 100 ? "good" : ""}`}>
                {d.achieveRate !== null ? `${d.achieveRate}%` : "—"}
              </div>
              {d.days.left > 0 && d.needPerDay > 0 && (
                <div className="sub">残り{d.days.left}日 ／ 1日 {fmt(d.needPerDay)} で達成</div>
              )}
            </div>
            <div className="big">
              <div className="cap">今のところの利益</div>
              <div className={`num ${profitPositive ? "good" : "bad"}`}>{fmt(d.pnl.profit)}</div>
              <div className="sub">月末見込み {fmt(d.forecast.profit)}</div>
            </div>
          </section>

          {d.target > 0 && (
            <div className="gauge">
              <div className="fill" style={{ width: `${Math.min(100, d.achieveRate ?? 0)}%` }} />
            </div>
          )}

          {d.split && d.split.物販.sales > 0 && (
            <section className="card">
              <h2>売上の内訳</h2>
              <ul className="bd">
                <li>
                  <span>☕ カフェ</span>
                  <b>{fmt(d.split.カフェ.sales)}</b>
                </li>
                <li>
                  <span>👕 物販（Tシャツ・ステッカーなど）</span>
                  <b>{fmt(d.split.物販.sales)}</b>
                </li>
              </ul>
              <p className="note">
                物販は売上の {Math.round((d.split.物販.sales / Math.max(1, d.sales.total)) * 1000) / 10}%。
                カフェとしての実力を見るときは、こちらを除いた {fmt(d.split.カフェ.sales)} で考えます。
              </p>
            </section>
          )}

          {d.sales.events && d.sales.events.list.length > 0 && (
            <section className="card">
              <h2>イベント出店</h2>
              <ul className="bd">
                {d.sales.events.list.map((e) => (
                  <li key={`${e.date}${e.label}`}>
                    <span>{e.date.slice(5).replace("-", "/")} {e.label}</span>
                    <b>{fmt(e.amount)}</b>
                  </li>
                ))}
              </ul>
              <p className="note">
                出店の売上は Square を使わないので、freee に記帳した額（現金・PayPay）を足しています。
                月末見込みは、イベントを除いたペースで出しています。
              </p>
            </section>
          )}

          <section className="card">
            <h2>お金の流れ</h2>
            <table className="pnl">
              <tbody>
                <tr><th>売上</th><td>{fmt(d.pnl.sales)}</td></tr>
                <tr><th>材料費（{Math.round(d.settings.costRate * 100)}%）</th><td className="minus">−{fmt(d.pnl.cogs)}</td></tr>
                <tr className="mid"><th>粗利</th><td>{fmt(d.pnl.gross)}</td></tr>
                <tr><th>運営経費</th><td className="minus">−{fmt(d.pnl.fixed)}</td></tr>
                <tr><th>人件費</th><td className="minus">−{fmt(d.pnl.labor)}</td></tr>
                <tr className="total"><th>残り</th><td className={profitPositive ? "good" : "bad"}>{fmt(d.pnl.profit)}</td></tr>
              </tbody>
            </table>
            {d.loan.total > 0 && (
              <p className="note loan">
                このほかに借入の返済が {fmt(d.loan.total)}（元金 {fmt(d.loan.principal)}／利息 {fmt(d.loan.interest)}）。
                元金は経費ではないので上の計算には入っていませんが、お金は出ていきます。
                手元に残るのは <b>{fmt(d.cashLeft)}</b> です。
              </p>
            )}
            <p className="note">
              赤字にならない月商は {fmt(d.breakEven)}（1日 {fmt(Math.round(d.breakEven / d.days.total))}）。
              月の途中は経費を日割りで計算しています。
            </p>
          </section>

          <section className="card">
            <h2>経費の中身（月あたり）</h2>
            <ul className="bd">
              {d.settings.breakdown.map((b) => (
                <li key={b.label}><span>{b.label}</span><b>{fmt(b.amount)}</b></li>
              ))}
              {d.settings.laborCost > 0 && (
                <li className="labor"><span>人件費</span><b>{fmt(d.settings.laborCost)}</b></li>
              )}
            </ul>
            <p className="note">
              内装工事や家具など、開店のために一度だけ使ったお金はここに入れていません。
            </p>
          </section>

          <section className="card">
            <h2>日ごとの売上</h2>
            {cmp ? (
              <>
                <p className="legend">
                  <span><i className="sw now" />今月</span>
                  <span><i className="sw was" />先月の同じ日付</span>
                  <span className="hint">曜日はずれます。曜日で比べるときは下の表を見てください</span>
                </p>
                <ul className="days cmp">
                  {cmp.days.map((r) => {
                    const wd = WD[new Date(`${r.day}T00:00:00+09:00`).getDay()];
                    const isToday = r.day === d.today;
                    const dl = delta(r.cur, r.prev);
                    return (
                      <li key={r.day} className={r.cur === 0 && !isToday ? "off" : ""}>
                        <span className="dt">{r.day.slice(5)}<i>{wd}</i></span>
                        <span className="track">
                          <i className="now" style={{ width: `${(r.cur / maxDay) * 100}%` }} />
                          <i className="was" style={{ width: `${(r.prev / maxDay) * 100}%` }} />
                        </span>
                        <span className="v">
                          {r.cur > 0 ? fmt(r.cur) : "—"}
                          <small>
                            {r.prevDay ? `${md(r.prevDay)} ${r.prev > 0 ? fmt(r.prev) : "—"}` : "先月なし"}
                          </small>
                        </span>
                        <span className={`dl ${isToday ? "flat" : dl.c}`}>{isToday ? "今日" : dl.t}</span>
                      </li>
                    );
                  })}
                </ul>
                <p className="note">
                  出店の日は出店の売上も入っています（上の「イベント出店」）。「—」は売上のない日（定休日など）。今日は営業中なので比べていません。
                </p>
              </>
            ) : (
              <ul className="days">
                {d.sales.byDay.map((x) => {
                  const wd = WD[new Date(`${x.day}T00:00:00+09:00`).getDay()];
                  return (
                    <li key={x.day}>
                      <span className="dt">{x.day.slice(5)}<i>{wd}</i></span>
                      <span className="track"><i className="now" style={{ width: `${(x.sales / maxDay) * 100}%` }} /></span>
                      <span className="v">{fmt(x.sales)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {cmp && (
            <section className="card">
              <h2>曜日ごとの1日平均（先月と比べる）</h2>
              <table className="wk">
                <thead>
                  <tr>
                    <th scope="col">曜日</th>
                    <th scope="col">今月</th>
                    <th scope="col">先月</th>
                    <th scope="col">増減</th>
                  </tr>
                </thead>
                <tbody>
                  {WEEK.map((wd) => {
                    const c = cmp.weekdays.cur[wd];
                    const p = cmp.weekdays.prev[wd];
                    const dl = delta(c.avg, p.avg);
                    return (
                      <tr key={wd} className={wd === 0 || wd === 6 ? "we" : ""}>
                        <th scope="row">{WD[wd]}</th>
                        <td>{c.days ? fmt(c.avg) : "—"}<small>{c.days}日</small></td>
                        <td>{p.days ? fmt(p.avg) : "—"}<small>{p.days}日</small></td>
                        <td className={`dl ${dl.c}`}>{dl.t}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="note">
                店の売上（レジ＋Uber Eats）だけで、店の外の出店は入れていません。店の中のイベント（ゲームナイトなど）は入っています。
                売上のあった日の数で割った平均で、営業中の今日は入れていません。
                {!cmp.eventsOk && " 出店の売上を読み込めなかったので、出店のあった日は店の売上と区別できていません。"}
              </p>
            </section>
          )}
        </>
      )}

      <style jsx>{`
        main { max-width: 860px; margin: 0 auto; padding: 16px 14px 60px; }
        h1 { font-size: 20px; margin: 12px 0 4px; }
        .lead { color: #666; font-size: 13px; margin: 0 0 14px; }
        .bar { display: flex; gap: 8px; align-items: center; margin-bottom: 14px; flex-wrap: wrap; }
        input { padding: 8px 10px; border: 1px solid #ddd; border-radius: 8px; font-size: 14px; }
        button { padding: 8px 14px; border: 0; border-radius: 8px; background: #2b6cb0; color: #fff; font-size: 14px; }
        button.ghost { background: #eee; color: #333; }
        .err { color: #c53030; font-size: 13px; }
        .hero { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; }
        .big { background: #fff; border: 1px solid #eee; border-radius: 12px; padding: 14px; }
        .cap { font-size: 12px; color: #777; }
        .num { font-size: 26px; font-weight: 700; margin: 4px 0; letter-spacing: -0.5px; }
        .num.good { color: #1a7f37; }
        .num.bad { color: #c53030; }
        .sub { font-size: 12px; color: #777; }
        .sub.warn { color: #a05252; margin-top: 2px; }
        .gauge { height: 10px; background: #eee; border-radius: 99px; margin: 12px 0 0; overflow: hidden; }
        .gauge .fill { height: 100%; background: linear-gradient(90deg, #4299e1, #1a7f37); }
        .card { background: #fff; border: 1px solid #eee; border-radius: 12px; padding: 14px; margin-top: 14px; }
        .card h2 { font-size: 15px; margin: 0 0 10px; }
        .edit { display: grid; gap: 10px; }
        .edit label { display: grid; gap: 4px; font-size: 13px; color: #555; }
        table.pnl { width: 100%; border-collapse: collapse; font-size: 14px; }
        table.pnl th { text-align: left; font-weight: 400; color: #555; padding: 6px 0; }
        table.pnl td { text-align: right; padding: 6px 0; font-variant-numeric: tabular-nums; }
        table.pnl .minus { color: #a05252; }
        table.pnl tr.mid th, table.pnl tr.mid td { border-top: 1px solid #eee; font-weight: 600; }
        table.pnl tr.total th, table.pnl tr.total td { border-top: 2px solid #333; font-weight: 700; font-size: 16px; padding-top: 8px; }
        table.pnl .good { color: #1a7f37; }
        table.pnl .bad { color: #c53030; }
        .note { font-size: 12px; color: #777; margin: 10px 0 0; line-height: 1.7; }
        .note.loan { background: #f6f2ea; border-radius: 8px; padding: 9px 11px; color: #6b5b43; }
        .note.loan b { color: #3a2f1f; }
        ul { list-style: none; margin: 0; padding: 0; }
        .bd li { display: flex; justify-content: space-between; font-size: 13px; padding: 5px 0; border-bottom: 1px dashed #eee; }
        .bd li.labor { color: #2b6cb0; }
        .days li { display: grid; grid-template-columns: 62px 1fr 84px; align-items: center; gap: 8px; padding: 3px 0; font-size: 12px; }
        .days .dt { color: #666; }
        .days .dt i { font-style: normal; margin-left: 3px; color: #aaa; }
        .days .track { background: #f2f2f2; border-radius: 4px; height: 12px; overflow: hidden; }
        .days .track i { display: block; height: 100%; background: #63b3ed; }
        .days .v { text-align: right; font-variant-numeric: tabular-nums; }
        /* 先月比つき。今月の棒の下に先月の細い棒、右に増減 */
        .days.cmp li { grid-template-columns: 62px 1fr 84px 46px; padding: 4px 0; border-bottom: 1px dashed #f0f0f0; }
        .days.cmp li.off .dt, .days.cmp li.off .v { color: #b5b5b5; }
        .days.cmp .track { background: none; height: auto; display: grid; gap: 2px; border-radius: 0; }
        .days.cmp .track i { height: 8px; min-width: 0; border-radius: 0 3px 3px 0; }
        .days.cmp .track i.was { height: 4px; background: #d69e2e; }
        .days .v small { display: block; font-size: 10.5px; color: #8a8a8a; line-height: 1.3; }
        .dl { text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; font-size: 12px; }
        .dl.up, .vs b.up { color: #1a7f37; }
        .dl.down, .vs b.down { color: #c53030; }
        .dl.flat, .vs b.flat { color: #999; font-weight: 400; }
        .legend { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; font-size: 12px; color: #555; margin: -4px 0 8px; }
        .legend .sw { display: inline-block; width: 14px; height: 8px; border-radius: 0 3px 3px 0; margin-right: 5px; vertical-align: 0; background: #63b3ed; }
        .legend .sw.was { height: 4px; background: #d69e2e; vertical-align: 2px; }
        .legend .hint { flex-basis: 100%; font-size: 11px; color: #8a8a8a; }
        .vs { margin-top: 8px; padding-top: 8px; border-top: 1px solid #f0f0f0; font-size: 12px; color: #666; display: grid; gap: 3px; }
        .vs div { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
        .vs span { font-variant-numeric: tabular-nums; }
        .vs b { font-size: 14px; font-variant-numeric: tabular-nums; white-space: nowrap; }
        table.wk { width: 100%; border-collapse: collapse; font-size: 13px; }
        table.wk th, table.wk td { padding: 7px 6px; border-bottom: 1px solid #f0f0f0; text-align: right; font-variant-numeric: tabular-nums; }
        table.wk thead th { font-size: 11.5px; font-weight: 400; color: #777; border-bottom: 1px solid #e5e5e5; }
        table.wk th:first-child { text-align: left; width: 3em; }
        table.wk tbody th { font-weight: 600; color: #444; }
        table.wk tr.we th { color: #2b6cb0; }
        table.wk td small { display: block; font-size: 10.5px; color: #999; }
      `}</style>
    </main>
  );
}
