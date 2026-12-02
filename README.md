# ソトノテ（media.okunote.tokyo）

海外のものづくり・工芸・デザインの事例を、日本の中小製造業・町工場・産地の言葉で読み替えて紹介する事例メディア。Notion の「情報ソース管理DB」を管理画面の代わりに使い、Astro で静的サイトを作って GitHub Pages に置く。

## 仕組み

```
Notion 情報ソース管理DB
  └ カード状態 = 承認済み かつ メディア掲載 = チェックあり（かつ テストデータ ≠ チェックあり）
      ↓ 毎日 6:00 JST／手動実行（GitHub Actions）
scripts/fetch-notion.mjs → data/cards.json（キャッシュ。リポジトリに保存）
      ↓
Astro でビルド → GitHub Pages（media.okunote.tokyo）
```

- 公開条件は3か所で確かめる：Notion API の絞り込み、取得後の確認（`scripts/card-rules.mjs` の `isPublishable`）、ビルド時の確認（`src/lib/cards.ts`）。さらに `npm test` がキャッシュ内の全カードを検査し、条件を満たさないものがあれば公開を止める。
- Notion が落ちている、トークンが無い、項目名が合わないときは、`data/cards.json` を書き換えずに前回のデータでビルドする。理由は Actions の実行結果（Summary）に出る。
- `data/cards.json` の `source` が `notion` 以外（いまは `sample`）のあいだは、全ページに「表示確認用の架空のカード」の注意書きと `noindex` が付く。

## 記事の承認から公開まで（運用手順）

1. Notion の情報ソース管理DB で、カードの項目（カード見出し〜スラッグ）を埋める。
2. 内容を確認し、**カード状態** を「承認済み」にし、**メディア掲載** にチェックを入れる。どちらか片方だけでは公開されない。
3. 翌朝 6:00 のビルドで公開される。急ぐときは GitHub の「Actions」→「ビルドと公開」→「Run workflow」。
4. 公開をやめたいときは、メディア掲載のチェックを外す（または カード状態 を戻す）。次のビルドでページが消える。
5. 修正したいときは、Notion を直して次のビルドを待つ（または手動実行）。

補足
- **掲載日** が空のときは、初めて公開した日の日付が入り、その後も変わらない。
- **スラッグ** は半角の英小文字・数字・ハイフン（例：`nordic-metal-lighting`）。空や不正な値ならページ ID の先頭8桁になる。公開後に変えると URL が変わるので注意。
- タグのページ（`/tags/…`）は、カードが2件以上ある分類だけ作る（`src/lib/cards.ts` の `MIN_TAG_CARDS`）。
- 項目名を変えたときは `scripts/card-rules.mjs` の `FIELDS` も合わせる。合っていないと取得を止めて報告する。

## 手で更新するファイル

| ファイル | 中身 |
| --- | --- |
| `data/events.yaml` | 海外デザインウィーク・アワードのカレンダー。日程が決まったら `dates` に書く |
| `data/awards.yaml` | 海外アワードの応募スケジュール（`/events/#awards`）。公式サイトで新しい日程が出たら書き換える。`deadline` があると「受付中／締切済み」をビルド日で自動表示 |
| `src/lib/site.ts` | 副題・説明文・運営会社・問い合わせ先などのリンク |
| `public/og.png` | 共通の OGP 画像（文字だけの仮）。`python3 scripts/make-og.py <フォント> 0 public/og.png` で作り直せる |

## 初回設定（代表が行う）

1. **Notion の連携**：https://www.notion.so/profile/integrations で「内部インテグレーション」を作り、権限は「コンテンツを読み取る」だけにする。情報ソース管理DB の「…」→「接続」で、その連携だけを追加する。
2. **GitHub Secrets**：リポジトリの Settings → Secrets and variables → Actions → New repository secret
   - `NOTION_TOKEN`：上の連携のトークン（チャットや Issue に貼らない）
   - `NOTION_DATA_SOURCE_ID`：情報ソース管理DB のデータソース ID（`41c6e752-9730-8162-afd8-000b126ab1b2`）
