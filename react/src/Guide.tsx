import { blue, green } from '@ant-design/colors';
import { css } from '@linaria/core';
import {
  Alert,
  Button,
  Card,
  notification,
  Radio,
  Space,
  Typography
} from 'antd';
import { Content } from 'antd/lib/layout/layout';
import React, { ReactNode, useEffect, useState } from 'react';
import { isEdge, isFirefox, isMobile } from 'react-device-detect';
import { Link } from 'react-router-dom';
import { ChangeColorButton, useChangeColor } from './Home';

const { Title, Paragraph, Text } = Typography;

const SCRIPT_URL =
  'https://raw.githubusercontent.com/LNTakeshi/youtube-list-api/master/userscript/youtube-send-to-room.user.js';
const README_URL =
  'https://github.com/LNTakeshi/youtube-list-api/tree/master/userscript';

type Browser = 'chrome' | 'edge' | 'firefox';
const BROWSERS: { [k in Browser]: { label: string; store: string } } = {
  chrome: {
    label: 'Chrome',
    store:
      'https://chromewebstore.google.com/detail/dhdgffkkebhmkfjojejmpbldmpobfkfo'
  },
  edge: {
    label: 'Edge',
    store:
      'https://microsoftedge.microsoft.com/addons/detail/iikmkjmpaadaobahmlepeloendndfphd'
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

// 動画ページに出るバーの見本。画像だとスクリプトの変更に追従しにくいので、同じ見た目をCSSで描く
const mockCss = css`
  margin: 12px 0;
  padding: 16px;
  border-radius: 12px;
  background: #0f0f0f;
  color: #f1f1f1;
  font-size: 13px;

  .mock-title {
    margin-bottom: 12px;
    font-size: 18px;
    font-weight: bold;
  }
  .mock-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 8px;
  }
  .mock-button {
    height: 32px;
    padding: 0 12px;
    border-radius: 16px;
    background: #555;
    font-weight: 500;
    line-height: 32px;
    white-space: nowrap;
  }
  .mock-main {
    background: #1668dc;
    outline: 2px solid #ffd666;
    outline-offset: 2px;
  }
`;

// スクリプト(1.7.0以降)がこのサイトで動いていると付く印
const installedVersion = () => document.documentElement.dataset.ytlScript;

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
  >
    {props.children}
  </Card>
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

const Permission = ({ browser }: { browser: Browser }) => {
  if (browser === 'firefox') {
    return <Text>Firefoxでは、この手順は要りません。次へ進んでください。</Text>;
  }
  const extensions = `${browser}://extensions`;
  const copy = () =>
    navigator.clipboard.writeText(extensions).then(
      () => notification['success']({ message: 'コピーしました' }),
      () => notification['error']({ message: 'コピーできませんでした' })
    );
  return (
    <Space direction="vertical" size="middle">
      <Alert
        type="warning"
        showIcon
        message="忘れると、スクリプトを入れてもボタンが出ません"
      />
      <ol className={listCss}>
        <li>
          ブラウザ右上のTampermonkeyのアイコンを<b>右クリック</b>
          する（見えないときは、パズルのピースの形のアイコンを押すと出ます）
        </li>
        <li>「拡張機能を管理」を選ぶ</li>
        <li>「ユーザー スクリプトを許可する」をオンにする</li>
      </ol>
      <Text type="secondary">
        この項目が見つからないときは、アドレス欄に{' '}
        <Text code>{extensions}</Text>
        <Button size="small" onClick={copy}>
          コピー
        </Button>{' '}
        を貼り付けて開き、「開発者モード」をオンにしてください。
      </Text>
    </Space>
  );
};

const Guide = () => {
  const changeColor = useChangeColor();
  const [browser, setBrowser] = useState<Browser>(
    isFirefox ? 'firefox' : isEdge ? 'edge' : 'chrome'
  );
  const version = installedVersion();

  useEffect(() => {
    const before = document.title;
    document.title = 'YouTubeから部屋に動画を送る - 使い方';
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

        <div>
          <Title level={2}>YouTubeから、ボタン1つで動画を送る</Title>
          <Paragraph>
            みんなで見る部屋に、YouTubeのページから直接動画を入れられるようにする拡張です。URLをコピーして貼り付ける必要がなくなります。
          </Paragraph>
          <div
            className={mockCss}
            role="img"
            aria-label="YouTubeの動画タイトルの下に「部屋に送る」ボタンが並んだ画面の見本"
          >
            <div className="mock-title">見たい動画のタイトル</div>
            <div className="mock-row">
              <span className="mock-button mock-main">➤ 部屋に送る</span>
              <span className="mock-button">URLを隠す</span>
              <span className="mock-button">詳細 ▼</span>
              <span className="mock-button">⚙ 部屋 1224</span>
            </div>
            <div>▶ 再生中の動画 ／ 残り3本 ／ 今送ると約12分後(21:30頃)</div>
          </div>
          <Text type="secondary">
            画面は見本です。YouTubeの動画ページで、タイトルの下に出ます。
          </Text>
        </div>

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
            description="準備はできています。YouTubeで動画を開いてみてください。"
          />
        )}

        <Step number={1} title="Tampermonkeyを入れる" done={!!version}>
          <Space direction="vertical" size="middle">
            <Text>
              Tampermonkeyは、Webページに機能を足せるブラウザの拡張機能です。使っているブラウザを選んで、ストアから追加してください。
            </Text>
            <Radio.Group
              value={browser}
              onChange={(e) => setBrowser(e.target.value)}
              optionType="button"
              options={(Object.keys(BROWSERS) as Browser[]).map((b) => ({
                label: BROWSERS[b].label,
                value: b
              }))}
            />
            <ExternalButton href={BROWSERS[browser].store} primary={!version}>
              {BROWSERS[browser].label}用のストアを開く
            </ExternalButton>
          </Space>
        </Step>

        <Step number={2} title="スクリプトの実行を許可する" done={!!version}>
          <Permission browser={browser} />
        </Step>

        <Step number={3} title="スクリプトを入れる" done={!!version}>
          <Space direction="vertical" size="middle">
            <Text>
              下のボタンを押すとTampermonkeyの画面が開くので、「インストール」を押してください。
            </Text>
            <ExternalButton href={SCRIPT_URL} primary={!version}>
              スクリプトを入れる
            </ExternalButton>
            <Text type="secondary">
              文字だけのページが開いたときは、1のTampermonkeyがまだ入っていません。新しい版が出ると自動で更新されます。
            </Text>
          </Space>
        </Step>

        <Step number={4} title="確認して、送ってみる" done={!!version}>
          <Space direction="vertical" size="middle">
            {!version && (
              <Space wrap>
                <Button size="large" onClick={() => window.location.reload()}>
                  入ったか確認する
                </Button>
                <Text type="secondary">
                  ページを読み直し、入っていれば上に「スクリプトは入っています」と出ます。
                </Text>
              </Space>
            )}
            <ol className={listCss}>
              <li>YouTubeで動画を開く（開いていたページは読み直す）</li>
              <li>
                タイトルの下の「⚙
                部屋」が、送りたい部屋の番号になっているか見る。違うときは押して変える
              </li>
              <li>「➤ 部屋に送る」を押す</li>
            </ol>
            <Text type="secondary">
              部屋の番号は、何もしなければその日の日付です（12月24日なら1224、1月5日なら105）。朝9時に切り替わります。
            </Text>
            <ExternalButton href="https://www.youtube.com/" primary={!!version}>
              YouTubeを開く
            </ExternalButton>
          </Space>
        </Step>

        <Card title="こんなこともできます">
          <ul className={listCss}>
            <li>
              検索結果や関連動画のサムネイルにある「➤
              部屋へ」で、動画を開かずに送る
            </li>
            <li>「詳細 ▼」で、タイトルや、流す範囲（開始・終了）を決める</li>
            <li>
              「URLを隠す」で、部屋の一覧に動画のURLを出さずに送る（タイトルは見えます）
            </li>
            <li>
              部屋のページから、自分が送った動画を消す（同じブラウザで開いたとき）
            </li>
          </ul>
        </Card>

        <Card title="ボタンが出ないとき">
          <ul className={listCss}>
            <li>YouTubeのページを読み直す</li>
            {browser !== 'firefox' && (
              <li>
                2の「ユーザー スクリプトを許可する」がオンになっているか見る
              </li>
            )}
            <li>
              Tampermonkeyのアイコンを押し、「YouTube →
              部屋に送る」がオンになっているか見る
            </li>
          </ul>
        </Card>

        <a href={README_URL} target="_blank" rel="noopener noreferrer">
          くわしい説明とソースコード（GitHub）
        </a>
      </div>
    </Content>
  );
};

export default Guide;
