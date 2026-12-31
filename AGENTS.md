# AGENTS.md

部屋ごとの動画リストをWebで受け付け、Unityの再生アプリ([youtube-list-app](https://github.com/LNTakeshi/youtube-list-app))で順番に再生する個人開発サービスの、サーバーとWeb画面のリポジトリ。

このリポジトリは公開されている。キー・トークン・個人のフォルダのパスは書かない。

## 構成
Go、React(craco)、Firestore、Redis、Cloud Run。

| 場所 | 内容 |
|---|---|
| `application/usecase/api/` | API(一覧は `api_usecase.go` の `RegisterUsecase`) |
| `application/service/service.go` | 部屋の取得・追加・削除・再生位置の更新 |
| `application/status/get_list.go` | `getList` の応答の組み立て |
| `domain/config/constant/constant.go` | 送れるURLの種類の判定(`NewUrlType`) |
| `infra/` | YouTube・ニコニコ・Spotify・yt-dlpからの動画情報の取得 |
| `registry/api/` | 起動とDI(wire。生成は `make gen`) |
| `react/` | 部屋の画面(`src/Room.tsx`)。`react/build` をGoに埋め込んで配信する |
| `react-ddr/` | 別機能のDDRスコアビューワ(`/ddr/`)。`dist` をGoに埋め込む |
| `userscript/` | YouTubeから部屋へ送るTampermonkeyスクリプト |

- 部屋: `https://lntk.info/ytl/room/<部屋ID>`
- 紹介ページ: `https://lntk.info/guide`(`/ytl/guide` へ転送。`react/src/Guide.tsx`)。スクリプトの導入手順やボタンの名前を変えたら、ここも直す。導入済みかは、スクリプトが `<html>` に付ける `data-ytl-script` で見分ける。画像は `react/public/guide-img/`(差し替えるときはファイル名も変える。古いものが長くキャッシュされる)。
- API: `https://lntk.info/youtube-list/api/youtubelist/`(`getList`・`getStatus` はGET、`send`・`remove`・`setCurrentIndex` はPOST)

## 仕様で気をつけること
- `getList` は部屋がなければ作る。最初に作った人のuuidが `MasterID`(再生アプリに入れるキー)になるので、「見るだけ」のつもりで呼ばない。見るだけなら、部屋を作らない `getStatus` を使う。
- `getList` は `lastUpdateDate` 以降に変化がないと、一覧もuuidも空で返す(「変化なし」)。確実に受け取るには古い時刻を渡す。
- 部屋は最後の送信から3日で期限切れになる。`send` は、部屋がなくても作れるようにしておく。
- 「約◯分後」は `entity.GetList` の `Waiting` で計算し、部屋ページとスクリプトの両方が使う。再生アプリが曲の読み込み時に送る `setCurrentIndex` の時刻を曲の開始とみなす。アプリの自動スキップは考慮しない。
- 削除は `Deleted` を立てるだけで、配列からは消さない。`CurrentIndex` と `remove` の `index` は配列の位置を指すので、並べ替えや詰め直しをしない。
- タイトルの先頭が `[HIDDEN]` の動画は、User-Agentに `Unity` を含む相手以外にはURLを伏せて返す。
- 文字数の上限は `send.go` の `SendArgs`(名前20、タイトル100)。画面とスクリプトの `maxLength` を合わせる。
- 部屋の内容を変えたらRedisの該当キーを消す(`getList` は最長24時間キャッシュを読む)。
- 時刻は `Asia/Tokyo` 固定。

## 開発
- 準備: `make install`、`make npm-install`
- 確認: `go build ./...`、`go vet ./...`、`cd react && npx tsc --noEmit`。自動テストは `go test ./domain/...` だけ。`react/build` と `react-ddr/dist` がないとGoのビルドが通らない。
- `make start` での起動にはFirestoreなどのエミュレータが要るが、まだ揃っていない。
- yt-dlpのバージョンは `infra/youtube-dl/Dockerfile` に固定。更新時は `ARG` とダウンロードURLの両方を直す。

## デプロイ(持ち主の明示的な指示があるときだけ)
1. `git status` で未コミットの変更を確認する。作業フォルダの中身がそのままイメージに入る。
2. `react/` を変えたら `make build`。`docker-deploy` はReactをビルドせず、`react/build` はGit管理外なので、忘れると古い画面のまま出る。`react-ddr/` を変えたら、そこで `npm run build`。
3. `make docker-deploy`(イメージのビルドからCloud Runへの反映まで。環境変数はSecret Managerから読む)。
4. 実在する動画を送って200が返るか確認する。すべて「URLが取得できなかった」になるときは、Secret Managerの `youtube-api-key` を疑う。
5. Secret Managerのキーを更新したときは、デプロイして4の確認が済んでから、古い版を破棄する(`gcloud secrets versions destroy <版> --secret=<名前>`)。無料枠は月6個分で、6種類×1版でちょうど使い切る。無効化だけでは課金が続く。破棄は元に戻せないので、対象の版を持ち主に確認する。

## userscript
- `master` にプッシュすると公開される。直したら `@version` を上げる(上げないと利用者に自動更新が届かない)。
- YouTubeはTrusted Typesで `innerHTML` を禁止しているので、要素は `el()` で組み立てる。
- YouTubeは一覧のカード要素を別の動画に使い回すので、動画IDを要素に保存しない。
- 部屋IDは日本時間の日付(1月5日は `0105`。`105` とは別の部屋になる)で、朝9時に切り替わる。日付を跨いで集まるためなので、0時に変えない。
- 確認: `node --check userscript/youtube-send-to-room.user.js` のあと、実際のYouTubeのページで動かし、テスト用の部屋に送る。

## 書き方
- コメント・コミットメッセージ・文書は日本語。
