// 出店イベントの「売るものと目標」の保存。KV: shutten:plan:<eventId>
// 計算は lib/eventPlan.ts。

import type { EventPlan, PlanLine } from "./eventPlan";

const planKey = (id: string) => `shutten:plan:${id}`;

async function kv() {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token =
    process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  const { createClient } = await import("@vercel/kv");
  return createClient({ url, token });
}

const D1 = "2026-10-24";
const D2 = "2026-10-25";
const q = (a: number, b: number) => ({ [D1]: a, [D2]: b });

// 滋大祭（2026-10-24・25）は 10/22 に決めた計画を最初から入れておく
const SEED_PLANS: EventPlan[] = [
  {
    eventId: "2026-10-24-shidaisai",
    days: [D1, D2],
    consumables: 2500,
    fees: 13000,
    updatedAt: "2026-10-23T00:00:00.000Z",
    lines: [
      { id: "l1", name: "ホットサンド クラシック", menuId: "ham-cream-cheese", price: 900, qty: q(36, 24) },
      { id: "l2", name: "ホットサンド ガーデンツナ", menuId: "tuna-broccoli", price: 900, qty: q(30, 20) },
      { id: "l3", name: "ワッフル プレーン", menuId: "plain-waffle", price: 500, qty: q(15, 10) },
      { id: "l4", name: "ワッフル チョコ", menuId: "choco-chip-waffle", price: 500, qty: q(15, 10) },
      { id: "l5", name: "アイスコーヒー", menuId: "blend-coffee", price: 500, qty: q(5, 3) },
      { id: "l6", name: "ホットコーヒー", menuId: "blend-coffee", price: 500, qty: q(4, 3) },
      { id: "l7", name: "グアバ", price: 500, unitCost: 79, qty: q(3, 2) },
      { id: "l8", name: "オレンジ", menuId: "oj", price: 500, qty: q(3, 2) },
      { id: "l9", name: "コーラ（缶）", price: 500, unitCost: 70, qty: q(3, 2) },
      { id: "l10", name: "ジンジャーエール（缶）", price: 500, unitCost: 70, qty: q(3, 2) },
      { id: "l11", name: "梅ライムソーダ", price: 500, unitCost: 100, qty: q(3, 2) },
      { id: "l12", name: "ゆずレモネード", price: 500, unitCost: 129, qty: q(3, 2) },
    ],
  },
];

export function emptyPlan(eventId: string, date: string): EventPlan {
  return { eventId, days: [date], lines: [], consumables: 0, fees: 0, updatedAt: "" };
}

export async function getPlan(eventId: string, date: string): Promise<EventPlan> {
  const seed = SEED_PLANS.find((p) => p.eventId === eventId);
  const store = await kv();
  if (!store) return seed ?? emptyPlan(eventId, date);
  const saved = await store.get<EventPlan>(planKey(eventId));
  if (saved) return saved;
  if (seed) {
    await store.set(planKey(eventId), seed);
    return seed;
  }
  return emptyPlan(eventId, date);
}

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
};

/** 画面から来た計画を整えて保存する。日付に無い目標数は捨てる */
export async function savePlan(eventId: string, input: EventPlan): Promise<EventPlan> {
  const store = await kv();
  if (!store) throw new Error("KV未設定");
  const days = [...new Set((input.days ?? []).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort();
  if (!days.length) throw new Error("日付が1日もありません");
  const lines: PlanLine[] = (input.lines ?? [])
    .filter((l) => l && String(l.name ?? "").trim())
    .map((l, i) => ({
      id: l.id || `l_${Date.now().toString(36)}${i}`,
      name: String(l.name).trim(),
      menuId: l.menuId || undefined,
      price: num(l.price),
      unitCost: l.menuId ? undefined : num(l.unitCost),
      qty: Object.fromEntries(days.map((d) => [d, num(l.qty?.[d])])),
    }));
  const plan: EventPlan = {
    eventId,
    days,
    lines,
    consumables: num(input.consumables),
    fees: num(input.fees),
    updatedAt: new Date().toISOString(),
  };
  await store.set(planKey(eventId), plan);
  return plan;
}

export async function deletePlan(eventId: string): Promise<void> {
  const store = await kv();
  if (!store) return;
  await store.del(planKey(eventId));
}
