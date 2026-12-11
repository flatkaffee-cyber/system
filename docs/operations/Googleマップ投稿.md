# Googleマップへの投稿（/instagram）

2026-11-05 作成。インスタのフィード投稿を、そのままGoogleビジネスプロフィールの投稿にも流す。ストーリーは流さない（坂本さんの判断。文章が無く24時間で消えるため）。

## 動き
- 5分おきの cron（`/api/cron/instagram`、7:00〜22:55）が `/{ig-user-id}/media` を見て、新しいフィード投稿をGoogleに投稿する。アプリから手で上げたものも流れる
- 本文はキャプションからハッシュタグを除いたもの。写真は1枚目（動画はサムネイル）。インスタの投稿へのリンクボタンが付く
- Googleにつないだ時より前の投稿と、24時間より前の投稿は流さない
- 失敗したら1時間おきに試し、24時間で諦める。履歴に「フィード投稿（Google）」で残る
- 夜23時以降に上げた投稿は、翌朝7時の cron で流れる

## 使えるようになるまで（最初に1回）
1. Googleビジネスプロフィールが確認済みで60日以上たっていて、店のウェブサイトが登録されていること
2. Gmail連携で使っている Google Cloud プロジェクトの番号を控える（OAuthクライアントを共用するので、別のプロジェクトは作らない）
3. Google の「GBP API contact form」で「Application for Basic API Access」を出す。審査は14日程度
4. 通ると割り当てが 0 → 300 QPM になる。Cloud Console の API ライブラリで次を有効にする：Google My Business API、My Business Account Management API、My Business Business Information API
5. OAuth同意画面に `https://www.googleapis.com/auth/business.manage` を足す。「テスト」状態ならオーナーのGoogleアカウントをテストユーザーに足す（テスト状態のトークンは7日で切れるので、本番公開にしておく）
6. /instagram の「Googleマップの店につなぐ」を、店のオーナーのGoogleアカウントで開く

## 申請の記録（2026-11-16）
- flat.kaffee@gmail.com で「Application for Basic API Access」を送信済み。ケースID **0-6191000042339**。審査は7〜10営業日。結果は flat.kaffee@gmail.com にメールで届く。重ねて申請すると遅くなるので、出し直さない
- 中身：プロジェクト番号 626976120251（Gmail連携のOAuthクライアントのプロジェクト。本番の /api/google-business/authorize の client_id の頭の数字で確かめた）、会社サイト https://flat-cafe.vercel.app（誤り。開店前の古いサイトだった。インスタ https://www.instagram.com/flat.hikone/ に訂正する）、60日以上確認済み＝Yes、既に許可済みのプロジェクト＝No
- このプロジェクトは flat.kaffee@gmail.com のもの。2026-11-16時点では2段階認証が無効で、Cloud Console に入れなかった。手順4・5の前に、オーナーが2段階認証を有効にしておく
- ビジネスプロフィールにウェブサイトが無かったので、11/16 にインスタ https://www.instagram.com/flat.hikone/ を登録（格好いい公式サイトができたら差し替える）

### ケースへの訂正文（Googleからケースのメールが来たら、その返信で送る。11/16 時点ではメール未着）
> Hello, regarding case 0-6191000042339 (project number 626976120251): the company website I entered was incorrect. Our correct website is https://www.instagram.com/flat.hikone/ , which is also set as the website on our Business Profile "flat." (Hikone, Shiga). Thank you.

## 仕組みのメモ
- 接続は KV の `gbp:conn`（更新トークン・account・location・店名）。Gmailの `google:tokens` とは別
- OAuthの戻り先は既存の `/api/google/callback`。state が `gbp:` で始まるときだけこちらの処理に入る。リダイレクトURIを増やさなくて済む
- 投稿は `POST https://mybusiness.googleapis.com/v4/{account}/{location}/localPosts`。中身の組み立ては `lib/googleBusinessPost.ts`（テストあり）、呼び出しは `lib/googleBusiness.ts`
- キャプションに電話番号が入ると Google に弾かれることがある
- 同じ投稿を2回流さないよう KV の `gbp:media:<id>` で7日間覚える
- `/media` を今の Instagram トークンで読めるかは未確認（審査後の最初の投稿で確かめる）

## 11/17 却下（11/24 に確認）
- 理由：申請に書いた会社サイトのURLが、ビジネスプロフィールに出ているウェブサイトと完全に一致しなかった
- 出し直すときは、プロフィールに出ているURL（今は https://www.instagram.com/flat.hikone/ ）を一字一句そのまま書く。末尾の `/` まで合わせる
- 公式サイトを作り直したら、先にプロフィールのURLを変えてから申請する

