// 出店イベントの「売るものと目標」から、売上計画と買い出しリストを出す。
// 買い出しは原価表（lib/menu.ts）のレシピから計算した「必要な総量」。店の在庫は引かない（2026-10-23 坂本さん決定）。
// ここは計算だけ。保存は lib/eventPlanStore.ts。

import type { MenuItem } from "./menu";

export type PlanLine = {
  id: string;
  name: string; // 表に出す名前（例：ホットサンド クラシック）
  menuId?: string; // 原価表のメニュー。無ければ自由入力（缶ドリンクなど）
  price: number; // このイベントでの売値
  unitCost?: number; // 自由入力の1つあたりの原価。menuId があれば原価表の値を使う
  qty: Record<string, number>; // 日付 → 目標数
};

export type EventPlan = {
  eventId: string;
  days: string[]; // YYYY-MM-DD
  lines: PlanLine[];
  consumables: number; // 消耗品（バーガー紙・カップ・手袋など）の見込み
  fees: number; // 出店料・電気など
  updatedAt: string;
};

export type ShoppingRow = {
  name: string;
  unit: string;
  total: number; // 必要な総量（unit 単位）
  capacity: number; // 1つ買うと何 unit か
  packs: number; // 買う数
  label: string; // 「37斤」「800g×3」など
  usedBy: string[];
};

export type SalesSummary = {
  revenue: number;
  material: number;
  consumables: number;
  fees: number;
  profit: number;
  perDay: Record<string, number>;
  rows: { id: string; name: string; price: number; unitCost: number; qty: number; revenue: number; material: number }[];
};

// 水道水など、買い出しに出さない材料
const SKIP = new Set(["水"]);

/** レシピが何個分か。「1バッチ ¥358 → 50g×10枚」のように書かれていれば10、無ければ1 */
export function recipeYield(item: Pick<MenuItem, "note">): number {
  const m = item.note?.match(/×\s*(\d+)\s*(枚|個|杯)/);
  return m ? Number(m[1]) : 1;
}

const sumQty = (l: PlanLine) => Object.values(l.qty).reduce((a, b) => a + (Number(b) || 0), 0);

const round = (n: number) => Math.round(n * 10) / 10;

function packLabel(name: string, unit: string, capacity: number, packs: number): string {
  if (name.includes("食パン") && unit === "枚") return `${packs}斤（${capacity}枚切り）`;
  if (capacity === 1) return `${packs}${unit}`;
  return `${capacity}${unit}×${packs}`;
}

export function shoppingList(plan: Pick<EventPlan, "lines">, menu: MenuItem[]): ShoppingRow[] {
  const byName = new Map<string, ShoppingRow>();
  for (const line of plan.lines) {
    const item = line.menuId ? menu.find((m) => m.id === line.menuId) : undefined;
    const n = sumQty(line);
    if (!item || n <= 0) continue;
    const per = 1 / recipeYield(item);
    for (const ing of item.ingredients) {
      if (SKIP.has(ing.name)) continue;
      const row = byName.get(ing.name) ?? {
        name: ing.name, unit: ing.unit, total: 0, capacity: ing.capacity, packs: 0, label: "", usedBy: [],
      };
      row.total += ing.usage * per * n;
      if (!row.usedBy.includes(line.name)) row.usedBy.push(line.name);
      byName.set(ing.name, row);
    }
  }
  return [...byName.values()].map((r) => {
    const total = round(r.total);
    const packs = r.capacity > 0 ? Math.ceil(total / r.capacity - 1e-9) : 0;
    return { ...r, total, packs, label: packLabel(r.name, r.unit, r.capacity, packs) };
  });
}

export function salesSummary(plan: EventPlan, menu: MenuItem[]): SalesSummary {
  const perDay: Record<string, number> = Object.fromEntries(plan.days.map((d) => [d, 0]));
  const rows = plan.lines.map((l) => {
    const item = l.menuId ? menu.find((m) => m.id === l.menuId) : undefined;
    const unitCost = item ? item.cost : l.unitCost ?? 0;
    const qty = sumQty(l);
    for (const d of plan.days) perDay[d] += (Number(l.qty[d]) || 0) * l.price;
    return { id: l.id, name: l.name, price: l.price, unitCost, qty, revenue: qty * l.price, material: qty * unitCost };
  });
  const revenue = rows.reduce((a, r) => a + r.revenue, 0);
  const material = rows.reduce((a, r) => a + r.material, 0);
  return {
    revenue,
    material,
    consumables: plan.consumables,
    fees: plan.fees,
    profit: revenue - material - plan.consumables - plan.fees,
    perDay,
    rows,
  };
}
