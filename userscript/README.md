# YouTube → 部屋に送る (Tampermonkeyスクリプト)

YouTubeの検索結果・動画ページから、lntk.info/ytl の部屋へボタン1つで動画を送るスクリプトです。

## インストール
1. ブラウザに [Tampermonkey](https://www.tampermonkey.net/) を入れる
2. 次のリンクを開き、Tampermonkeyの画面で「インストール」を押す
   - [youtube-send-to-room.user.js](https://raw.githubusercontent.com/LNTakeshi/youtube-list-api/master/userscript/youtube-send-to-room.user.js)

送り先は、何も設定しなければその日の日付の部屋(12月24日なら `1224`、1月5日なら `105`)になります。

新しい版を公開すると、Tampermonkeyが自動で更新します。

## 使い方
- 動画ページ: タイトルの下のバーから、タイトル・開始/終了位置を指定して送れます(「今」で現在の再生位置を入力)
- 一覧(検索結果・ホーム・関連動画): サムネイルの「➤ 部屋へ」でそのまま送信、「✎」で詳細を指定して送信
- 送り先の部屋: 動画ページの「⚙ 部屋 1224」に今の送り先が出ます
  - 日付は日本時間の朝9時に切り替わるので、夜中に日付を跨いでも同じ部屋に送れます
  - 別の部屋に送るときは ⚙(またはTampermonkeyのメニュー「部屋ID・名前の設定」)で部屋IDを指定します。最後に送ってから12時間たつと指定は消え、日付の部屋に戻ります
- 同じブラウザで部屋ページを開くと、送信用IDが揃い、スクリプトから送った動画を部屋ページから削除できます