3. **DNS（ムームードメインの「ムームーDNS」。okunote.tokyo のネームサーバーはロリポップではなくムームードメイン）**：`media` の CNAME レコードを `kikakutodesign-ctrl.github.io` に向ける。（2026-12-02 設定済み）
4. **GitHub Pages**：Settings → Pages → Custom domain に `media.okunote.tokyo` を入れ、DNS の確認が済んだら「Enforce HTTPS」にチェック。
5. （完了済み・記録として残す）独自ドメインが有効になるまでは、仮に `https://tokyo-yuzen.site/sotonote/` で公開している（このアカウントのユーザーサイト kikakutodesign-ctrl.github.io に tokyo-yuzen.site が設定されているため、プロジェクトのページもその下に出る）。そのために Settings → Secrets and variables → Actions → Variables に `SITE_URL=https://tokyo-yuzen.site` と `BASE_PATH=/sotonote` を入れてある。**独自ドメイン media.okunote.tokyo が有効になったら、この2つの変数を消して手動実行する。**

## ドメインの移し方（例：sotonote.jp へ）

URL の構造（`/cards/スラッグ/` など）はドメインに依存しないので、変えるのは次の3つだけ。

1. 新しいドメインの DNS を GitHub Pages に向ける（サブドメインなら CNAME、ルートドメインなら A レコード 185.199.108.153〜185.199.111.153）。
2. `public/CNAME` を新しいドメインに書き換え、リポジトリ変数 `SITE_URL` を `https://新しいドメイン` にする（または `astro.config.mjs` の既定値を変える）。
3. Settings → Pages の Custom domain を新しいドメインにする。
4. 旧ドメイン（media.okunote.tokyo）からの転送：GitHub Pages は1リポジトリ1ドメインのため、旧ドメインには別の小さなリポジトリ（各ページで新ドメインへ移す `meta refresh` と `canonical` を出すもの）を置くか、DNS 側の転送機能を使う。Google Search Console で「アドレス変更」も行う。

## 画面のつくり（12/2 改訂）

- ヘッダー：「記事の種類」「テーマ」「エリア」の3軸メニューと、常に見えるメルマガ登録ボタン。
- `/cards/`：一覧の上に5つの分類と並び順をまとめた絞り込みバー。条件は URL（`?theme=自社ブランド` など）に残るので共有できる。JavaScript がなくても `/tags/` と各タグページで同じ結果が見られる。
- `/tags/`：3軸（記事の種類・トピック・エリア）でまとめた分類の一覧。
- `/events/`：種類・都市・開催月で絞り込める。今月から順に並ぶ。`data/events.yaml` の `kind`（デザインウィーク／見本市／アワード）・`city`・`country` を使う。
- メルマガ：ヘッダーのボタン、各カードの末尾、全ページのフッター上。
- 将来「深掘り／速報」の2段にするときは、Notion に「カード種別」を足し、`scripts/card-rules.mjs` と `CardItem.astro` に項目を足す。

## トップページなどの改訂（12/2 その4）

- キャッチコピーは「海の向こうの、ものづくり企業たち」（`src/lib/site.ts` の `tagline` とトップの見出し）。
- トップのファーストビューに最新の事例を大きく置き、「新着」はその次の事例から3列で並べる。
- 特集はやめた（ページ・メニュー・`data/features.yaml` を削除）。代わりにトップに「株式会社オクノテの新着コラム」を6本出す。`scripts/fetch-columns.mjs` が毎日のビルドの前に https://okunote.tokyo/column の一覧を読み（読むだけ）、`data/columns.json` に保存する。読めないときは前回の分を使う。
- ニュースレターの登録は、ページ上部はヘッダーのボタンだけ。下部（フッター・各事例の末尾）は濃い緑の大きな枠で、見出しは「海外事例を、まとめ読み。」。
- 日付（掲載日）は画面に出さない（並び順・RSS・構造化データでは使う）。
- 相談窓口の枠（ConsultBox）は削除。

## 国旗・表紙の図柄・座組図（12/2 その2）

