# YouTube → 部屋に送る (Tampermonkeyスクリプト)

YouTubeの検索結果・動画ページから、lntk.info/ytl の部屋へボタン1つで動画を送るスクリプトです。

## インストール
1. ブラウザに [Tampermonkey](https://www.tampermonkey.net/) を入れる
2. 次のリンクを開き、Tampermonkeyの画面で「インストール」を押す
   - [youtube-send-to-room.user.js](https://raw.githubusercontent.com/LNTakeshi/youtube-list-api/master/userscript/youtube-send-to-room.user.js)
3. YouTubeの動画ページに出る ⚙(またはTampermonkeyのメニュー「部屋ID・名前の設定」)で、送り先の部屋IDを設定する

新しい版を公開すると、Tampermonkeyが自動で更新します。

## 使い方
- 動画ページ: タイトルの下のバーから、タイトル・開始/終了位置を指定して送れます(「今」で現在の再生位置を入力)
- 一覧(検索結果・ホーム・関連動画): サムネイルの「➤ 部屋へ」でそのまま送信、「✎」で詳細を指定して送信
- 同じブラウザで部屋ページを開くと、送信用IDが揃い、スクリプトから送った動画を部屋ページから削除できます
