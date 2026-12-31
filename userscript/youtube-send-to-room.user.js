// ==UserScript==
// @name         YouTube → 部屋に送る (lntk.info/ytl)
// @namespace    https://lntk.info/ytl/
// @homepageURL  https://github.com/LNTakeshi/youtube-list-api/tree/master/userscript
// @updateURL    https://raw.githubusercontent.com/LNTakeshi/youtube-list-api/master/userscript/youtube-send-to-room.user.js
// @downloadURL  https://raw.githubusercontent.com/LNTakeshi/youtube-list-api/master/userscript/youtube-send-to-room.user.js
// @version      1.7.1
// @description  YouTubeの検索結果・動画ページから、lntk.info の部屋へ1押しで動画を送る
// @match        https://www.youtube.com/*
// @match        https://lntk.info/ytl/*
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addStyle
// @grant        GM_registerMenuCommand
// @connect      lntk.info
// @noframes
// @run-at       document-start
// ==/UserScript==

(function () {
  'use strict';

  const DAY_START_HOUR = 9; // 日本時間でこの時刻までは前日の部屋に送る(深夜に日付を跨いでも同じ部屋を使うため)
  const ROOM_ID_TTL = 12 * 60 * 60 * 1000; // 指定した部屋IDは、指定か最後の送信からこの時間で消す
  const DEFAULT_NAME = '';
  const SHORT_SECONDS = 30; // この長さ以下の動画は、自分が続けて入れても確認しない
  const STATUS_INTERVAL = 30 * 1000; // 部屋の状況を読み直す間隔(部屋ページと同じ)
  const NAME_MAX = 20; // サーバーの上限(send.go)。超えると送信がエラーになる
  const CLIP_SAFE_SECONDS = 5 * 60; // 途中から切り出すとき、この長さまでなら音ズレの心配がない(再生アプリは約5分以上だと再エンコードせずに切り出す)
  const TITLE_MAX = 90; // サーバーの上限は100文字。先頭に付ける[HIDDEN]の分を空けておく
  const API = 'https://lntk.info/youtube-list/api/youtubelist/';

  // ---- 部屋ページ側: uuidを揃える(同じuuidなら、送った動画を部屋ページから削除できる) ----
  // スクリプト側のuuidを正とし、部屋ページのcookieに書き込む。
  // 部屋ページが最初のgetListを送る前に書く必要があるため、document-startで動かしている。
  if (location.hostname === 'lntk.info') {
    document.documentElement.dataset.ytlScript = GM_info.script.version; // 紹介ページが、インストール済みかを見分けるための印
    const readCookie = () => {
      const m = document.cookie.match(/(?:^|;\s*)uuid=([^;]+)/);
      return m ? decodeURIComponent(m[1]) : '';
    };
    const writeCookie = (uuid) => {
      const value = `uuid=${encodeURIComponent(uuid)}; max-age=${30 * 24 * 60 * 60}`;
      // 部屋ページ(react-cookie)はpathを指定せずに保存するので、/ytl/room/<部屋ID> では path=/ytl/room になる
      document.cookie = `${value}; path=/ytl/room`;
      // URLの形が違って別のpathに古いcookieがある場合に備え、今のページの既定pathにも書く
      if (readCookie() !== uuid) document.cookie = value;
    };
    const sync = () => {
      const saved = GM_getValue('uuid', '');
      const cookie = readCookie();
      if (saved) {
        if (cookie !== saved) writeCookie(saved);
      } else if (cookie) {
        GM_setValue('uuid', cookie); // YouTube側でまだ送っていなければ、部屋ページのuuidを使う
      }
      const name = localStorage.getItem('name');
      if (name && name !== 'undefined' && !GM_getValue('name', DEFAULT_NAME)) GM_setValue('name', name);
    };
    sync();
    // スクリプト側にuuidが無い場合、部屋ページがgetList後にcookieを付けるのを待って取り込む
    setInterval(sync, 5000);
    return;
  }

  // ---- ここからYouTube側。document-startで起動するため、DOMの準備を待つ ----
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', main, { once: true });
  } else {
    main();
  }

  function main() {

  // ---- 設定 ----
  // 日付の部屋ID(1月5日なら0105、12月24日なら1224)。PCの時間帯によらず日本時間で決める
  function dateRoomId() {
    const d = new Date(Date.now() + (9 - DAY_START_HOUR) * 60 * 60 * 1000);
    return `${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
  }

  // ⚙で指定された部屋ID。未指定・期限切れなら空(期限を持たない1.2.0以前の設定も期限切れとして扱う)
  function getCustomRoomId() {
    const id = GM_getValue('roomId', '');
    if (id && Date.now() >= GM_getValue('roomIdExpiresAt', 0)) {
      setCustomRoomId('');
      return '';
    }
    return id;
  }

  function setCustomRoomId(id) {
    GM_setValue('roomIdExpiresAt', id ? Date.now() + ROOM_ID_TTL : 0);
    GM_setValue('roomId', id);
  }

  const getRoomId = () => getCustomRoomId() || dateRoomId();
  const getName = () => GM_getValue('name', DEFAULT_NAME).slice(0, NAME_MAX); // 以前の版や部屋ページの長い名前が残っている場合がある

  // ---- 共通 ----
  // YouTubeはTrusted TypesでinnerHTMLを禁止しているため、要素は必ずこれで組み立てる
  function el(tag, props = {}, ...children) {
    const e = document.createElement(tag);
    Object.assign(e, props);
    e.append(...children);
    return e;
  }

  function videoIdFromUrl(href) {
    if (!href) return null;
    const u = new URL(href, location.origin);
    const id = u.pathname === '/watch' ? u.searchParams.get('v') : (u.pathname.match(/^\/shorts\/([^/]+)/) || [])[1];
    return /^[\w-]{11}$/.test(id || '') ? id : null;
  }

  // "83" / "1:23" / "1:02:03" → 秒。空欄はnull、読めないものは例外
  function parseTime(text, label) {
    const s = text.normalize('NFKC').trim();
    if (!s) return null;
    if (!/^\d+(:[0-5]?\d){0,2}$/.test(s)) throw new Error(`${label}は「1:23」のように入力してください`);
    const sec = s.split(':').reduce((a, v) => a * 60 + Number(v), 0);
    if (sec >= 86400) throw new Error(`${label}は24時間未満にしてください`);
    return sec;
  }

  const pad = (n) => String(n).padStart(2, '0');
  const toHms = (sec) => `${pad(Math.floor(sec / 3600))}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}`;
  const toShort = (sec) => (sec >= 3600 ? toHms(sec) : `${Math.floor(sec / 60)}:${pad(sec % 60)}`);

  // 途中から長く切り出すと音がズレることがあるので、そのときの注意文を返す。durationは動画の長さ(秒)で、不明ならnull
  function clipWarning(startText, endText, duration) {
    let start;
    let end;
    try {
      start = parseTime(startText, '');
      end = parseTime(endText, '');
    } catch (_) {
      return ''; // 入力の途中
    }
    if (!start || (end !== null && end <= start)) return '';
    const to = Math.min(end === null ? Infinity : end, duration || Infinity); // 終了が動画より後なら、動画の最後まで
    if (to - start <= CLIP_SAFE_SECONDS) return '';
    const condition = to === Infinity ? '途中から流す長さが5分を超えると' : '途中から5分を超えて流すと';
    return `⚠ ${condition}、音がズレることがあります。終了を ${toShort(start + CLIP_SAFE_SECONDS)} までにすると防げます`;
  }

  // 入力中の文字がYouTubeのショートカットとして扱われるのを防ぐ
  function isolateKeys(root) {
    for (const type of ['keydown', 'keyup', 'keypress']) root.addEventListener(type, (e) => e.stopPropagation());
  }

  let toastTimer;
  function toast(message, isError) {
    let t = document.getElementById('ytl-toast');
    if (!t) t = el('div', { id: 'ytl-toast' });
    (document.querySelector('.ytl-dialog[open]') || document.body).append(t); // ダイアログは最前面に出るため、その中に置く
    t.textContent = message;
    t.className = isError ? 'ytl-error' : '';
    t.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.style.display = 'none'), isError ? 7000 : 3000);
  }

  // ---- API ----
  function request(method, url, data, timeout = 20000) {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method,
        url,
        data,
        headers: data ? { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' } : {},
        timeout,
        onload: (r) => {
          let json = null;
          try { json = JSON.parse(r.responseText); } catch (_) { /* 本文なし・HTMLの場合 */ }
          if (r.status >= 200 && r.status < 300) resolve(json);
          else reject(new Error((json && json.error) || `サーバーエラー (${r.status})`));
        },
        onerror: () => reject(new Error('lntk.info に接続できませんでした')),
        ontimeout: () => reject(new Error('応答がありません。送信済みの可能性があるので部屋を確認してください')),
      });
    });
  }

  async function getUuid(roomId) {
    const saved = GM_getValue('uuid', '');
    if (saved) return saved;
    // 今の時刻を渡すと「前回から変化なし」とみなされ、動画がある部屋ではuuidが返らない
    const q = new URLSearchParams({ room_id: roomId, lastUpdateDate: new Date(0).toISOString() });
    const res = await request('GET', `${API}getList?${q}`);
    const uuid = res && res.privateInfo && res.privateInfo.uuid;
    if (!uuid) throw new Error('送信用IDを取得できませんでした');
    GM_setValue('uuid', uuid);
    return uuid;
  }

  // 同じ動画がもう入っていて、確認したほうがよければその情報を返す。
  // 「URLを隠す」で送られた動画は、サーバーがURLを伏せるので対象にならない
  async function findDuplicate({ roomId, uuid, videoId, start, end }) {
    let res;
    try {
      const q = new URLSearchParams({ room_id: roomId, uuid, lastUpdateDate: new Date(0).toISOString() });
      res = await request('GET', `${API}getList?${q}`, undefined, 5000);
    } catch (_) {
      return null; // お知らせのために送信を止めない
    }
    const list = ((res && res.data) || []).map((d, index) => ({ ...d, index })).filter((d) => !d.deleted);
    const from = start || 0;
    const to = end === null ? Infinity : end;
    const same = list.filter((d) => videoIdFromUrl(d.url) === videoId && from < d.end && d.start < to); // 範囲が重ならなければ別の動画とみなす
    const last = same[same.length - 1];
    if (!last) return null;

    const mine = last.removable && last.username === getName(); // 部屋の主は全員の分を削除できるので、名前も見る
    // 前の分が途中で切られていて、今回が最後までのときは、今回の長さが分からないので短いとはみなさない
    const length = end !== null ? end - from : last.isEndCut ? Infinity : last.end - from;
    const consecutive = list[list.length - 1] === last;
    if (mine && consecutive && length <= SHORT_SECONDS && last.end - last.start <= SHORT_SECONDS) return null;

    const { currentIndex, playing } = res.info;
    return {
      who: mine ? '自分' : last.username ? `${last.username}さん` : '名前なしの人',
      before: list.filter((d) => d.index > last.index).length + 1,
      state: last.index > currentIndex ? 'まだ再生前' : last.index === currentIndex && playing ? '再生中' : '再生済み',
    };
  }

  function confirmDuplicate({ who, before, state }) {
    return new Promise((resolve) => {
      let ok = false;
      const yes = el('button', {
        type: 'button', className: 'ytl-btn', textContent: 'それでも送る',
        onclick: () => { ok = true; dialog.close(); },
      });
      const no = el('button', { type: 'button', className: 'ytl-btn ytl-sub', textContent: 'やめる', onclick: () => dialog.close() });
      const dialog = openDialog('同じ動画が入っています',
        el('p', { textContent: `この動画は、${who}がもう入れています(${before}本前・${state})。` }),
        el('p', { textContent: '本当にもう一度入れますか？' }),
        el('div', { className: 'ytl-row' }, yes, no));
      dialog.addEventListener('close', () => resolve(ok));
    });
  }

  // 送った部屋IDを返す。重複の確認で「やめる」を選んだらnull
  async function send({ videoId, title = '', start = null, end = null, hidden = false }) {
    const roomId = getRoomId();
    if (end !== null && end <= (start || 0)) throw new Error('終了位置は開始位置より後にしてください');
    const uuid = await getUuid(roomId);
    if (GM_getValue('dupCheck', true)) {
      const dup = await findDuplicate({ roomId, uuid, videoId, start, end });
      if (dup && !(await confirmDuplicate(dup))) return null;
    }
    const body = new URLSearchParams({
      username: getName(),
      start: toHms(start || 0),
      end: toHms(end || 0), // 00:00:00 = 終了位置の指定なし
      title: (hidden ? '[HIDDEN]' : '') + title.trim(), // 部屋ページの「URLを隠す」と同じ印。一覧のURLをサーバーが伏せる
      url: `https://www.youtube.com/watch?v=${videoId}`,
      uuid,
      room_id: roomId,
    });
    await request('POST', `${API}send`, body.toString());
    if (GM_getValue('roomId', '') === roomId) setCustomRoomId(roomId); // 使っている間は期限を延ばす
    return roomId;
  }

  // 送信中は無効化し、完了後もしばらく「送信済み」にして連打を防ぐ
  async function sendWithButton(button, getParams) {
    if (button.disabled) return false;
    const label = button.textContent;
    button.disabled = true;
    try {
      const params = getParams();
      button.textContent = '送信中…';
      const roomId = await send(params);
      if (!roomId) {
        button.textContent = label;
        button.disabled = false;
        return false;
      }
      refreshStatus();
      button.textContent = '✓ 送信済み';
      toast(`部屋 ${roomId} に${params.hidden ? 'URLを隠して' : ''}送りました`);
      setTimeout(() => { button.textContent = label; button.disabled = false; }, 3000);
      return true;
    } catch (e) {
      button.textContent = label;
      button.disabled = false;
      toast(e.message, true);
      return false;
    }
  }

  // ---- 入力フォーム(動画ページのバーと、一覧の「✎」で共用) ----
  // inBar: 動画ページのバー用。入力欄を折りたためるようにし、「今」ボタンを付ける
  function buildForm({ getVideoId, getDuration, inBar, onSent }) {
    const title = el('input', { type: 'text', className: 'ytl-title', placeholder: 'タイトル(空欄なら自動)', maxLength: TITLE_MAX });
    const start = el('input', { type: 'text', className: 'ytl-time', placeholder: '最初' });
    const end = el('input', { type: 'text', className: 'ytl-time', placeholder: '最後' });
    const hide = el('button', {
      type: 'button', className: 'ytl-btn ytl-sub ytl-hide', title: '部屋の一覧でURLを見えなくする(タイトルは表示されます)',
      onclick: () => setHidden(!isHidden()),
    });
    const isHidden = () => hide.getAttribute('aria-pressed') === 'true';
    function setHidden(on) {
      hide.setAttribute('aria-pressed', String(on));
      hide.textContent = on ? '✓ URLを隠す' : 'URLを隠す';
    }

    const fields = el('div', { className: 'ytl-fields' });
    const toggle = el('button', {
      type: 'button', className: 'ytl-btn ytl-sub', title: 'タイトル・開始終了位置の入力欄を開閉する',
      onclick: () => {
        setOpen(fields.hidden);
        GM_setValue('formOpen', !fields.hidden);
      },
    });
    function setOpen(open) {
      fields.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      updateToggle();
    }
    // 畳んだまま入力が残っているのに気づけるよう、印を付ける
    function updateToggle() {
      const filled = [title, start, end].some((input) => input.value.trim());
      toggle.textContent = fields.hidden ? `詳細${filled ? ' ●' : ''} ▼` : '詳細 ▲';
    }

    // 折りたたんでいても気づけるよう、入力欄の外に出す
    const warning = el('div', { className: 'ytl-warning', hidden: true });
    function updateWarning() {
      const text = clipWarning(start.value, end.value, getDuration());
      if (warning.textContent !== text) warning.textContent = text;
      warning.hidden = !text;
    }
    for (const input of [start, end]) input.addEventListener('input', updateWarning);

    const clear = () => {
      title.value = start.value = end.value = '';
      setHidden(false);
      updateToggle();
      updateWarning();
    };
    setOpen(!inBar || GM_getValue('formOpen', false));
    clear();

    const nowButton = (input) => el('button', {
      type: 'button', className: 'ytl-btn ytl-sub', textContent: '今', title: '現在の再生位置を入れる',
      onclick: () => {
        const player = document.querySelector('#movie_player');
        const video = player && player.querySelector('video');
        if (!video) return toast('再生位置を取得できませんでした', true);
        if (player.classList.contains('ad-showing')) return toast('広告の再生中は取得できません', true);
        input.value = toShort(Math.floor(video.currentTime));
        updateWarning();
      },
    });

    const submit = el('button', {
      type: 'button', className: 'ytl-btn', textContent: '➤ 部屋に送る',
      onclick: async () => {
        const id = getVideoId();
        const ok = await sendWithButton(submit, () => {
          if (!id) throw new Error('動画を特定できませんでした');
          return { videoId: id, title: title.value, start: parseTime(start.value, '開始位置'), end: parseTime(end.value, '終了位置'), hidden: isHidden() };
        });
        if (!ok) {
          if (start.value || end.value) setOpen(true); // 時間の入力が原因かもしれないので、畳んでいたら見せる
          return;
        }
        if (getVideoId() === id) clear(); // 送信中に別の動画へ移っていたら、その入力は残す
        if (onSent) onSent();
      },
    });

    const timeField = (label, input) => el('span', { className: 'ytl-field' }, label, input, ...(inBar ? [nowButton(input)] : []));
    fields.append(title, timeField('開始', start), timeField('終了', end));
    const actions = el('div', { className: 'ytl-actions' }, submit, hide, ...(inBar ? [toggle] : []));
    // バーでは、入力欄を開閉してもボタンの位置が動かないよう、ボタンを上に置く
    const root = el('div', { className: 'ytl-form' }, ...(inBar ? [actions, fields, warning] : [fields, warning, actions]));
    return { root, actions, clear, updateWarning };
  }

  // ---- ダイアログ ----
  function openDialog(heading, ...content) {
    const dialog = el('dialog', { className: 'ytl-dialog' });
    dialog.append(el('h2', { textContent: heading }), ...content);
    isolateKeys(dialog);
    dialog.addEventListener('close', () => {
      const t = dialog.querySelector('#ytl-toast');
      if (t) document.body.append(t);
      dialog.remove();
    });
    // 枠の外(背景)を押して離したときだけ閉じる。
    // 入力欄の文字を選択するドラッグが枠の外で終わっても閉じないよう、押し始めの位置も見る
    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
    };
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => { pressedOutside = isOutside(e); });
    dialog.addEventListener('click', (e) => {
      if (pressedOutside && isOutside(e)) dialog.close();
      pressedOutside = false;
    });
    document.body.append(dialog);
    dialog.showModal();
    return dialog;
  }

  const cancelButton = () => el('button', {
    type: 'button', className: 'ytl-btn ytl-sub', textContent: '閉じる',
    onclick: (e) => e.target.closest('dialog').close(),
  });

  function openSettings() {
    const room = el('input', { type: 'text', value: getCustomRoomId(), inputMode: 'numeric', placeholder: `空欄なら日付(今は ${dateRoomId()})` });
    const name = el('input', { type: 'text', value: getName(), maxLength: NAME_MAX, placeholder: '空欄可' });
    const dupCheck = el('input', { type: 'checkbox', checked: GM_getValue('dupCheck', true) });
    const save = el('button', {
      type: 'button', className: 'ytl-btn', textContent: '保存',
      onclick: () => {
        const id = room.value.normalize('NFKC').trim();
        if (!/^\d*$/.test(id)) return toast('部屋IDは数字で入力してください', true);
        setCustomRoomId(id);
        GM_setValue('name', name.value.trim());
        GM_setValue('dupCheck', dupCheck.checked);
        dialog.close();
        updateRoomLabel();
        toast(`保存しました(部屋 ${getRoomId()})`);
      },
    });
    const dialog = openDialog('部屋に送る: 設定',
      el('label', {}, '部屋ID', room),
      el('p', { textContent: '指定した部屋IDは、最後に送ってから12時間で消え、日付の部屋に戻ります。日付は朝9時に切り替わります。' }),
      el('label', {}, '名前', name),
      el('label', { className: 'ytl-check' }, dupCheck, '同じ動画がもう入っていたら、送る前に確認する'),
      el('div', { className: 'ytl-row' }, save, cancelButton()));
  }

  function openDetail(videoId, videoTitle, duration) {
    const form = buildForm({ getVideoId: () => videoId, getDuration: () => duration, inBar: false, onSent: () => dialog.close() });
    const dialog = openDialog('部屋に送る', el('p', { textContent: videoTitle }), form.root,
      el('div', { className: 'ytl-row' }, cancelButton()));
  }

  // ---- 一覧(検索結果・ホーム・関連動画など)のボタン ----
  const CARD = [
    'ytd-video-renderer', 'yt-lockup-view-model', 'ytm-shorts-lockup-view-model', 'ytd-rich-grid-media',
    'ytd-compact-video-renderer', 'ytd-grid-video-renderer', 'ytd-playlist-video-renderer',
  ].join(',');

  // YouTubeはカード要素を別の動画に使い回すため、動画IDは保存せず毎回リンクから読む
  function cardVideoId(card) {
    const a = card.querySelector('a[href*="/watch?v="], a[href*="/shorts/"]');
    if (!a) return null;
    const q = new URL(a.href).searchParams;
    if (card.matches('yt-lockup-view-model') && q.has('list') && !q.has('index')) return null; // 再生リスト・ミックス
    return videoIdFromUrl(a.href);
  }

  function cardTitle(card) {
    const t = card.querySelector('#video-title, h3');
    return t ? t.textContent.trim() : '';
  }

  // サムネイルに出ている動画の長さ(秒)。配信中などで読めなければnull
  function cardDuration(card) {
    for (const e of card.querySelectorAll('badge-shape, ytd-thumbnail-overlay-time-status-renderer #text')) {
      const text = e.textContent.trim();
      if (/^\d+(:\d{2}){1,2}$/.test(text)) return parseTime(text, '');
    }
    return null;
  }

  function buildCardButtons(card) {
    const quick = el('button', {
      type: 'button', className: 'ytl-btn', textContent: '➤ 部屋へ', title: 'そのまま部屋に送る',
      onclick: () => {
        const videoId = cardVideoId(card);
        if (videoId) sendWithButton(quick, () => ({ videoId }));
      },
    });
    const detail = el('button', {
      type: 'button', className: 'ytl-btn ytl-sub', textContent: '✎', title: 'タイトル・開始終了位置を指定して送る',
      onclick: () => {
        const videoId = cardVideoId(card);
        if (videoId) openDetail(videoId, cardTitle(card), cardDuration(card));
      },
    });
    const box = el('div', { className: 'ytl-card' }, quick, detail);
    // カード自体のクリック(動画への移動)を起こさない
    for (const type of ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart']) {
      box.addEventListener(type, (e) => {
        e.stopPropagation();
        if (type === 'click') e.preventDefault();
      });
    }
    return box;
  }

  function scanCards() {
    for (const card of document.querySelectorAll(CARD)) {
      if (card.parentElement && card.parentElement.closest(CARD)) continue;
      let box = card.querySelector(':scope > .ytl-card');
      const visible = !!cardVideoId(card);
      if (!box) {
        if (!visible) continue;
        box = buildCardButtons(card);
        card.classList.add('ytl-host');
        card.append(box);
      }
      box.hidden = !visible;
    }
  }

  // ---- 動画ページのバー ----
  const currentVideoId = () => videoIdFromUrl(location.href);
  // 広告の再生中は広告の長さになるので使わない
  function currentDuration() {
    const player = document.querySelector('#movie_player');
    const video = player && !player.classList.contains('ad-showing') && player.querySelector('video');
    return video && Number.isFinite(video.duration) ? Math.floor(video.duration) : null;
  }
  const form = buildForm({ getVideoId: currentVideoId, getDuration: currentDuration, inBar: true });
  const settingsButton = el('button', { type: 'button', className: 'ytl-btn ytl-sub', title: '部屋ID・名前の設定', onclick: openSettings });
  form.actions.append(settingsButton);
  // 送り先は自動で変わるので、常に見えるようにしておく
  function updateRoomLabel() {
    const label = `⚙ 部屋 ${getRoomId()}`;
    if (settingsButton.textContent !== label) settingsButton.textContent = label;
  }
  // ---- 部屋の状況(再生中の動画・残り本数・待ち時間) ----
  // getListは部屋がないと作ってしまい、見ただけの人が部屋の主になるので、専用のgetStatusを使う
  const statusLine = el('div', { className: 'ytl-status', hidden: true });
  form.root.append(statusLine);
  let statusAt = 0;
  let statusRoomId = '';
  async function refreshStatus() {
    const roomId = getRoomId();
    if (roomId !== statusRoomId) statusLine.hidden = true; // 前の部屋の状況を残さない
    statusAt = Date.now();
    statusRoomId = roomId;
    let text = '';
    try {
      text = statusText(await request('GET', `${API}getStatus?${new URLSearchParams({ room_id: roomId })}`));
    } catch (_) { /* 読めないときは何も出さない */ }
    if (roomId !== statusRoomId) return; // 待っている間に部屋が変わった
    statusLine.textContent = text;
    statusLine.hidden = !text;
  }

  function statusText(s) {
    if (!s) return '';
    if (!s.exists || (s.currentIndex < 0 && !s.waitingCount)) return 'まだ動画は入っていません';
    const min = Math.round(s.waitSeconds / 60);
    if (s.currentIndex < 0) return `再生待ち ${s.waitingCount}本(合計 約${min}分)`;
    const at = new Date(Date.now() + s.waitSeconds * 1000);
    const wait = s.waitSeconds < 30 ? '今送るとすぐ再生' : `今送ると約${min}分後(${at.getHours()}:${pad(at.getMinutes())}頃)`;
    return [...(s.playing ? [`▶ ${s.currentTitle}`] : []), `残り${s.waitingCount}本`, wait].join(' ／ ');
  }

  const bar = el('div', { id: 'ytl-bar' }, form.root);
  isolateKeys(bar);
  let barVideoId = null;

  function placeBar() {
    const id = currentVideoId();
    if (id !== barVideoId) {
      barVideoId = id;
      form.clear();
    }
    if (!id) return bar.remove();
    if (location.pathname.startsWith('/shorts/')) {
      bar.className = 'ytl-float';
      if (bar.parentElement !== document.body) document.body.append(bar);
      return;
    }
    const row = document.querySelector('ytd-watch-metadata #above-the-fold > #top-row');
    if (!row) return;
    bar.className = '';
    if (bar.previousElementSibling !== row) row.after(bar);
  }

  GM_addStyle(`
    .ytl-host { position: relative !important; }
    .ytl-card { position: absolute; right: 4px; bottom: 4px; z-index: 50; display: flex; gap: 4px; }
    .ytl-card[hidden] { display: none; }
    .ytl-btn { font: 500 13px/1 Roboto, "Yu Gothic UI", sans-serif; height: 32px; padding: 0 12px; border: 0; border-radius: 16px;
      background: #1668dc; color: #fff; cursor: pointer; white-space: nowrap; }
    .ytl-btn:hover { background: #3c89e8; }
    .ytl-btn:disabled { background: #49622f; cursor: default; }
    .ytl-sub { background: #555; padding: 0 10px; }
    .ytl-sub:hover { background: #777; }
    .ytl-hide[aria-pressed="true"] { background: #b45309; }
    .ytl-hide[aria-pressed="true"]:hover { background: #d97706; }
    #ytl-bar { margin: 10px 0; font-size: 13px; color: var(--yt-spec-text-primary, #888); }
    #ytl-bar.ytl-float { position: fixed; left: 16px; bottom: 16px; z-index: 2000; width: 300px; margin: 0; padding: 10px;
      border-radius: 12px; background: #212121; color: #fff; }
    .ytl-form { display: flex; flex-direction: column; gap: 8px; }
    .ytl-fields, .ytl-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .ytl-fields[hidden] { display: none; }
    .ytl-field { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
    #ytl-bar input, .ytl-dialog input { box-sizing: border-box; height: 32px; padding: 0 8px; border: 1px solid #777; border-radius: 6px;
      background: #fff; color: #111; font-size: 13px; }
    .ytl-title { flex: 1 1 180px; min-width: 120px; }
    .ytl-time { width: 72px; }
    .ytl-dialog { width: min(440px, 90vw); box-sizing: border-box; margin: auto; padding: 20px; border: 0; border-radius: 12px;
      background: #212121; color: #fff; font-size: 14px; }
    .ytl-dialog::backdrop { background: rgba(0, 0, 0, .6); }
    .ytl-dialog h2 { margin: 0 0 12px; font-size: 18px; }
    .ytl-dialog p { margin: 0 0 12px; }
    .ytl-dialog label { display: flex; flex-direction: column; gap: 4px; margin-bottom: 12px; }
    .ytl-row { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; }
    .ytl-dialog label.ytl-check { flex-direction: row; align-items: center; gap: 8px; }
    .ytl-dialog .ytl-check input { width: 16px; height: 16px; margin: 0; }
    .ytl-warning { line-height: 1.5; padding: 6px 10px; border-radius: 6px; background: #7c4a03; color: #fff; }
    .ytl-warning[hidden] { display: none; }
    .ytl-status { line-height: 1.5; overflow-wrap: anywhere; }
    .ytl-status[hidden] { display: none; }
    #ytl-toast { display: none; position: fixed; left: 50%; top: 72px; transform: translateX(-50%); z-index: 9999; padding: 12px 20px;
      border-radius: 8px; background: #2b6b1f; color: #fff; font-size: 15px; }
    #ytl-toast.ytl-error { background: #a8202a; }
  `);

  GM_registerMenuCommand('部屋ID・名前の設定', openSettings);

  const tick = () => {
    if (document.hidden) return;
    updateRoomLabel();
    placeBar();
    form.updateWarning(); // 動画の長さは、広告が終わるまで分からないことがある
    if (bar.isConnected && (Date.now() - statusAt >= STATUS_INTERVAL || getRoomId() !== statusRoomId)) refreshStatus();
    scanCards();
  };
  tick();
  setInterval(tick, 1000);
  } // main
})();
