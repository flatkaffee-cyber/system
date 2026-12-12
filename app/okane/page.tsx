"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Nav from "@/components/Nav";
import { yen } from "@/components/keiri/format";
import type { OkaneResponse } from "@/app/api/okane/route";

// お金の見通し。手元の現預金が、このままだと何か月もつか。
// 2026-12-04「破綻では？」の話から。損益（P/L）だけでは、借入の元金や立替の返済で出ていくお金が見えないため。

const ym = (m: string) => `${m.slice(0, 4)}年${Number(m.slice(5))}月`;
const mShort = (m: string) => `${Number(m.slice(5))}月`;

export default function Okane() {
  const [d, setD] = useState<OkaneResponse | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    fetch("/api/okane", { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "読み込みに失敗しました");
        setD(j);
      })
      .catch((e) => setErr(e instanceof Error ? e.message : "読み込みに失敗しました"));
  }, []);

  return (
    <div className="wrap">
      <header>
        <h1>💴 お金の見通し</h1>
        <p>手元のお金が、このままだと何か月もつか</p>
      </header>
      <Nav />

      {err && (
        <div className="card">
          <p className="err" style={{ margin: 0 }}>読み込めませんでした（{err}）</p>
          <p className="hint" style={{ margin: "8px 0 0" }}>freee とつながっていないと出せません。経理の月次のページから接続してください。</p>
        </div>
      )}
      {!d && !err && (
        <div className="card" style={{ textAlign: "center", color: "var(--muted)" }}>
          <span className="spinner" style={{ borderColor: "#e4e1da", borderTopColor: "var(--accent)" }} />
          読み込み中…
        </div>
      )}

      {d && (
        <>
          {d.warnings.map((w) => (
            <p key={w} className="err">{w}</p>
          ))}

          <div className="card ok-cash">
            <div className="ok-label">今の現預金（現金＋預金）</div>
            <div className="ok-big">{yen(d.cash)}</div>
            <div className="ok-sub">{d.today.replace(/-/g, "/")} 時点の freee の帳簿</div>
          </div>

          {d.scenarios.map((sc) => {
            const first = d.rows[0];
            const out = first ? first.loan + first.repay + first.oneOff : 0;
            return (
              <div key={sc.key} className={`card ok-sc ${sc.shortMonth ? "bad" : "good"}`}>
                <div className="ok-sc-head">{sc.label}</div>
                <div className="ok-verdict">
                  {sc.shortMonth
                    ? sc.monthsLeft === 1
                      ? `今月（${ym(sc.shortMonth)}）中に足りなくなる見込み`
                      : `${ym(sc.shortMonth)}に足りなくなる見込み（あと約${(sc.monthsLeft ?? 1) - 1}か月）`
                    : `${d.rows.length}か月先まで足りる見込み`}
                </div>
                <div className="ok-line">
                  <span>毎月の損益</span>
                  <span className={sc.monthlyProfit < 0 ? "neg" : ""}>{yen(sc.monthlyProfit)}</span>
                </div>
                <div className="ok-line">
                  <span>今月の返済・支払い</span>
                  <span>{yen(-out)}</span>
                </div>
              </div>
            );
          })}

          <div className="card">
            <div className="cat-title">月ごとの見込み</div>
            <p className="hint" style={{ margin: "0 0 8px" }}>
              月末の残り ＝ 前の月末の残り ＋ 損益 − 公庫の元金 − 立替の返済 − その他。マイナスの月が、お金が足りなくなる月です。
            </p>
            <div className="ok-tbl-wrap">
              <table className="ok-tbl">
                <thead>
                  <tr>
                    <th>月</th>
                    {/* スマホでは横にはみ出すので、大事な「月末の残り」を左に置く */}
                    {d.scenarios.map((sc) => (
                      <th key={sc.key}>月末の残り<br /><small>{sc.label}</small></th>
                    ))}
                    <th>公庫（元金）</th>
                    <th>立替の返済</th>
                    <th>その他</th>
                  </tr>
                </thead>
                <tbody>
                  {d.rows.map((r) => (
                    <tr key={r.month}>
                      <td>{mShort(r.month)}{r.month.endsWith("-01") ? <small> {r.month.slice(0, 4)}</small> : null}</td>
                      {d.scenarios.map((sc) => (
                        <td key={sc.key} className={r.end[sc.key] < 0 ? "neg strong" : "strong"}>{yen(r.end[sc.key])}</td>
                      ))}
                      <td>{r.loan ? yen(-r.loan) : "—"}</td>
                      <td>{r.repay ? yen(-r.repay) : "—"}</td>
                      <td title={r.oneOffLabels.join("・")}>{r.oneOff ? yen(-r.oneOff) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <div className="cat-title">この見込みの前提</div>
            <div className="ok-line head"><span>見込みに使った損益（freee・税引前）</span><span /></div>
            {d.profits.map((p) => (
              <div key={p.month} className="ok-line">
                <span>{ym(p.month)}</span>
                <span className={p.profit < 0 ? "neg" : ""}>{yen(p.profit)}</span>
              </div>
            ))}
            <ul className="ok-notes">
              <li>現預金は freee の帳簿の残高です。Square からの入金待ちは入れていません。</li>
              <li>公庫は返済表どおり（利息は損益に入っているので、ここでは元金だけ引きます）。元金の返済は2027年1月から始まります。</li>
              <li>立替（役員借入金）は、立替のページの返済予定どおりに返す前提です{d.repayOk ? "" : "（今回は読めなかったので0円）"}。返済を待ってもらえば、その分お金はもちます。</li>
              <li>期限を過ぎた社会保険は、今月に払うものとして入れています。</li>
              <li>クラウドファンディングの前受金は売上ではなく、リターンを届ける費用がこれからかかります。この見込みには入っていません。</li>
              <li>今月も、まるひと月分の損益があるものとして計算しています。</li>
            </ul>
            <div className="ok-links">
              <Link href="/keiri?view=pl">損益（P/L）</Link>
              <Link href="/kariire">立替の返済予定</Link>
              <Link href="/loans">借入の返済表</Link>
            </div>
          </div>
        </>
      )}

      <style jsx>{`
        .ok-cash { text-align: center; }
        .ok-label { font-size: 13px; color: var(--muted); }
        .ok-big { font-size: 34px; font-weight: 800; margin: 4px 0; }
        .ok-sub { font-size: 12px; color: var(--muted); }
        .ok-sc { border-left: 6px solid var(--line); }
        .ok-sc.bad { border-left-color: #c0392b; }
        .ok-sc.good { border-left-color: #2e7d32; }
        .ok-sc-head { font-size: 13px; color: var(--muted); font-weight: 700; }
        .ok-verdict { font-size: 18px; font-weight: 800; margin: 4px 0 10px; line-height: 1.5; }
        .ok-sc.bad .ok-verdict { color: #a12622; }
        .ok-sc.good .ok-verdict { color: #1f6b25; }
        .ok-line { display: flex; justify-content: space-between; gap: 8px; font-size: 14px; padding: 4px 0; border-top: 1px solid var(--line); }
        .ok-line.head { font-weight: 700; border-top: none; }
        .neg { color: #c0392b; }
        .ok-tbl-wrap { overflow-x: auto; margin: 0 -4px; }
        .ok-tbl { border-collapse: collapse; width: 100%; min-width: 520px; font-size: 13px; }
        .ok-tbl th, .ok-tbl td { padding: 7px 6px; text-align: right; border-bottom: 1px solid var(--line); white-space: nowrap; }
        .ok-tbl th { font-size: 12px; color: var(--muted); font-weight: 600; vertical-align: bottom; }
        .ok-tbl th:first-child, .ok-tbl td:first-child { text-align: left; }
        .ok-tbl small { font-weight: 400; color: var(--muted); }
        .strong { font-weight: 700; }
        .ok-notes { font-size: 12.5px; color: var(--muted); line-height: 1.7; padding-left: 18px; margin: 10px 0; }
        .ok-links { display: flex; flex-wrap: wrap; gap: 8px; }
        .ok-links :global(a) { font-size: 13px; padding: 6px 12px; border: 1px solid var(--line); border-radius: 999px; text-decoration: none; color: var(--ink); background: var(--card); }
      `}</style>
    </div>
  );
}
