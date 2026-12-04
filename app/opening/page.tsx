"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import Nav from "@/components/Nav";
import NippoCard from "@/components/NippoCard";
import PrepGuide from "@/components/PrepGuide";

// 出勤したらやることのチェックリスト。日付が変わればまっさらに戻る。
// 「今日ここまで終わった」が一目で分かることが目的なので、順番どおりに縦に並べる。

type Task = {
  id: string;
  phase: "朝" | "営業中" | "夜前" | "締め" | "週次";
  name: string;
  detail?: string;
  everyDays?: number;
  weekday?: number | number[];
  biweekly?: boolean;
  monthDays?: number[];
  weekA?: boolean;
  waffleCount?: boolean;
  hotsandCount?: boolean;
  waffleMorning?: boolean;
  orderList?: boolean;
  link?: { href: string; label: string };
  pendingOrder?: boolean;
  choices?: [string, string];
  answer?: string | null;
  /** 買ったときに消費期限を入れる作業（生ハムなど） */
  expiry?: { label: string; on: string };
  expiryDate?: { date: string; setOn: string } | null;
  hotsand?: "fridge";
  daily?: "morning" | "afternoon" | "evening";
  dailyAction?: "buy" | "prep" | "refill";
  wafflePrep?: boolean;
  kintai?: boolean;
  shikomiList?: boolean;
  shikomiOut?: boolean;
  shikomiFor?: string[];
  done: boolean;
  lastDate?: string | null;
  daysSince?: number | null;
  due?: boolean;
};

type Slot = "morning" | "afternoon" | "evening";

type WeekItem = { name: string; phase: string; kind: "fixed" | "interval" | "done"; note?: string };
type ShikomiToday = {
  id: string; name: string; batch: string; reasons: { reason: string; text: string }[];
  batchNum: number | null; unit: string; qty: number | null;
  steps?: string[]; stepsDraft?: boolean;
  doneToday: boolean; materials?: string; note?: string;
  photo?: { src: string; caption?: string };
  scale?: { name: string; amount: number | null; unit: string }[];
};
type ShikomiItem = { id: string; name: string; lastDate: string | null; expiresOn: string | null; outToday: boolean };
type Week = { monday: string; weekA: boolean; days: { date: string; weekday: number; items: WeekItem[] }[] };
const WD_JA = ["日", "月", "火", "水", "木", "金", "土"];
/** 週間スケジュールに出す作業。毎週の掃除などは数が多いので、仕入れ・仕込みを先に並べる */
const isPrep = (name: string) => /仕込|仕入|手配|発注|在庫|ストック/.test(name);

type DailyItem = {
  id: string; name: string; kind: "count" | "full";
  unit?: string; par?: number; lowAt?: number;
  action: "buy" | "prep" | "refill"; actionText: string;
};
type DailyNeed = { id: string; name: string; action: string; text: string };
type DailySlot = { counted: boolean; values: Record<string, number | boolean> | null; needs: DailyNeed[]; items?: DailyItem[] };
type Daily = { items: DailyItem[]; morning: DailySlot; afternoon: DailySlot; evening: DailySlot; carried?: DailyNeed[] };

type PendingOrder = {
  id: string;
  orderedAt: string;
  lines: { itemId: string; name: string; unit: string; qty: number }[];
  note?: string;
};

