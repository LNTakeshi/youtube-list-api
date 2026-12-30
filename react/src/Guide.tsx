import { blue, green } from '@ant-design/colors';
import { css } from '@linaria/core';
import { Alert, Button, Card, notification, Radio, Typography } from 'antd';
import { Content } from 'antd/lib/layout/layout';
import React, { ReactNode, useEffect, useState } from 'react';
import { isEdge, isFirefox, isMobile } from 'react-device-detect';
import { Link } from 'react-router-dom';
import { ChangeColorButton, useChangeColor } from './Home';

const { Title, Text } = Typography;

const SCRIPT_URL =
  'https://raw.githubusercontent.com/LNTakeshi/youtube-list-api/master/userscript/youtube-send-to-room.user.js';
const README_URL =
  'https://github.com/LNTakeshi/youtube-list-api/tree/master/userscript';

// 差し替えるときは、古い画像が長くキャッシュされるのでファイル名も変える
const IMG = process.env.PUBLIC_URL + '/guide-img/';

type Browser = 'chrome' | 'edge' | 'firefox';
const BROWSERS: {
  [k in Browser]: {
    label: string;
    store: string;
    addButton?: string; // 確かめられたものだけ書く
    settings?: string; // スクリプトの実行に許可が要るブラウザの、Tampermonkeyの設定画面
    devMode?: string;
  };
} = {
  chrome: {
    label: 'Chrome',
    store:
      'https://chromewebstore.google.com/detail/dhdgffkkebhmkfjojejmpbldmpobfkfo',
    addButton: 'Chrome に追加',
    settings: 'chrome://extensions/?id=dhdgffkkebhmkfjojejmpbldmpobfkfo',
    devMode: 'デベロッパー モード'
  },
  edge: {
    label: 'Edge',
    store:
      'https://microsoftedge.microsoft.com/addons/detail/iikmkjmpaadaobahmlepeloendndfphd',
    addButton: 'インストール',
    settings: 'edge://extensions/?id=iikmkjmpaadaobahmlepeloendndfphd',
    devMode: '開発者モード'
  },
  firefox: {
    label: 'Firefox',
    store: 'https://addons.mozilla.org/ja/firefox/addon/tampermonkey/'
  }
};

const contentCss = css`
  display: flex;
  justify-content: center;
  min-height: 100vh;
  padding: 24px 16px 64px;
`;

const innerCss = css`
  width: 100%;
  max-width: 760px;
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const headCss = css`
  display: flex;
  align-items: center;
  gap: 16px;
`;

const stepTitleCss = css`
  display: flex;
  align-items: center;
  gap: 12px;
  white-space: normal;
`;

const numberCss = css`
  flex: none;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: ${blue[5]};
  color: #fff;
  font-weight: bold;
  line-height: 32px;
  text-align: center;
`;

const doneCss = css`
  background: ${green[6]};
`;

const listCss = css`
  margin: 0;
  padding-left: 1.4em;
  line-height: 2;
`;

const shotCss = css`
  display: block;
  width: 100%;
  height: auto;
  border: 1px solid rgba(128, 128, 128, 0.4);
  border-radius: 8px;
`;

const smallShotCss = css`
  max-width: 360px;
`;

const stackCss = css`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
`;

const leadCss = css`
  font-size: 16px;