- **国旗**：Notion の「国」（複数選択、1つ目が主な国）から出す。国名→国コードの対応表は `scripts/countries.mjs`（`src/lib/countries.ts` から読む）。国旗の SVG は flag-icons（MIT）から、対応表にある国の分だけをビルド前に `public/flags/` へ写す（`scripts/copy-flags.mjs`、`npm run dev`／`build` の前に自動）。「その他」と対応表にない国は地球のアイコン。国を足すときは対応表に1行足す。
- **表紙の図柄**：`scripts/cover.mjs`。背景色は主な国の地域、模様は 素材・技術 → 業種 の順で最初に当てはまったもの。スラッグから決まる乱数で少しずつ変わり、同じ事例は毎回同じ図柄になる。写真・外部画像は使わない。
- **OGP 画像**：事例ごとに `/og/<スラッグ>.png` をビルド時に書き出す（`src/pages/og/[slug].png.ts`、@resvg/resvg-js）。文字は `assets/fonts/NotoSansJP-Bold-subset.ttf`（JIS 第1・第2水準まで）。
- **座組図**：Notion の「座組図」（1行に1者、「役割｜名前」）。「事例の分解」の「座組」の下に、左から右への流れ図で出す（スマートフォンでは縦）。役割が「素材」なら点線の枠、「出口」なら塗りつぶし。空なら出さない。
- 「国」「座組図」は任意項目。空でも、項目そのものが無くても、ビルドは止まらず公開条件も変わらない。

## 表紙のイラスト（12/2 その3）

- 指示書の変更により、表紙に外部のイラスト（unDraw など、商用利用できるもの）を重ねられるようにした。**代表が1点ずつダウンロード**して置く（サイトから自動で集めることはしない。unDraw のライセンスがまとめての収集を認めていないため）。
- 置き場所：`assets/illustrations/<種類>/` に SVG を置く。種類は表紙の模様と同じ分け方。

| フォルダ | 当たる事例 |
| --- | --- |
| `weave` | 素材・技術が「織り・編み」、業種が「繊維」 |
| `wood` | 業種が「木工」「家具」 |
| `metal` | 素材・技術が「プレス」「切削」「鋳造」、業種が「金属加工」 |
| `paper` | 素材・技術が「紙」 |
| `circles` | 業種が「陶磁器」「ガラス」 |
| `layers` | 素材・技術が「3Dプリント」、業種が「樹脂」 |
| `dots` | 素材・技術が「再生素材」 |
| `grid` | 上のどれにも当てはまらない事例 |
| `common` | 当てはまるフォルダが空のときの共通の置き場 |

- 当て方：当てはまるフォルダと `common` を合わせた中から選ぶ。掲載日の古い事例から順に、まだ使われた回数の少ない絵を当てるので、同じ絵が続きにくい。順番はスラッグで決まり、同じ事例は毎回同じ絵になる。新しい事例が増えても既存の事例の絵は変わらない（イラストを足したり消したりしたときは変わることがある）。どちらも空なら、これまでの模様だけの表紙。
- unDraw の差し色（既定の `#6C63FF`）は、ビルド時に事例の地域の色に塗り替える。**ダウンロード時は色を変えずに SVG で保存する。**
- イラストのある表紙は、地色を薄めた明るい地に模様をうっすら敷き、その上にイラストを置く。OGP 画像も同じ。
- 中身は `scripts/illustrations.mjs`（選び方・色の置き換え）と `src/pages/illustrations/[name].svg.ts`（色を変えたファイルの書き出し）。SVG の中のスクリプト・外部参照は取り除く。
- 写真・ロゴ・実在の製品や人物に似せた画像は置かない。

## 当事者の SNS 埋め込み（12/2 その5）

- Notion の任意項目「SNS埋め込み」（テキスト）に、1行に1件「URL｜発信者」と書く。例：`https://www.instagram.com/p/XXXX/｜ジャン・クヴルール`。1事例3件まで。
- 載せてよいのは、**事例の当事者（企業・デザイナー・発注者・作り手）の公式アカウントの公開投稿だけ**。メディア・個人・転載アカウントは入れない。候補はこちらが探し、代表が承認したものだけを入れる。
- 対応は Instagram・YouTube・X・LinkedIn・Vimeo の公式の埋め込み機能だけ。それ以外の URL は取り込み時に捨てる（ログに「SNS埋め込みを飛ばしました」と出る）。画像の保存・再掲載はしない。
- 埋め込みは画面に近づいたとき（600px 手前）に自動で読み込む（12/2 にクリック式から変更。YouTube は youtube-nocookie.com）。説明はニュースレターのページの「SNS の埋め込み」。
- 投稿が削除・非公開になると埋め込みは表示されなくなる。見つけたら Notion から行を消す。
- 処理：scripts/embeds.mjs（URL の確認）、src/components/SocialEmbed.astro（表示）。