export default function OpeningPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [date, setDate] = useState("");
  const [total, setTotal] = useState(0);
  const [doneCount, setDoneCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [recon, setRecon] = useState("");
  // ワッフルの残数。夜に入れて、翌朝の判断に使う
  const [waffle, setWaffle] = useState<{
    flavors: string[];
    morning: { text: string; bake: string[]; mustBake?: boolean };
    night: { text: string; prep: boolean };
    today: Record<string, number> | null;
    bakedToday?: boolean;
    answered?: boolean;
    bakedAt?: string | null;
  } | null>(null);
  // 発注したがまだ届いていないもの
  const [pendingOrders, setPendingOrders] = useState<PendingOrder[]>([]);
  // 今週（月〜日）の予定
  // 今週・来週・再来週の予定。どの週を見ているか
  const [weeks, setWeeks] = useState<Week[]>([]);
  const [weekIdx, setWeekIdx] = useState(0);
  const week = weeks[weekIdx] ?? weeks[0] ?? null;
  const [weekOpen, setWeekOpen] = useState(true);
  // 今日の仕込みと、切れたを押すための仕込み品の一覧
  const [shikomi, setShikomi] = useState<{ today: ShikomiToday[]; items: ShikomiItem[] } | null>(null);
  const [sBusy, setSBusy] = useState("");
  // 仕込み方の画面を開いている品目（仕込み方を見ながら仕込み、下で仕込んだ量を入れる）
  const [guide, setGuide] = useState<ShikomiToday | null>(null);
  const [wBusy, setWBusy] = useState(false);
  // ホットサンドの在庫。朝と夕方で別々に数える
  // 牛乳・コールドブリュー・アメリカーノ用の水
  const [daily, setDaily] = useState<Daily | null>(null);
  const [dcIn, setDcIn] = useState<Record<string, string>>({});
  const [dcBusy, setDcBusy] = useState(false);
  // その日のシフトと、すでに入っている勤怠
  const [kin, setKin] = useState<{
    shifts: { staff: string; start: string; end: string }[];
    filled: string[];
  } | null>(null);
  const [kinBusy, setKinBusy] = useState(false);
  const [kinMsg, setKinMsg] = useState("");
  const [counts, setCounts] = useState<Record<string, string>>({});
  // 毎晩のホットサンドの残り（冷凍庫＋冷蔵庫）
  const [hotsand, setHotsand] = useState<{
    today: { classic: number; garden: number } | null;
    recent: { date: string; classic: number; garden: number }[];
  } | null>(null);
  const [hsIn, setHsIn] = useState<{ classic: string; garden: string }>({ classic: "", garden: "" });
  const [hsBusy, setHsBusy] = useState(false);
  const [bakedAt, setBakedAt] = useState("");
  const [wSaving, setWSaving] = useState(false);
  const [wMsg, setWMsg] = useState("");
  const [reconBusy, setReconBusy] = useState(false);

  // 会計済みなのに残っているOPEN注文を照合して閉じる。
  // Squareで会計したあとアプリに戻らないと注文が閉じられないので、締めでまとめて片付ける
  const runReconcile = async () => {
    setReconBusy(true);
    setRecon("");
    try {
      const res = await fetch("/api/square/reconcile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dryRun: false, days: 30 }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "照合に失敗");
      const left = (d.openCount ?? 0) - (d.closed ?? 0);
      setRecon(
        d.closed > 0
          ? `${d.closed}件を閉じました。${left > 0 ? `${left}件は会計が見つからないので確認してください` : "すべて片付きました"}`
          : left > 0
            ? `閉じられるものはありません。${left}件は会計が見つからないので、会計漏れかもしれません`
            : "残っている注文はありません",
      );
    } catch (e) {
      setErr(e instanceof Error ? e.message : "照合に失敗");
    } finally {
      setReconBusy(false);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const res = await fetch("/api/opening");
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "取得失敗");
      setTasks(d.tasks || []);
      setDate(d.date || "");
      setTotal(d.total || 0);
      setDoneCount(d.doneCount || 0);
      setWaffle(d.waffle || null);
      setPendingOrders(d.pendingOrders || []);
      setWeeks(d.weeks || (d.week ? [d.week] : []));
      setShikomi(d.shikomi || null);
      setHotsand(d.hotsand || null);
      if (d.hotsand?.today) setHsIn({ classic: String(d.hotsand.today.classic), garden: String(d.hotsand.today.garden) });
      setDaily(d.daily || null);
      setKin(d.kintai || null);
      if (d.waffle?.today) {
        const c: Record<string, string> = {};
        for (const [k, v] of Object.entries(d.waffle.today)) c[k] = String(v);
        setCounts(c);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "取得失敗");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // 仕込んだ／切れたを記録する。undo なら取り消す。日付は業務チェックの日（朝6時切替）
  const recordShikomi = async (taskId: string, type: "made" | "out", undo: boolean, qty?: number, onDate?: string) => {
    setSBusy(`${taskId}:${type}`);
    setErr("");
    try {
      const res = undo
        ? await fetch(`/api/shikomi?taskId=${taskId}&date=${date}&type=${type}`, { method: "DELETE" })
        : await fetch("/api/shikomi", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ taskId, type, date: onDate || date, by: "業務チェック", ...(qty !== undefined ? { qty } : {}) }),
          });
      if (!res.ok) throw new Error((await res.json()).error || "保存に失敗");
      setGuide(null);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "保存に失敗");
    } finally {
      setSBusy("");
    }
  };

  const saveHotsand = async () => {
    if (hsIn.classic.trim() === "" || hsIn.garden.trim() === "") return setErr("クラシックとガーデンの数を両方入れてください");
    setHsBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/opening", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, hotsandCount: { classic: Number(hsIn.classic), garden: Number(hsIn.garden) } }),
      });
      if (!res.ok) throw new Error((await res.json()).error || "保存に失敗");
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "保存に失敗");
    } finally {
      setHsBusy(false);
    }
  };

  const flip = async (t: Task) => {
    // 今日の仕込みは、並んだものを全部「仕込んだ」にすると自動で終わる
    if (t.shikomiList) return;
    // 押した瞬間に見た目を変える。通信の返りを待たせない
    setTasks((prev) => prev.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)));
    setDoneCount((n) => n + (t.done ? -1 : 1));
    try {
      const res = await fetch("/api/opening", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId: t.id, done: !t.done }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "保存失敗");
      load();
    }
  };

  const pct = total ? Math.round((doneCount / total) * 100) : 0;

  // 朝、焼いたのか冷蔵庫から出したのかを記録する。
  // これが分かると、今夜の生地の仕込みが要るかが自動で決まる
  const recordBaked = async (baked: boolean) => {
    setWBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/opening", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ waffleBaked: baked }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "保存に失敗");
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "保存に失敗");
    } finally {
      setWBusy(false);
    }
  };

  // 2択の作業。押したほうを記録して、その作業を終わりにする
  const choose = async (taskId: string, answer: string) => {
    try {
      const res = await fetch("/api/opening", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ choice: { taskId, answer } }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "保存に失敗");
    }
  };

  // 期限を入れ直す欄を開いている作業（早いパックを使い切って次に移ったときなど）
  const [editExpiry, setEditExpiry] = useState<string | null>(null);
  const saveExpiryDate = async (taskId: string, date: string) => {
    if (!date) return;
    setEditExpiry(null);
    try {
      const res = await fetch("/api/opening", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expiry: { taskId, date } }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "保存に失敗");
    }
  };

  // key は "fridge:クラシックメルト" のように作る




  const dcKey = (slot: Slot, id: string) => `${slot}:${id}`;

  const saveDaily = async (slot: Slot) => {
    if (!daily) return;
    setDcBusy(true);
    setErr("");
    try {
      const values: Record<string, number | boolean> = {};
      for (const it of (daily[slot]?.items ?? daily.items)) {
        const raw = dcIn[dcKey(slot, it.id)];
        if (it.kind === "full") values[it.id] = raw === "1";
        else values[it.id] = Number(raw || 0);
      }
      const res = await fetch("/api/opening", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dailyCount: { slot, values } }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "保存に失敗");
    } finally {
      setDcBusy(false);
    }
  };

  // シフトどおりに勤怠をつける。つけ忘れが多いので締めでまとめて
  const kintaiFromShift = async () => {
    setKinBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/kintai/from-shift", { method: "POST" });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "登録に失敗");
      setKinMsg(
        d.created > 0
          ? `${d.created}人ぶんつけました`
          : "全員ぶんすでに入っています",
      );
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "登録に失敗");
    } finally {
      setKinBusy(false);
    }
  };

  const markArrived = async (id: string) => {
    try {
      const res = await fetch("/api/purchase", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "更新に失敗");
    }
  };

  const saveWaffle = async () => {
    if (!waffle) return;
    setWSaving(true);
    setWMsg("");
    try {
      const nums: Record<string, number> = {};
      for (const f of waffle.flavors) nums[f] = Number(counts[f] || 0);
      const res = await fetch("/api/opening", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ waffleCounts: nums, bakedAt: bakedAt || undefined }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "保存に失敗");
      setWMsg(d.night?.text || "記録しました");
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "保存に失敗");
    } finally {
      setWSaving(false);
    }
  };

  const row = (t: Task) => {
    const skip = (t.everyDays || t.weekday !== undefined || t.monthDays || t.shikomiList || t.shikomiFor) && !t.due;
    return (
      <div
        key={t.id}
        onClick={() => flip(t)}
        style={{
          display: "flex", gap: 12, alignItems: "flex-start", cursor: "pointer",
          padding: "12px 4px", borderTop: "1px solid var(--line-soft, #eee)",
          opacity: skip && !t.done ? 0.45 : 1,
        }}
      >
        <div
          style={{
            width: 26, height: 26, borderRadius: 7, flexShrink: 0, marginTop: 1,
            border: t.done ? "2px solid var(--ok)" : "2px solid var(--line)",
            background: t.done ? "var(--ok)" : "#fff",
            color: "#fff", fontSize: 16, fontWeight: 800,
            display: "flex", alignItems: "center", justifyContent: "center",
          }}
        >
          {t.done ? "✓" : ""}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontWeight: 700, fontSize: 15,
            textDecoration: t.done ? "line-through" : "none",
            color: t.done ? "var(--muted)" : "var(--ink)",
          }}>
            {t.name}
            {t.weekday !== undefined && (
              <span style={{
                marginLeft: 6, fontSize: 10.5, fontWeight: 700, padding: "2px 6px",
                borderRadius: 4, verticalAlign: "middle",
                background: t.due ? "#fdf0e6" : "#eef1f4",
                color: t.due ? "#9c5f22" : "var(--muted)",
              }}>
                {t.biweekly ? "2週に1回（A週）の" : "毎週"}{(Array.isArray(t.weekday) ? t.weekday : [t.weekday]).map((w) => ["日","月","火","水","木","金","土"][w]).join("・")}曜{t.due ? "・今日やる" : "・今日はなし"}
              </span>
            )}
            {t.monthDays && (
              <span style={{
                marginLeft: 6, fontSize: 10.5, fontWeight: 700, padding: "2px 6px",
                borderRadius: 4, verticalAlign: "middle",
                background: t.due ? "#fdf0e6" : "#eef1f4",
                color: t.due ? "#9c5f22" : "var(--muted)",
              }}>
                毎月{t.monthDays.join("・")}日{t.due ? "・今日やる" : "・今日はなし"}
              </span>
            )}
            {t.everyDays && (
              <span style={{
                marginLeft: 6, fontSize: 10.5, fontWeight: 700, padding: "2px 6px",
                borderRadius: 4, verticalAlign: "middle",
                background: t.due ? "#fdf0e6" : "#eef1f4",
                color: t.due ? "#9c5f22" : "var(--muted)",
              }}>
                {t.everyDays}日に1回{t.due ? "・今日やる" : "・今日はなし"}
              </span>
            )}
            {t.pendingOrder && (
              <span style={{
                marginLeft: 6, fontSize: 10.5, fontWeight: 700, padding: "2px 6px",
                borderRadius: 4, verticalAlign: "middle",
                background: t.due ? "#fdf0e6" : "#eef1f4",
                color: t.due ? "#9c5f22" : "var(--muted)",
              }}>
                {t.due ? `届き待ち${pendingOrders.length}件` : "届き待ちなし"}
              </span>
            )}
          </div>
          {t.detail && (
            <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 3, lineHeight: 1.6 }}>
              {t.detail}
            </div>
          )}
          {t.waffleMorning && waffle && (
            <>
              <div style={{
                marginTop: 7, padding: "9px 11px", borderRadius: 7, fontSize: 13, lineHeight: 1.7,
                background: waffle.morning.bake.length ? "#fde8e8" : "#eaf6ec",
                border: `1px solid ${waffle.morning.bake.length ? "#e0b4b4" : "#b7dfc0"}`,
                color: waffle.morning.bake.length ? "#c0392b" : "var(--ok)",
                fontWeight: 700,
              }}>
                {waffle.morning.bake.length ? "🔥 " : "✅ "}
                {waffle.morning.text}
              </div>
              {/* 実際にどちらをしたかを押す。今夜の仕込みの要否がこれで決まる */}
              <div onClick={(e) => e.stopPropagation()} style={{ marginTop: 8 }}>
                <div style={{ fontSize: 11.5, color: "var(--muted)", marginBottom: 5 }}>
                  今朝どちらをしましたか
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {([
                    { baked: true, label: "🔥 焼いた" },
                    { baked: false, label: "🧊 冷蔵庫から出した" },
                  ] as const).map((b) => {
                    const on = waffle.answered && waffle.bakedToday === b.baked;
                    return (
                      <button
                        key={b.label}
                        onClick={() => recordBaked(b.baked)}
                        disabled={wBusy}
                        style={{
                          padding: "9px 14px", borderRadius: 8, cursor: "pointer",
                          fontSize: 13, fontWeight: 700,
                          border: on ? "2px solid var(--ok)" : "1px solid var(--line)",
                          background: on ? "var(--ok)" : "#fff",
                          color: on ? "#fff" : "var(--ink)",
                        }}
                      >
                        {b.label}
                      </button>
                    );
                  })}
                </div>
                {waffle.answered && (
                  <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 5, lineHeight: 1.7 }}>
                    {waffle.bakedToday
                      ? "今日焼いたので、残りが2個以下でなければ今夜の生地の仕込みは要りません"
                      : "冷蔵庫のものを出したので、今夜は生地を仕込む必要が出ます"}
                  </div>
                )}
              </div>
            </>
          )}
          {t.choices && (
            <div onClick={(e) => e.stopPropagation()} style={{ marginTop: 8 }}>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {t.choices.map((c) => {
                  const on = t.answer === c;
                  return (
                    <button
                      key={c}
                      onClick={() => choose(t.id, c)}
                      style={{
                        padding: "9px 14px", borderRadius: 8, cursor: "pointer",
                        fontSize: 13, fontWeight: 700,
                        border: on ? "2px solid var(--ok)" : "1px solid var(--line)",
                        background: on ? "var(--ok)" : "#fff",
                        color: on ? "#fff" : "var(--ink)",
                      }}
                    >
                      {c}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {t.expiry && (() => {
            // いま使っている分の期限。買った日は期限を入れる欄を出す
            const ex = t.expiryDate;
            const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
            const left = ex ? Math.round((Date.parse(ex.date) - Date.parse(today)) / 86_400_000) : null;
            const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
            return (
              <div onClick={(e) => e.stopPropagation()} style={{ marginTop: 8 }}>
                {(t.answer === t.expiry.on || editExpiry === t.id) && (
                  <label style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 13, fontWeight: 700 }}>
                    {t.expiry.label}のいちばん近い消費期限
                    <input
                      type="date"
                      defaultValue={ex && (ex.setOn === today || editExpiry === t.id) ? ex.date : ""}
                      onChange={(e) => saveExpiryDate(t.id, e.target.value)}
                      style={{ width: "auto", padding: "6px 8px", fontSize: 14 }}
                    />
                  </label>
                )}
                {ex && left != null && (
                  <div style={{ marginTop: 6, fontSize: 12.5, fontWeight: 700, color: left < 0 ? "#c0392b" : left <= 3 ? "#b9770e" : "var(--muted)" }}>
                    いまの{t.expiry.label}の期限：{md(ex.date)}
                    {left < 0 ? `（${-left}日過ぎています）` : left === 0 ? "（今日まで）" : `（あと${left}日）`}
                    {editExpiry !== t.id && t.answer !== t.expiry.on && (
                      <button
                        onClick={() => setEditExpiry(t.id)}
                        style={{
                          marginLeft: 8, padding: "2px 8px", fontSize: 11.5, fontWeight: 700, borderRadius: 6,
                          border: "1px solid var(--line)", background: "#fff", color: "var(--ink)", cursor: "pointer",
                        }}
                      >
                        変える
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })()}
          {t.daily && daily && (() => {
            const slot = t.daily;
            const st = daily[slot];
            return (
              <div onClick={(e) => e.stopPropagation()} style={{ marginTop: 8 }}>
                {(st.items ?? daily.items).map((it) => (
                  <div key={it.id} style={{
                    display: "flex", alignItems: "center", gap: 8,
                    flexWrap: "wrap", padding: "5px 0",
                  }}>
                    <span style={{ fontSize: 13, minWidth: 150 }}>
                      {it.name}
                      <span style={{ fontSize: 11, color: "var(--muted)", marginLeft: 4 }}>
                        {it.kind === "full" ? "（満タンか）" : `（${it.par}${it.unit}あるか）`}
                      </span>
                    </span>
                    {it.kind === "full" ? (
                      <div style={{ display: "flex", gap: 6 }}>
                        {[["1", "満タン"], ["0", "減っている"]].map(([v, label]) => {
                          const cur = dcIn[dcKey(slot, it.id)] ?? (st.counted ? (st.values?.[it.id] ? "1" : "0") : "");
                          const on = cur === v;
                          return (
                            <button
                              key={v}
                              onClick={() => setDcIn((p) => ({ ...p, [dcKey(slot, it.id)]: v }))}
                              style={{
                                padding: "6px 12px", borderRadius: 7, cursor: "pointer",
                                fontSize: 12.5, fontWeight: 700,
                                border: on ? "2px solid var(--accent)" : "1px solid var(--line)",
                                background: on ? "var(--accent)" : "#fff",
                                color: on ? "#fff" : "var(--ink)",
                              }}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <>
                        <input
                          type="number"
                          min={0}
                          value={dcIn[dcKey(slot, it.id)] ?? (st.counted ? String(st.values?.[it.id] ?? 0) : "")}
                          onChange={(e) => setDcIn((p) => ({ ...p, [dcKey(slot, it.id)]: e.target.value }))}
                          style={{ width: 56, fontSize: 14, padding: "6px 8px", textAlign: "center" }}
                        />
                        <span style={{ fontSize: 12, color: "var(--muted)" }}>{it.unit}</span>
                      </>
                    )}
                  </div>
                ))}
                <button
                  onClick={() => saveDaily(slot)}
                  disabled={dcBusy}
                  style={{
                    marginTop: 6, padding: "9px 16px", borderRadius: 8, border: "none",
                    background: "var(--accent)", color: "#fff", fontSize: 13,
                    fontWeight: 700, cursor: "pointer",
                  }}
                >
                  {dcBusy ? "記録中…" : "記録する"}
                </button>
                {st.counted && (
                  <div style={{
                    marginTop: 8, padding: "9px 11px", borderRadius: 7, fontSize: 12.5, lineHeight: 1.7,
                    background: st.needs.length ? "#fde8e8" : "#eaf6ec",
                    border: `1px solid ${st.needs.length ? "#e0b4b4" : "#b7dfc0"}`,
                    color: st.needs.length ? "#c0392b" : "var(--ok)", fontWeight: 700,
                    whiteSpace: "pre-line",
                  }}>
                    {st.needs.length
                      ? st.needs.map((n) => `${n.name} → ${n.text}`).join("\n")
                      : "3つとも足りています"}
                  </div>
                )}
              </div>
            );
          })()}
          {t.shikomiList && shikomi && (
            <div onClick={(e) => e.stopPropagation()} style={{ marginTop: 7 }}>
              {shikomi.today.length === 0 && (
                <div style={{ fontSize: 12.5, color: "var(--muted)" }}>今日仕込むものはありません</div>
              )}
              {shikomi.today.map((it) => {
                const busy = sBusy === `${it.id}:made`;
                return (
                  <div key={it.id}>
                  <div
                    style={{
                      display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between",
                      padding: "9px 11px", borderRadius: 7, marginBottom: 6,
                      background: it.doneToday ? "#eaf6ec" : "#fdf6ec",
                      border: `1px solid ${it.doneToday ? "#b7dfc0" : "#e8d5b0"}`,
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 700 }}>
                        {it.name}
                        <span style={{ marginLeft: 6, color: "#9c5f22" }}>{it.batch}</span>
                      </div>
                      <div style={{ fontSize: 11.5, color: it.reasons.some((r) => r.reason !== "予定日") ? "#c0392b" : "var(--muted)", marginTop: 2 }}>
                        {it.reasons.map((r) => r.text).join("・")}
                      </div>
                      {it.materials && (
                        <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>材料 {it.materials}</div>
                      )}
                    </div>
                    <button
                      onClick={() =>
                        it.doneToday || !it.unit
                          ? recordShikomi(it.id, "made", it.doneToday)
                          : setGuide(it)
                      }
                      disabled={busy}
                      style={{
                        padding: "8px 12px", borderRadius: 8, cursor: "pointer", flexShrink: 0,
                        fontSize: 12.5, fontWeight: 700, whiteSpace: "nowrap",
                        border: it.doneToday ? "2px solid var(--ok)" : "1px solid var(--line)",
                        background: it.doneToday ? "var(--ok)" : "#fff",
                        color: it.doneToday ? "#fff" : "var(--ink)",
                      }}
                    >
                      {busy ? "…" : it.doneToday ? `✓ ${it.qty != null ? `${it.qty}${it.unit}` : "仕込んだ"}` : "仕込んだ"}
                    </button>
                  </div>
                  </div>
                );
              })}
              <div style={{ fontSize: 11.5, color: "var(--muted)", lineHeight: 1.6 }}>
                量は決めた分だけ。足りなくなったら締めで「切れた」を押すと、次の日にここに出ます
              </div>
            </div>
          )}
          {t.shikomiOut && shikomi && (
            <div onClick={(e) => e.stopPropagation()} style={{ marginTop: 7, display: "flex", flexWrap: "wrap", gap: 6 }}>
              {shikomi.items.map((it) => {
                const busy = sBusy === `${it.id}:out`;
                return (
                  <button
                    key={it.id}
                    onClick={() => recordShikomi(it.id, "out", it.outToday)}
                    disabled={busy}
                    style={{
                      padding: "7px 10px", borderRadius: 8, cursor: "pointer",
                      fontSize: 12.5, fontWeight: 700,
                      border: it.outToday ? "2px solid #c0392b" : "1px solid var(--line)",
                      background: it.outToday ? "#c0392b" : "#fff",
                      color: it.outToday ? "#fff" : "var(--ink)",
                    }}
                  >
                    {busy ? "…" : `${it.outToday ? "✕ 切れた：" : ""}${it.name.replace(/の仕込み$|のセット仕込み$/, "")}`}
                  </button>
                );
              })}
            </div>
          )}
          {t.id === "stockroom-check" && (
            <div onClick={(e) => e.stopPropagation()}>
              <Link
                href="/stockroom"
                style={{
                  display: "inline-block", marginTop: 7, fontSize: 13, fontWeight: 700,
                  padding: "8px 14px", borderRadius: 8, textDecoration: "none",
                  background: "var(--accent)", color: "#fff",
                }}
              >
                📦 ストック確認を開く
              </Link>
            </div>
          )}
          {t.link && (
            <div onClick={(e) => e.stopPropagation()}>
              <Link
                href={t.link.href}
                style={{
                  display: "inline-block", marginTop: 7, fontSize: 13, fontWeight: 700,
                  padding: "8px 14px", borderRadius: 8, textDecoration: "none",
                  background: "var(--accent)", color: "#fff",
                }}
              >
                {t.link.label} →
              </Link>
            </div>
          )}
          {t.orderList && (
            <div onClick={(e) => e.stopPropagation()}>
              <Link
                href="/purchase"
                style={{
                  display: "inline-block", marginTop: 7, fontSize: 13, fontWeight: 700,
                  padding: "8px 14px", borderRadius: 8, textDecoration: "none",
                  background: "var(--accent)", color: "#fff",
                }}
              >
                📋 発注リストを開く
              </Link>
            </div>
          )}
          {t.pendingOrder && (
            <div onClick={(e) => e.stopPropagation()} style={{ marginTop: 7 }}>
              {pendingOrders.length === 0 ? (
                <div style={{ fontSize: 12.5, color: "var(--muted)" }}>
                  届き待ちの発注はありません
                </div>
              ) : (
                pendingOrders.map((o) => (
                  <div
                    key={o.id}
                    style={{
                      padding: "9px 11px", borderRadius: 7, marginBottom: 6,
                      background: "#fdf6ec", border: "1px solid #e8d5b0",
                    }}
                  >
                    <div style={{ fontSize: 12.5, fontWeight: 700 }}>
                      {o.orderedAt.slice(5).replace("-", "/")} 発注
                      <span style={{ fontWeight: 400, color: "var(--muted)", marginLeft: 6 }}>
                        {Math.round(
                          (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${o.orderedAt}T00:00:00Z`)) / 86400000,
                        )}日前
                      </span>
                    </div>
                    <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 3, lineHeight: 1.7 }}>
                      {o.lines.map((l) => `${l.name} ${l.qty}${l.unit}`).join("・")}
                    </div>
                    <button
                      onClick={() => markArrived(o.id)}
                      style={{
                        marginTop: 7, padding: "7px 14px", borderRadius: 8, border: "none",
                        background: "var(--ok)", color: "#fff", fontSize: 12.5,
                        fontWeight: 700, cursor: "pointer",
                      }}
                    >
                      届いた
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
          {t.hotsandCount && (
            <div onClick={(e) => e.stopPropagation()} style={{ marginTop: 8 }}>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                {([["classic", "クラシック"], ["garden", "ガーデン"]] as const).map(([k, label]) => (
                  <label key={k} style={{ display: "flex", alignItems: "center", gap: 5, margin: 0, fontSize: 13 }}>
                    {label}
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={hsIn[k]}
                      onChange={(e) => setHsIn((p) => ({ ...p, [k]: e.target.value }))}
                      style={{ width: 60, fontSize: 15, padding: "6px 8px", textAlign: "center" }}
                    />
                    個
                  </label>
                ))}
                <button
                  onClick={saveHotsand}
                  disabled={hsBusy}
                  style={{
                    padding: "8px 16px", borderRadius: 8, border: "none",
                    background: "var(--accent)", color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer",
                  }}
                >
                  {hsBusy ? "記録中…" : hotsand?.today ? "直す" : "記録する"}
                </button>
              </div>
              {hotsand && hotsand.recent.length > 0 && (
                <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 6, lineHeight: 1.7 }}>
                  これまで：
                  {hotsand.recent.map((r) => `${Number(r.date.slice(5, 7))}/${Number(r.date.slice(8))} C${r.classic}・G${r.garden}`).join("　")}
                </div>
              )}
            </div>
          )}
          {t.waffleCount && waffle && (
            <div onClick={(e) => e.stopPropagation()} style={{ marginTop: 8 }}>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {waffle.flavors.map((f) => (
                  <div key={f} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <span style={{ fontSize: 12.5 }}>{f}</span>
                    <input
                      type="number"
                      min={0}
                      value={counts[f] ?? ""}
                      onChange={(e) => setCounts((p) => ({ ...p, [f]: e.target.value }))}
                      style={{ width: 56, fontSize: 14, padding: "6px 8px", textAlign: "center" }}
                    />
                    <span style={{ fontSize: 12, color: "var(--muted)" }}>個</span>
                  </div>
                ))}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 7 }}>
                <span style={{ fontSize: 11.5, color: "var(--muted)" }}>いま冷蔵庫にあるものを焼いた日</span>
                <input
                  type="date"
                  value={bakedAt}
                  onChange={(e) => setBakedAt(e.target.value)}
                  style={{ fontSize: 12.5, padding: "5px 7px" }}
                />
              </div>
              <button
                onClick={saveWaffle}
                disabled={wSaving}
                style={{
                  marginTop: 8, padding: "8px 16px", borderRadius: 8, border: "none",
                  background: "var(--accent)", color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer",
                }}
              >
                {wSaving ? "記録中…" : "残りを記録する"}
              </button>
              {wMsg && (
                <div style={{
                  marginTop: 7, padding: "8px 10px", borderRadius: 7, fontSize: 12.5, lineHeight: 1.7,
                  background: "#fdf6ec", border: "1px solid #e8d5b0", fontWeight: 700,
                }}>
                  {wMsg}
                </div>
              )}
            </div>
          )}
          {t.id === "order-reconcile" && (
            <div onClick={(e) => e.stopPropagation()}>
              <button
                onClick={runReconcile}
                disabled={reconBusy}
                style={{
                  marginTop: 7, fontSize: 13, fontWeight: 700, padding: "8px 14px",
                  borderRadius: 8, border: "none", cursor: "pointer",
                  background: "var(--accent)", color: "#fff",
                }}
              >
                {reconBusy ? "照合中…" : "🧹 残った注文を片付ける"}
              </button>
              {recon && (
                <div style={{ fontSize: 12.5, color: "var(--ok)", fontWeight: 700, marginTop: 6, lineHeight: 1.7 }}>
                  {recon}
                </div>
              )}
            </div>
          )}
          {t.everyDays && t.lastDate && (
            <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 3 }}>
              前回 {t.lastDate.slice(5).replace("-", "/")}（{t.daysSince}日前）
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="wrap">
      <header>
        <h1>✅ 業務チェック</h1>
        <p>その日にやることを、上から順に進めてください</p>
      </header>
      <Nav />

      {err && <p className="err">{err}</p>}

      <div className="card total-card">
        <div className="total-label">{date.slice(5).replace("-", "/")}（営業日）の進み具合</div>
        <div className="total-amount">{doneCount} / {total}</div>
        <div style={{
          height: 8, borderRadius: 4, background: "rgba(255,255,255,0.3)",
          marginTop: 10, overflow: "hidden",
        }}>
          <div style={{ width: `${pct}%`, height: "100%", background: "#fff", transition: "width .2s" }} />
        </div>
        {total > 0 && doneCount === total && (
          <div style={{ marginTop: 10, fontSize: 14, fontWeight: 700 }}>🎉 今日の分は全部終わりました</div>
        )}
      </div>

      {loading && <div className="card" style={{ textAlign: "center", color: "var(--muted)" }}>読み込み中…</div>}

      {!loading && week && (
        <div className="card" style={{ padding: "12px 14px" }}>
          <div
            className="cat-title"
            onClick={() => setWeekOpen(!weekOpen)}
            style={{ cursor: "pointer", display: "flex", justifyContent: "space-between", alignItems: "center" }}
          >
            <span>
              📅 {["今週", "来週", "再来週"][weekIdx] ?? "今週"}のスケジュール（{week.monday.slice(5).replace("-", "/")}〜）
              <span style={{
                marginLeft: 8, fontSize: 11, padding: "2px 7px", borderRadius: 4,
                background: week.weekA ? "#e6f2ea" : "#eef1f4", color: week.weekA ? "#1f6b3a" : "var(--muted)",
              }}>
                {week.weekA ? "A週（生ハム・スープの週）" : "B週"}
              </span>
            </span>
            <span style={{ fontSize: 12, color: "var(--muted)" }}>{weekOpen ? "閉じる" : "開く"}</span>
          </div>
          {weekOpen && weeks.length > 1 && (
            <div className="sub-tabs" style={{ marginTop: 4 }}>
              {weeks.map((w, i) => (
                <button
                  key={w.monday}
                  className={`sub-tab ${weekIdx === i ? "active" : ""}`}
                  onClick={() => setWeekIdx(i)}
                >
                  {["今週", "来週", "再来週"][i]}（{Number(w.monday.slice(5, 7))}/{Number(w.monday.slice(8))}〜）
                </button>
              ))}
            </div>
          )}
          {weekOpen && week.days.map((d) => {
            const isToday = d.date === date;
            const closed = d.weekday === 2;
            const made = d.items.filter((it) => it.kind === "done");
            const prep = d.items.filter((it) => it.kind === "interval" || (it.kind === "fixed" && isPrep(it.name)));
            const other = d.items.filter((it) => it.kind === "fixed" && !isPrep(it.name));
            return (
              <div key={d.date} style={{
                display: "grid", gridTemplateColumns: "54px 1fr", gap: 10, padding: "9px 6px",
                borderTop: "1px solid var(--line-soft, #eee)",
                background: isToday ? "#fdf6ec" : "transparent", borderRadius: isToday ? 8 : 0,
              }}>
                <div style={{ fontWeight: 800, fontSize: 14, color: d.weekday === 0 ? "#c0392b" : d.weekday === 6 ? "#2d6a9f" : "var(--ink)" }}>
                  {Number(d.date.slice(8))}日（{WD_JA[d.weekday]}）
                  {isToday && <div style={{ fontSize: 10.5, color: "#9c5f22" }}>今日</div>}
                </div>
                <div style={{ fontSize: 13, lineHeight: 1.6 }}>
                  {closed && d.items.length === 0 && <span style={{ color: "var(--muted)" }}>定休日</span>}
                  {prep.map((it, i) => (
                    <div key={`p${i}`}>
                      <strong>・{it.name}</strong>
                      {it.note && <span style={{ fontSize: 11, color: it.note.includes("過ぎ") ? "#c0392b" : "var(--muted)", marginLeft: 6 }}>{it.note}</span>}
                    </div>
                  ))}
                  {made.map((it, i) => (
                    <div key={`d${i}`} style={{ color: "var(--ok)" }}>✓ {it.name}<span style={{ fontSize: 11, marginLeft: 6 }}>{it.note}</span></div>
                  ))}
                  {other.map((it, i) => (
                    <div key={`o${i}`} style={{ color: "var(--muted)" }}>・{it.name}</div>
                  ))}
                  {!closed && d.items.length === 0 && <span style={{ color: "var(--muted)" }}>決まった作業はなし</span>}
                </div>
              </div>
            );
          })}
          {weekOpen && (
            <p className="hint" style={{ marginTop: 8 }}>
              太字は仕入れ・仕込み（量つき）、緑は仕込んだもの、灰色は週1の掃除など。仕込みは「仕込んだ日＋消費期限」「切れた次の日」
              「決まった曜日」のうち早い日に出ます。赤字は期限切れ・切れたもの。
            </p>
          )}
        </div>
      )}

      {!loading && (["朝", "営業中", "夜前", "締め", "週次"] as const).map((phase) => {
        const list = tasks.filter((t) => t.phase === phase);
        if (!list.length) return null;
        return (
          <div key={phase} className="card" style={{ padding: "12px 14px" }}>
            <div className="cat-title">
              {phase === "朝"
                ? "🌅 朝（開店前）"
                : phase === "営業中"
                  ? "🕙 営業中（手が空いたとき）"
                  : phase === "夜前"
                    ? "🌆 夜の営業前"
                    : phase === "締め"
                      ? "🌙 締め（閉店後）"
                      : "📅 週次"}
            </div>
            {list.map(row)}
          </div>
        );
      })}

      {/* 日報。その日シフトに入った人ごとに、書いたかどうかと中身 */}
      {!loading && date && <NippoCard date={date} shifts={kin?.shifts ?? []} />}

      <p className="hint" style={{ textAlign: "center", marginTop: 12 }}>
        ※ チェックは<strong>朝6時</strong>にリセットされます。深夜0時をまたいでも、<br />
        締め作業が終わるまで同じ日の記録のままです。<br />
        判断に迷ったら「❓ 使い方」のチャットで聞いてください。
      </p>
      {guide && (
        <PrepGuide
          item={{
            id: guide.id,
            name: guide.name,
            batch: guide.batch,
            batchNum: guide.batchNum,
            unit: guide.unit,
            steps: guide.steps,
            stepsDraft: guide.stepsDraft,
            materials: guide.materials,
            note: guide.note,
            photo: guide.photo,
            scale: guide.scale,
          }}
          busy={sBusy === `${guide.id}:made`}
          today={date}
          onRecord={(qty, d) => recordShikomi(guide.id, "made", false, qty, d)}
          onClose={() => setGuide(null)}
        />
      )}
    </div>
  );
}
