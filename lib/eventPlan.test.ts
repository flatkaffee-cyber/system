import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_MENU } from "./menu.ts";
import { recipeYield, salesSummary, shoppingList, type EventPlan } from "./eventPlan.ts";

const D1 = "2026-10-24";
const D2 = "2026-10-25";

// 滋大祭（2026-10-24・25）の計画。原価表の初期値で 146,500円・材料費20,850円になるはず
const shidaisai: EventPlan = {
  eventId: "2026-10-24-shidaisai",
  days: [D1, D2],
  consumables: 2500,
  fees: 13000,
  updatedAt: "",
  lines: [
    { id: "a", name: "ホットサンド クラシック", menuId: "ham-cream-cheese", price: 900, qty: { [D1]: 36, [D2]: 24 } },
    { id: "b", name: "ホットサンド ガーデンツナ", menuId: "tuna-broccoli", price: 900, qty: { [D1]: 30, [D2]: 20 } },
    { id: "c", name: "ワッフル プレーン", menuId: "plain-waffle", price: 500, qty: { [D1]: 15, [D2]: 10 } },
    { id: "d", name: "ワッフル チョコ", menuId: "choco-chip-waffle", price: 500, qty: { [D1]: 15, [D2]: 10 } },
    { id: "e", name: "アイスコーヒー", menuId: "blend-coffee", price: 500, qty: { [D1]: 5, [D2]: 3 } },
    { id: "f", name: "ホットコーヒー", menuId: "blend-coffee", price: 500, qty: { [D1]: 4, [D2]: 3 } },
    { id: "g", name: "グアバ", price: 500, unitCost: 79, qty: { [D1]: 3, [D2]: 2 } },
    { id: "h", name: "オレンジ", menuId: "oj", price: 500, qty: { [D1]: 3, [D2]: 2 } },
    { id: "i", name: "コーラ（缶）", price: 500, unitCost: 70, qty: { [D1]: 3, [D2]: 2 } },
    { id: "j", name: "ジンジャーエール（缶）", price: 500, unitCost: 70, qty: { [D1]: 3, [D2]: 2 } },
    { id: "k", name: "梅ライムソーダ", price: 500, unitCost: 100, qty: { [D1]: 3, [D2]: 2 } },
    { id: "l", name: "ゆずレモネード", price: 500, unitCost: 129, qty: { [D1]: 3, [D2]: 2 } },
  ],
};

test("レシピの何個分かをメモから読む", () => {
  assert.equal(recipeYield({ note: "1バッチ ¥358 → 50g×10枚" }), 10);
  assert.equal(recipeYield({ note: "仕込み済みのため変更不可" }), 1);
  assert.equal(recipeYield({}), 1);
});

test("滋大祭の売上計画", () => {
  const s = salesSummary(shidaisai, DEFAULT_MENU);
  assert.equal(s.revenue, 146500);
  assert.equal(s.material, 20850);
  assert.equal(s.profit, 110150);
  assert.equal(s.perDay[D1], 87900);
  assert.equal(s.perDay[D2], 58600);
});

test("食パンは6枚切りで37斤", () => {
  const bread = shoppingList(shidaisai, DEFAULT_MENU).find((r) => r.name === "食パン")!;
  assert.equal(bread.total, 220);
  assert.equal(bread.packs, 37);
  assert.equal(bread.label, "37斤（6枚切り）");
  assert.deepEqual(bread.usedBy, ["ホットサンド クラシック", "ホットサンド ガーデンツナ"]);
});

test("チーズは種類ごとに量と袋数", () => {
  const list = shoppingList(shidaisai, DEFAULT_MENU);
  const cream = list.find((r) => r.name === "クリームチーズ")!;
  assert.equal(cream.total, 900);
  assert.equal(cream.packs, 4);
  const shred = list.find((r) => r.name === "シュレッダーチーズ")!;
  assert.equal(shred.total, 1500);
  assert.equal(shred.label, "1000g×2");
});

test("ワッフルはバッチ（10枚）で割って数える", () => {
  const mix = shoppingList(shidaisai, DEFAULT_MENU).find((r) => r.name === "ワッフルミックス")!;
  assert.equal(mix.total, 1000);
  assert.equal(mix.packs, 1);
});

test("自由入力の品目と水は買い出しに出ない", () => {
  const names = shoppingList(shidaisai, DEFAULT_MENU).map((r) => r.name);
  assert.ok(!names.includes("水"));
  assert.ok(!names.some((n) => n.includes("グアバ")));
});

test("目標数が0の品目は買い出しに入らない", () => {
  const list = shoppingList({ lines: [{ id: "x", name: "クラシック", menuId: "ham-cream-cheese", price: 900, qty: { [D1]: 0 } }] }, DEFAULT_MENU);
  assert.equal(list.length, 0);
});