## ニュースレター（Sendy：news.okunote.tokyo）

- 登録：サイトのフォーム（トップ・各記事の末尾・フッター・`/newsletter/`）から、Sendy のブランド「株式会社オクノテ」内のリスト「ソトノテ」に入る。ダブルオプトイン（確認メールのリンクで登録完了）。登録後は `/newsletter/confirm/`・`thanks/`・`already/`・`unsubscribed/` に戻る。既存リスト「Okunote MailMagazine」には送らない。
- 配信は2段階（`.github/workflows/newsletter.yml`、12/2 改修）：
  - **木曜 18:00 JST：テスト送信**。その週に送る記事を決め、Sendy の「ソトノテ_テスト」リスト（Secret `SENDY_TEST_LIST_ID`）に件名「【テスト】…」で送る。決めた組み合わせは `data/newsletter-state.json` の `pending` に置く（送信済みの記録は変えない）。`SENDY_TEST_LIST_ID` が未登録ならテスト送信だけ飛ばし、ジョブの要約に「テスト用リストが未登録」と出る。
  - **金曜 7:00 JST：本番送信**。木曜と同じ組み合わせを「ソトノテ」リストに送る。木曜のあとに承認された記事は翌週に回る。
- 記事の選び方：公開条件を満たし、まだ送っていない、掲載日が配信開始日（2026-12-01）〜当日の記事を、新しい順に最大10本。11本目以降は翌週に回る。0本の週は送らない。送った記事は `data/newsletter-state.json` に記録し、二度と送らない。
- 中身：件名は1本目の見出しの前半（全角スペースの前。28字を超えるときだけ読点で切る）＋「ほか◯本」。各記事はラベル（主な国＋業種1つ、国旗の PNG）・見出し・抜粋（「事例の分解」の「起点」）。1本目は表紙の図柄を大きく（`/og/cards/<スラッグ>.png`）、2本目以降は正方形のサムネイル（`/email/thumbs/<スラッグ>.png`）。国旗は `/email/flags/<コード>.png`。どれもサイトの公開時に書き出し、配信の直前に URL が 200 を返すか確かめ、返さない画像は出さない。
- **金曜の送信を止めたいとき**（木曜のテストメールを見て直したいときなど）：
  1. GitHub の sotonote リポジトリを開く
  2. 「Settings」→「Secrets and variables」→「Actions」→「Variables」タブ
  3. 「New repository variable」で、名前 `NEWSLETTER_HOLD`、値 `true` を登録する（すでにあれば編集で `true` にする）
  4. 金曜 7:00 は送信せず、Sendy に下書きだけ作る。直したら Sendy の画面から送るか、翌週に回す
  5. 次の週から送るときは、値を `false` にする（または変数を削除する）
- 差出人：ソトノテ｜株式会社オクノテ <news@okunote.tokyo>、返信先 info@okunote.tokyo。中身は `scripts/newsletter.mjs`、送信は `scripts/send-newsletter.mjs`。
- 手動実行：Actions →「ニュースレター配信」→ Run workflow。`preview`（送らずに中身を確認。結果の Artifacts に HTML）、`test`（テスト用リストに送る）、`check`（API キーで Sendy につながるか、購読者数で確認）、`draft`（Sendy に下書き）、`send`（送信）。
- 必要な Secret：`SENDY_API_KEY`（Sendy の Settings にある API キー）、`SENDY_TEST_LIST_ID`（「ソトノテ_テスト」リストの ID）。変数：`NEWSLETTER_HOLD`（任意）。

## 開発

```bash
npm ci
npm run dev          # http://localhost:4321
SOTONOTE_SAMPLE=1 npm run dev   # 架空のサンプルカード（data/sample-cards.json）で表示を確かめる。本番では使わない
npm test             # 公開条件のテスト
npm run build        # data/cards.json からビルド
NOTION_TOKEN=... NOTION_DATA_SOURCE_ID=... npm run fetch:notion   # 手元で取得（トークンは .env などに置き、コミットしない）
```

## 作らないもの

CMS・管理画面、コメント欄、会員登録、広告枠、承認前カードのプレビュー公開。

運営：株式会社オクノテ（https://okunote.tokyo/）
