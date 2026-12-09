"use client";

import { useEffect, useState } from "react";

// 出店準備の「売るものと目標」。品目・値段・日ごとの目標数を入れると、
// 売上計画と買い出しリスト（原価表のレシピから出した必要な総量）が出る。
// 計算はサーバー（lib/eventPlan.ts）で行い、保存したら読み直して表示する。

type Line = { id: string; name: string; menuId?: string; price: number; unitCost?: number; qty: Record<string, number> };
export type Plan = { eventId: string; days: string[]; lines: Line[]; consumables: number; fees: number; updatedAt: string };
export type Summary = {
  revenue: number; material: number; consumables: number; fees: number; profit: number;
  perDay: Record<string, number>;
  rows: { id: string; name: string; price: number; unitCost: number; qty: number; revenue: number; material: number }[];
};
export type ShoppingRow = { name: string; unit: string; total: number; capacity: number; packs: number; label: string; usedBy: string[] };
export type MenuOpt = { id: string; name: string; category: string; price: number | null; cost: number };

const WEEK = ["日", "月", "火", "水", "木", "金", "土"];
const dayLabel = (d: string) => {
  const [y, m, day] = d.split("-").map(Number);
  return y ? `${m}/${day}（${WEEK[new Date(y, m - 1, day).getDay()]}）` : d;
};
const yen = (n: number) => `${Math.round(n).toLocaleString()}円`;
const nextDay = (d: string) => {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + 1);
  return t.toISOString().slice(0, 10);
};