## 11/24 出し直し
- ケースID **9-5461000041555**（flat.kaffee@gmail.com）。審査7〜10営業日
- 会社サイト https://www.instagram.com/flat.hikone/ （プロフィールのウェブサイトと同じ。11/24 にプロフィールのボタンがこのURLに飛ぶのを確認）
- ほかはプロジェクト番号 626976120251、60日以上＝Yes、許可済みプロジェクト＝No。重ねて申請しない
- 通ったら：flat.kaffee に2段階認証を入れる → Cloud Console でAPI 3つを有効化・同意画面に business.manage → /instagram の「Googleマップの店につなぐ」

## 11/24 の2回目も却下（12/11 に確認）
- 返事は 11/24 に flat.kaffee@gmail.com に届いていた。理由：会社サイトがSNSのリンクで、APIの審査には使えない
- 12/11、公式サイト https://flathikone.com/ を公開。プロフィールのウェブサイトもこのURLになり、Googleマップの公開ページに「flathikone.com」と出ることを確かめた
- サイトの店名・住所（京町二丁目3-1）・電話（0749-46-5355）・営業時間・火曜定休は、プロフィールと合っている
- 12/11 時点で、プロジェクト 626976120251（My First Project）の割り当ては 0。有効なAPIは Account Management と Performance だけ。SNS Desk のOAuthクライアント「sns-desk」も同じプロジェクトにある
- 12/11、特別営業時間に 2027/01/01 休業を入れた（年末年始はほかは通常営業、火曜定休はそのまま）

## 3回目の申請（下書き・12/11）
送るのは達郎。[申請の説明のページ](https://developers.google.com/my-business/content/prereqs?hl=ja) の「GBP API お問い合わせフォーム」から、「Application for Basic API Access（基本の API アクセスの申請）」をえらぶ。

| 項目 | 書くこと |
|---|---|
| メール | flat.kaffee@gmail.com（プロフィールのオーナー） |
| 会社名 | 合同会社flat.（店名 flat.） |
| 会社サイト | https://flathikone.com/ （プロフィールと一字一句同じ。末尾の `/` まで） |
| プロジェクト番号 | 626976120251 |
| 60日以上確認済み | Yes |
| すでに許可済みのプロジェクト | No |
| 管理する店の数 | 2（flat. と flat. お客様専用駐車場） |

使いみちを聞かれたら（英語）：

> We run "flat.", a cafe and bar in Kyomachi, Hikone, Shiga, Japan. We will use the Business Profile APIs only for our own two Business Profiles ("flat." and its customer parking), operated by our own staff through internal tools: (1) publishing our own Instagram feed posts and staff-approved announcements as local posts, (2) reading reviews and sending replies that a staff member has checked and submitted, and (3) viewing performance metrics such as website clicks. We do not manage profiles for other businesses. Reviews, ratings and metrics are read from Google when needed and are not stored long-term. When drafting a reply, the review text (without the reviewer's name) may be sent to an AI writing service; a staff member always checks the reply before it is sent.

- 前の2回の却下にはふれなくてよい。新しい申請として出す
- 通ったら：割り当てが 300 になる → Google My Business API と My Business Business Information API を有効にする → SNS Desk の「口コミ」→「いま確かめる」で店を読み直す → 出し先で flat. をえらぶ

## 12/11 3回目を送信
- ケースID **2-2389000042058**（flat.kaffee@gmail.com）。審査は7〜10営業日。重ねて申請しない
- 入口が変わっていた：`support.google.com/business/contact/api_default` はヘルプのトップに飛ばされる。今は **https://support.google.com/business/workflow/16726127?hl=en**（アカウント確認 → 店をえらぶ → 番号とサイト → 60日 → 許可済みプロジェクト → 最後の Continue でそのまま送信。確認画面は無い）
- 中身：店 flat.（駐車場ではない方）、プロジェクト番号 626976120251、会社サイト https://flathikone.com/、60日以上＝Yes、許可済みプロジェクト＝No
- 自由記述2つ：
  - How did you hear：Google Business Profile APIs developer documentation (Prerequisites page)
  - Primary reason：To manage our own cafe's Business Profile (local posts, review replies and performance metrics) through our internal tools, operated only by our own staff.
- 上の「3回目の申請（下書き）」の長い英文は、フォームで聞かれなかったので使っていない
