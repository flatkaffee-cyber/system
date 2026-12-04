"use client";

import { useEffect, useState } from "react";
import type { PayablesResult } from "@/lib/payables";

export default function Payables() {
  const [data, setData] = useState<PayablesResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paid, setPaid] = useState<Record<string, boolean>>({});
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  async function syncSheet() {
    setSyncing(true);
    setSyncMsg(null);
    try {
      const res = await fetch("/api/sync-sheet", { method: "POST" });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "同期に失敗");
      setSyncMsg(`✓ 売上計画シートに実績 ${j.count} 件を反映しました`);
    } catch (e) {
      setSyncMsg(e instanceof Error ? e.message : "同期に失敗しました");
    } finally {
      setSyncing(false);
    }
  }

  useEffect(() => {
    fetch("/api/payables")
      .then((r) => r.json())
      .then(setData)
      .catch(() => setError("読み込みに失敗しました。"));
  }, []);

  const remaining = data
    ? data.payables
        .filter((p) => !paid[p.id])
        .reduce((s, p) => s + p.amount, 0)
    : 0;

  return (
    <div className="wrap">
      <header>
        <h1>💰 払うものリスト</h1>
        <p>freeeに登録済みで、まだ支払っていない立替・未払いの一覧</p>
      </header>

      {error && <p className="err">{error}</p>}
      {!data && !error && (
        <div className="card" style={{ textAlign: "center", color: "var(--muted)" }}>
          <span className="spinner" style={{ borderColor: "#e4e1da", borderTopColor: "var(--accent)" }} />
          読み込み中…
        </div>
      )}

      {data && (
        <>
          {data.source === "snapshot" ? (
            <div className="card connect-card">
              <div>
                <strong>freee未接続</strong>
                <p className="hint" style={{ margin: "4px 0 10px" }}>
                  接続すると、このリストがfreeeの役員借入金から自動更新されます。
                </p>
              </div>
              <a className="connect-btn" href="/api/freee/authorize">
                freeeと接続する
              </a>
            </div>
          ) : (
            <div className="connected-note">✓ freee連携中（リアルタイム）</div>
          )}

          <div className="card total-card">
            <div>
              {/* freee未接続のときは古い写しの数字。下の注記だけだと今の金額に見えた（2026-12-04） */}
              {data.source === "snapshot" && (
                <div style={{ display: "inline-block", fontSize: 13, fontWeight: 700, color: "#7a2e00", background: "#fff3c4", borderRadius: 6, padding: "2px 8px", marginBottom: 6 }}>
                  ⚠️ {data.updatedAt}時点の古い数字です
                </div>
              )}
              <div className="total-label">未払い合計（残り）</div>
              <div className="total-amount" style={data.source === "snapshot" ? { opacity: 0.65 } : undefined}>
                ¥{remaining.toLocaleString()}
              </div>
            </div>
          </div>
          <p className="hint" style={{ margin: "0 0 10px" }}>
            ここに出るのは立替（役員借入金）と未払金だけです。社会保険・定期請求・借入の返済は、それぞれのページで確認してください。
            「支払い済みにする」は画面の上だけの確認用で、保存はされません（読み直すと元に戻ります）。
          </p>

          <div className="card">
            <strong>📊 売上計画シートに実績を反映</strong>
            <p className="hint" style={{ margin: "4px 0 8px" }}>
              freeeの仕訳を会計マスターの「freee実績」タブに書き込み → 予実・月次・売上計画が自動更新されます。
            </p>
            <button className="primary" onClick={syncSheet} disabled={syncing}>
              {syncing ? <span className="spinner" /> : "実績を反映する"}
            </button>
            {syncMsg && <p className="hint" style={{ marginTop: 8 }}>{syncMsg}</p>}
          </div>

          {data.payables.map((p) => {
            const done = !!paid[p.id];
            return (
              <div key={p.id} className={`card pay-row ${done ? "done" : ""}`}>
                <div className="pay-main">
                  <div className="pay-payee">
                    {p.payee}
                    {!p.hasPartner && <span className="warn-chip">取引先未設定</span>}
                  </div>
                  <div className="pay-desc">{p.description}</div>
                  <div className="pay-acct">{p.account}</div>
                </div>
                <div className="pay-right">
                  <div className="pay-amount">¥{p.amount.toLocaleString()}</div>
                  <button
                    className={done ? "ghost" : "pay-btn"}
                    onClick={() => setPaid((s) => ({ ...s, [p.id]: !done }))}
                  >
                    {done ? "戻す" : "支払い済みにする"}
                  </button>
                </div>
              </div>
            );
          })}

          <p className="hint" style={{ textAlign: "center", marginTop: 14 }}>
            {data.source === "snapshot"
              ? `※ ${data.updatedAt}時点の freee データ。リアルタイム連携＆「支払い済み」のfreee自動消し込みは準備中（freeeアプリ登録後に有効化）。今の「支払い済み」ボタンは表示上の確認用です。`
              : "freeeとリアルタイム連携中。"}
          </p>
        </>
      )}
    </div>
  );
}