export default function PlanSection({
  plan, summary, shopping, menu, onSave,
}: {
  plan: Plan;
  summary: Summary | null;
  shopping: ShoppingRow[];
  menu: MenuOpt[];
  onSave: (p: Plan) => Promise<void>;
}) {
  const [draft, setDraft] = useState<Plan>(plan);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pick, setPick] = useState("");

  useEffect(() => { setDraft(plan); setDirty(false); }, [plan]);

  const edit = (f: (p: Plan) => Plan) => { setDraft((p) => f(p)); setDirty(true); };
  const setLine = (id: string, patch: Partial<Line>) =>
    edit((p) => ({ ...p, lines: p.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) }));

  const addLine = () => {
    if (!pick) return;
    const m = menu.find((x) => x.id === pick);
    const line: Line = m
      ? { id: `n_${Date.now().toString(36)}`, name: m.name, menuId: m.id, price: m.price ?? 0, qty: {} }
      : { id: `n_${Date.now().toString(36)}`, name: "新しい品目", price: 500, unitCost: 0, qty: {} };
    edit((p) => ({ ...p, lines: [...p.lines, line] }));
    setPick("");
  };

  const save = async () => {
    setSaving(true);
    try { await onSave(draft); setDirty(false); } finally { setSaving(false); }
  };

  const groups = [...new Set(menu.map((m) => m.category))];

  return (
    <div className="pl-wrap">
      <div className="pl-card">
        <div className="pl-head">
          <h2>売るものと目標</h2>
          {dirty && <span className="pl-dirty">未保存</span>}
        </div>
        <p className="pl-hint">
          品目・売値・日ごとの目標数を入れて保存すると、下に売上計画と買い出しリストが出ます。
          原価表のメニューを選ぶと原価とレシピはそこから取ります。缶ドリンクなどは「自由入力」で原価を手で入れます。
        </p>

        <div className="pl-days">
          {draft.days.map((d) => (
            <span key={d} className="pl-day">
              {dayLabel(d)}
              {draft.days.length > 1 && (
                <button aria-label="この日を外す" onClick={() => edit((p) => ({ ...p, days: p.days.filter((x) => x !== d) }))}>×</button>
              )}
            </span>
          ))}
          <button className="pl-small" onClick={() => edit((p) => ({ ...p, days: [...p.days, nextDay(p.days[p.days.length - 1])] }))}>
            ＋1日足す
          </button>
        </div>

        <div className="pl-scroll">
          <table className="pl-table">
            <thead>
              <tr>
                <th>品目</th><th>売値</th><th>原価</th>
                {draft.days.map((d) => <th key={d}>{dayLabel(d)}</th>)}
                <th></th>
              </tr>
            </thead>
            <tbody>
              {draft.lines.map((l) => (
                <tr key={l.id}>
                  <td>
                    <input className="pl-name" value={l.name} onChange={(e) => setLine(l.id, { name: e.target.value })} />
                    <small>{l.menuId ? `原価表：${menu.find((m) => m.id === l.menuId)?.name ?? "（見つかりません）"}` : "自由入力"}</small>
                  </td>
                  <td><input className="pl-num" type="number" inputMode="numeric" value={l.price} onChange={(e) => setLine(l.id, { price: Number(e.target.value) })} /></td>
                  <td>
                    {l.menuId
                      ? <span className="pl-cost">{yen(menu.find((m) => m.id === l.menuId)?.cost ?? 0)}</span>
                      : <input className="pl-num" type="number" inputMode="numeric" value={l.unitCost ?? 0} onChange={(e) => setLine(l.id, { unitCost: Number(e.target.value) })} />}
                  </td>
                  {draft.days.map((d) => (
                    <td key={d}>
                      <input className="pl-num" type="number" inputMode="numeric" value={l.qty[d] ?? 0}
                        onChange={(e) => setLine(l.id, { qty: { ...l.qty, [d]: Number(e.target.value) } })} />
                    </td>
                  ))}
                  <td>
                    <button className="pl-del" aria-label="この品目を消す" onClick={() => edit((p) => ({ ...p, lines: p.lines.filter((x) => x.id !== l.id) }))}>×</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="pl-add">
          <select value={pick} onChange={(e) => setPick(e.target.value)}>
            <option value="">品目を足す…</option>
            <option value="__free">自由入力（缶ドリンクなど）</option>
            {groups.map((g) => (
              <optgroup key={g} label={g}>
                {menu.filter((m) => m.category === g).map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
          <button className="pl-small" disabled={!pick} onClick={addLine}>足す</button>
        </div>

        <div className="pl-costs">
          <span>消耗品の見込み <input className="pl-num" type="number" inputMode="numeric" value={draft.consumables} onChange={(e) => edit((p) => ({ ...p, consumables: Number(e.target.value) }))} />円</span>
          <span>出店料・電気など <input className="pl-num" type="number" inputMode="numeric" value={draft.fees} onChange={(e) => edit((p) => ({ ...p, fees: Number(e.target.value) }))} />円</span>
        </div>
        <p className="pl-hint">ガスコンロ・耐熱石膏ボードなど繰り返し使う備品は、イベント全体の備品なので入れない。</p>

        <button className="pl-save" disabled={!dirty || saving} onClick={save}>{saving ? "保存中…" : "保存して計算する"}</button>
      </div>

      {summary && (
        <div className="pl-card">
          <h2>売上計画（全部売れた場合）</h2>
          <div className="pl-tiles">
            <div><span>売上</span><b>{yen(summary.revenue)}</b></div>
            <div><span>材料費</span><b>{yen(summary.material)}</b></div>
            <div><span>消耗品</span><b>{yen(summary.consumables)}</b></div>
            <div><span>出店料など</span><b>{yen(summary.fees)}</b></div>
            <div className="pl-profit"><span>利益</span><b>{yen(summary.profit)}</b></div>
          </div>
          <p className="pl-hint">
            日ごと：{Object.entries(summary.perDay).map(([d, v]) => `${dayLabel(d)} ${yen(v)}`).join("／")}
          </p>
        </div>
      )}

      {shopping.length > 0 && (
        <div className="pl-card">
          <h2>買い出しリスト（必要な総量）</h2>
          <p className="pl-hint">原価表のレシピから計算。店の在庫は引いていないので、在庫を見て足りない分を買う。</p>
          <div className="pl-scroll">
            <table className="pl-table pl-shop">
              <thead><tr><th>材料</th><th>必要量</th><th>買う単位で</th><th>使う品目</th></tr></thead>
              <tbody>
                {shopping.map((r) => (
                  <tr key={r.name}>
                    <td>{r.name}</td>
                    <td className="pl-r">{r.total.toLocaleString()}{r.unit}</td>
                    <td className="pl-r"><b>{r.label}</b></td>
                    <td className="pl-used">{r.usedBy.join("・")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <style jsx>{`
        .pl-card { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px; margin-bottom: 14px; }
        .pl-card h2 { font-size: 16px; margin: 0 0 6px; }
        .pl-head { display: flex; align-items: center; gap: 8px; }
        .pl-dirty { font-size: 12px; color: #b5651d; background: #f3e6d8; border-radius: 10px; padding: 1px 8px; }
        .pl-hint { font-size: 12px; color: var(--muted); margin: 4px 0 10px; line-height: 1.5; }
        .pl-days { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-bottom: 8px; }
        .pl-day { display: inline-flex; align-items: center; gap: 4px; background: #c7bffc; color: #1f1a4d; border-radius: 14px; padding: 3px 10px; font-size: 13px; font-weight: 700; }
        .pl-day button { border: 0; background: none; padding: 0 2px; cursor: pointer; color: #1f1a4d; font-size: 13px; }
        .pl-scroll { overflow-x: auto; }
        .pl-table { border-collapse: collapse; width: 100%; min-width: 520px; font-size: 13px; }
        .pl-table th { background: #255240; color: #fef0e2; font-size: 12px; padding: 6px; text-align: left; white-space: nowrap; }
        .pl-table td { border-bottom: 1px solid var(--line); padding: 5px 6px; vertical-align: top; color: #2d2d2d; }
        .pl-table td small { display: block; font-size: 11px; color: var(--muted); }
        .pl-name { width: 100%; min-width: 150px; padding: 5px 6px; font-size: 13px; }
        .pl-num { width: 72px; padding: 5px 6px; font-size: 13px; text-align: right; }
        .pl-cost { display: inline-block; padding-top: 6px; }
        .pl-del { border: 0; background: none; color: #c62828; cursor: pointer; padding: 6px; font-size: 14px; }
        .pl-add { display: flex; gap: 6px; margin: 10px 0; }
        .pl-add select { flex: 1; }
        .pl-costs { display: flex; flex-wrap: wrap; gap: 14px; font-size: 13px; align-items: center; }
        .pl-small { padding: 6px 12px; font-size: 13px; }
        .pl-save { margin-top: 4px; padding: 10px 16px; background: #255240; color: #fef0e2; border: 0; border-radius: 8px; font-size: 14px; cursor: pointer; }
        .pl-save:disabled { opacity: 0.4; cursor: default; }
        .pl-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 8px; }
        .pl-tiles div { background: var(--bg); border-radius: 8px; padding: 8px 10px; display: flex; flex-direction: column; }
        .pl-tiles span { font-size: 12px; color: var(--muted); }
        .pl-tiles b { font-size: 17px; }
        .pl-profit { background: #d6ecdf !important; }
        .pl-r { text-align: right; white-space: nowrap; }
        .pl-used { font-size: 12px; color: var(--muted); }
        .pl-shop { min-width: 480px; }
      `}</style>
    </div>
  );
}