`;

// スクリプト(1.7.0以降)がこのサイトで動いていると付く印
const installedVersion = () => document.documentElement.dataset.ytlScript;

// 済んだ手順は見出しだけにする
const Step = (props: {
  number: number;
  title: string;
  done?: boolean;
  children: ReactNode;
}) => (
  <Card
    title={
      <div className={stepTitleCss}>
        <span className={props.done ? `${numberCss} ${doneCss}` : numberCss}>
          {props.done ? '✓' : props.number}
        </span>
        {props.title}
      </div>
    }
    bodyStyle={props.done ? { display: 'none' } : undefined}
  >
    <div className={stackCss}>{props.children}</div>
  </Card>
);

const Shot = (props: {
  name: string;
  alt: string;
  width: number;
  height: number;
  small?: boolean;
}) => (
  <img
    className={props.small ? `${shotCss} ${smallShotCss}` : shotCss}
    src={`${IMG}${props.name}.webp`}
    alt={props.alt}
    width={props.width}
    height={props.height}
  />
);

const ExternalButton = (props: {
  href: string;
  primary?: boolean;
  children: ReactNode;
}) => (
  <Button
    type={props.primary ? 'primary' : 'default'}
    size="large"
    href={props.href}
    target="_blank"
    rel="noopener noreferrer"
  >
    {props.children}
  </Button>
);

const CopyButton = ({ text }: { text: string }) => {
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () =>
        notification['success']({
          message: 'コピーしました。アドレス欄に貼り付けてください'
        }),
      () => notification['error']({ message: 'コピーできませんでした' })
    );
  return (
    <Button type="primary" size="large" onClick={copy}>
      設定画面のアドレスをコピー
    </Button>
  );
};

const Guide = () => {
  const changeColor = useChangeColor();
  const [browser, setBrowser] = useState<Browser>(
    isFirefox ? 'firefox' : isEdge ? 'edge' : 'chrome'
  );
  const target = BROWSERS[browser];
  const version = installedVersion();

  useEffect(() => {
    const before = document.title;
    document.title = 'Youtube動画の送信方法';
    return () => {
      document.title = before;
    };
  }, []);

  return (
    <Content className={contentCss}>
      <div className={innerCss}>
        <div className={headCss}>
          <ChangeColorButton onClick={changeColor} />
          <Link to={process.env.PUBLIC_URL + '/'}>TOPに戻る</Link>
        </div>

        <Title level={2}>Youtube動画の送信方法</Title>
        <Shot
          name="send"
          alt="YouTubeの動画タイトルの下に出る「部屋に送る」ボタン"
          width={1799}
          height={752}
        />

        {isMobile && (
          <Alert
            type="info"
            showIcon
            message="この拡張はPC用です"
            description={
              <>
                PCのブラウザで <b>lntk.info/guide</b>{' '}
                を開いてください。スマホからは、
                <Link to={process.env.PUBLIC_URL + '/'}>TOP</Link>
                で部屋IDを入れて入室し、動画のURLを貼り付けると送れます。
              </>
            }
          />
        )}

        {version && (
          <Alert
            type="success"
            showIcon
            message={`スクリプトは入っています（バージョン ${version}）`}
          />
        )}

        <Step number={1} title="Tampermonkeyを入れる" done={!!version}>
          <Radio.Group
            value={browser}
            onChange={(e) => setBrowser(e.target.value)}
            optionType="button"
            options={(Object.keys(BROWSERS) as Browser[]).map((b) => ({
              label: BROWSERS[b].label,
              value: b
            }))}
          />
          <ExternalButton href={target.store} primary>
            {target.label}用のストアを開く
          </ExternalButton>
          <Text className={leadCss}>
            {target.addButton
              ? `「${target.addButton}」を押し、確認が出たら追加する`
              : 'ストアのページで追加する'}
          </Text>
          {browser === 'chrome' && (
            <Shot
              name="store-chrome"
              alt="Chromeウェブストアの「Chrome に追加」ボタン"
              width={1970}
              height={550}
            />
          )}
          {browser === 'edge' && (
            <Shot
              name="store-edge"
              alt="Edgeアドオンの「インストール」ボタン"
              width={1970}
              height={430}
            />
          )}
        </Step>

        {target.settings && (
          <Step
            number={2}
            title="「ユーザー スクリプトを許可する」をオンにする"
            done={!!version}
          >
            <CopyButton text={target.settings} />
            <Text className={leadCss}>
              アドレス欄に貼り付けて開き、赤枠のスイッチをオンにする
            </Text>
            {browser === 'chrome' ? (
              <Shot
                name="permission-chrome"
                alt="Tampermonkeyの設定画面にある「ユーザー スクリプトを許可する」のスイッチ"
                width={1356}
                height={1200}
              />
            ) : (
              <Shot
                name="permission-edge"
                alt="Tampermonkeyの設定画面にある「ユーザー スクリプトを許可する」のスイッチ"
                width={1644}
                height={916}
              />
            )}
          </Step>
        )}

        <Step
          number={target.settings ? 3 : 2}
          title="スクリプトを入れる"
          done={!!version}
        >
          <ExternalButton href={SCRIPT_URL} primary>
            スクリプトを入れる
          </ExternalButton>
          <Text className={leadCss}>開いた画面で「インストール」を押す</Text>
          <Shot
            name="install"
            alt="Tampermonkeyの画面の「インストール」ボタン"
            width={1360}
            height={1064}
          />
          <Button size="large" onClick={() => window.location.reload()}>
            入ったか確認する
          </Button>
        </Step>

        <Step number={target.settings ? 4 : 3} title="YouTubeで送ってみる">
          <Text className={leadCss}>
            動画を開いて「➤ 部屋に送る」を押すだけ。行き先は「⚙
            部屋」の番号で、押すと変えられます。
          </Text>
          <ExternalButton href="https://www.youtube.com/" primary={!!version}>
            YouTubeを開く
          </ExternalButton>
          <Text type="secondary">
            番号は、何もしなければ今日の日付です（朝9時に切り替わります）。
          </Text>
        </Step>

        <Card title="ほかにできること">
          <div className={stackCss}>
            <Text className={leadCss}>一覧から、動画を開かずに送る</Text>
            <Shot
              name="card"
              alt="サムネイルの横に出る「部屋へ」ボタン"
              width={708}
              height={258}
              small
            />
            <Text className={leadCss}>
              「詳細」で、タイトルや流す範囲を決める
            </Text>
            <Shot
              name="detail"
              alt="タイトルと開始・終了の入力欄"
              width={1799}
              height={176}
            />
          </div>
        </Card>

        <Card title="ボタンが出ないとき">
          <ul className={listCss}>
            <li>YouTubeのページを読み直す</li>
            {target.settings && (
              <li>
                2のスイッチを確かめる（見つからなければ、拡張機能の画面の「
                {target.devMode}」をオンにする）
              </li>
            )}
          </ul>
        </Card>

        <Card title="YouTube以外の動画を送る">
          <div className={stackCss}>
            <Text className={leadCss}>
              部屋のページで、URLを貼り付けて「送信」を押す（スマホでも送れます）
            </Text>
            <Shot
              name="room"
              alt="部屋のページのURL欄と「送信」ボタン"
              width={1664}
              height={332}
            />
            <Link to={process.env.PUBLIC_URL + '/'}>
              <Button size="large">TOPで部屋IDを入れて入室する</Button>
            </Link>
            <Text className={leadCss}>送れるもの</Text>
            <ul className={listCss}>
              <li>ニコニコ動画</li>
              <li>X（Twitter）・Blueskyの動画つき投稿</li>
              <li>SoundCloud</li>
              <li>Spotify（再生アプリでSpotifyにログインしているときだけ）</li>
            </ul>
          </div>
        </Card>

        <Text type="secondary">
          画面の動画: Big Buck Bunny © Blender Foundation（CC BY 3.0）
        </Text>
        <a href={README_URL} target="_blank" rel="noopener noreferrer">
          くわしい説明とソースコード（GitHub）
        </a>
      </div>
    </Content>
  );
};

export default Guide;
