# エロ漫画診断・記録版（GitHub版）

成人向け漫画の好みを診断し、診断結果・ジャンル・検索から作品を探せるアプリです。
全キャラクターは成人として扱い、未成年・学校を思わせる作品は検索でもおすすめでも除外します。
作品リンクは DLsite・とらのあな等の正規配信のみです。

## 構成

- 静的フロントエンド（GitHub Pages で公開）: `index.html`, `assets/`, `config.js`
- 検索API（Cloudflare Worker）: `worker/` … 正規ストアの検索・詳細取得、NG判定、キャッシュ
- 診断記録・本棚・保存済み検索・画面状態はブラウザの localStorage に保存されます（サーバーへ個人データは送りません）

検索APIが未設定でも、診断・記録・本棚はそのまま使えます。作品検索だけ API が必要です。

## 手順1: GitHubに置く

1. GitHub で新しいリポジトリを作る（例: `eromanga-diagnosis`）。公開範囲は自由（非公開でも Pages は有料プランが必要な場合があります）。
2. このフォルダの中身をアップロードする。
   - Web画面: リポジトリの「uploading an existing file」から全ファイルをドラッグ＆ドロップ
   - コマンド: 
     ```sh
     git init && git add . && git commit -m "initial"
     git branch -M main
     git remote add origin https://github.com/<あなた>/eromanga-diagnosis.git
     git push -u origin main
     ```
3. リポジトリの **Settings → Pages** で、Source を「Deploy from a branch」、Branch を `main` / `(root)` にして保存。
4. 数分後、`https://<あなた>.github.io/eromanga-diagnosis/` で開けます。

## 手順2: 検索API（Worker）をデプロイ

Cloudflare の無料アカウントが必要です。

```sh
cd worker
npx wrangler login
npx wrangler deploy
```

デプロイ後に表示される URL（例: `https://eromanga-search.<あなた>.workers.dev`）を控えます。
ブラウザで `<URL>/health` を開き `{"ok":true,...}` が出れば成功です。

## 手順3: API URLを設定

どちらか一方でOKです。

- アプリ右上の「設定」から URL を入力して保存（そのブラウザだけに保存）
- `config.js` の `apiBase` に URL を書いて GitHub へ再アップロード（全員に反映）

## ローカルで動かす

```sh
python3 -m http.server 8000
# http://localhost:8000 を開く
npm test   # ロジックとWorkerのテスト
```

Worker をローカルで試す場合:

```sh
cd worker && npx wrangler dev
# 表示された http://localhost:8787 をアプリの設定に入れる
```

## 使い方

- 下部ナビ: ホーム／診断／探す／本棚／記録
- 診断: 質問はまとめて表示、右が肯定の5つの丸。未回答があると次へ進めません。タグはなぞって複数選択できます
- 探す「おすすめ」: 過去の診断カードが並び、開くとその診断のおすすめ（地雷除外）が出ます
- 探す「ジャンル／検索」: 診断と関係なく網羅検索。自分で探す時は地雷で弾きません。最後のページに近づくと続きを追加検索します
- よく使うジャンル・検索条件は保存でき、名前変更・並び替え・削除ができます
- カード: 右スワイプ=後で読む、左スワイプ=苦手（理由を聞いて代わりを探す）、ダブルタップ=お気に入り、長押しで画面の枠へ投げると Bing 検索。ボタンでも同じ操作ができます
- 閉じる前の画面・検索・ページ・スクロール・診断の途中経過は、開き直しても保持されます

## 注意・限界

- ストア側のページ構造が変わると検索が壊れることがあります。その場合は `worker/src/index.js` の解析部分を直してください
- とらのあなは検索結果ページからの取得のため、説明・タグが空のことがあります（NG判定は DLsite の詳細情報が中心です）
- 試し読みは公式サンプル画像がある作品だけ表示されます
- 記録はブラウザごとに保存されます。別の端末とは共有されません（ブラウザのデータ削除で消えます）
- 個人の診断データや秘密情報はこのリポジトリに含まれていません
