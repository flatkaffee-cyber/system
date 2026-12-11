// セットメニュー（2026-10-26 作り直し）。
// それまでは「ホットサンドに足す差額」の商品（ドリンクセット +¥450 など）で、注文に差額の行しか出ず分かりにくかった。
// いまはセットそのものを商品にして、種類（Squareのバリエーション）でホットサンドを選び、ドリンクはメモに入れる。
//   スープセット ¥1,100 … ホットサンド＋スープ
//   ドリンクセット ¥1,250 … ホットサンド＋ドリンク
//   フルセット ¥1,600 … ホットサンド＋スープ＋ドリンク
// 種類の名前をホットサンドの名前（クラシックメルト・ガーデンメルト）にしてあるので、仕込み在庫はそのまま減る（/api/square/order）。

/** ドリンクも選ぶセット */
export const SET_WITH_DRINK = new Set(["ドリンクセット", "フルセット"]);

/** セットで選べるドリンク（前の「ドリンクセット」の種類と同じ） */
export const SET_DRINKS = [
  "エスプレッソ", "アメリカーノHOT", "アメリカーノICE", "カフェラテHOT", "カフェラテICE",
  "ドリップコーヒー", "コールドブリュー", "エスプレッソトニック", "抹茶ラテHOT", "抹茶ラテICE",
  "チョコミルクHOT", "チョコミルクICE", "梅ライムソーダ", "柚子レモネード", "紅茶HOT", "紅茶ICE",
  "烏龍茶", "ジャスミン茶", "オレンジ", "パイナップル", "グアバ", "コーラ", "ジンジャーエール",
];

/**
 * 季節のドリンク。セットで選べるのは、Squareのメニューに出ている（提供停止にしていない）間だけ。
 * キーはセットのメモに入る書き方、値はSquareの商品名。2026-12-11 ドリンクセットでジンジャーブレッドミルクが選べなかったので足した
 * お酒（グリューワイン）とプロテインスムージーはセットの対象外なので入れない
 */
export const SEASONAL_SET_DRINKS: Record<string, string> = {
  ジンジャーブレッドラテHOT: "ジンジャーブレッドラテ",
  ジンジャーブレッドラテICE: "ジンジャーブレッドラテ",
  ジンジャーブレッドミルク: "ジンジャーブレッドミルク（Hotのみ）",
  ティーカプチーノ: "ティーカプチーノ",
};

/** セットの行のメモ。ホットサンドとドリンクを「／」でつなぐ */
export const setNote = (hotsand: string, drink?: string) => (drink ? `${hotsand}／${drink}` : hotsand);

/** 販売期間の外のドリンク（例 10〜3月のコールドブリュー）を除いたセットのドリンク */
/** menuNames を渡すと、メニューに出ている季節のドリンクも足す */
export const setDrinksInSeason = (offSeason: string[], menuNames: string[] = []) => [
  ...SET_DRINKS.filter((d) => !offSeason.some((n) => d === n || d.includes(n) || n.includes(d))),
  ...Object.entries(SEASONAL_SET_DRINKS)
    .filter(([, sq]) => menuNames.includes(sq))
    .map(([d]) => d),
];

/** セットの商品名（スープセット・ドリンクセット・フルセット） */
export const SET_NAMES = new Set(["スープセット", "ドリンクセット", "フルセット"]);

/** セットの行のメモ（「ガーデンメルト／カフェラテHOT」）を、ホットサンドとドリンクに分ける */
export function parseSetNote(note?: string): { hotsand: string; drink?: string } | null {
  const parts = (note ?? "").split("／").map((x) => x.trim()).filter(Boolean);
  if (!parts.length) return null;
  return { hotsand: parts[0], ...(parts[1] ? { drink: parts[1] } : {}) };
}
