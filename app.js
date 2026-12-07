/* ===== 痩せよう - app.js =====
 * ブラウザだけで完結するダイエット＆筋トレ記録アプリ
 * データはすべて localStorage に保存（キー: yaseyou-data-v1）
 */
'use strict';

(() => {
  // ====================================================================
  // 定数
  // ====================================================================
  const STORAGE_KEY = 'yaseyou-data-v1';
  const PARTS = ['胸', '背中', '脚', '肩', '腕', '腹', '有酸素'];
  const PART_COLORS = {
    胸: '#ef4444', 背中: '#3b82f6', 脚: '#22c55e', 肩: '#f59e0b', 腕: '#a855f7', 腹: '#06b6d4', 有酸素: '#ec4899',
  };
  const REASONS = ['寝不足', 'ストレス', '暇', '付き合い', 'その他'];
  const MEALS = {
    good: { sym: '◎', label: '節制' },
    normal: { sym: '○', label: '普通' },
    bad: { sym: '×', label: '食べすぎ' },
  };
  const DEFAULT_RULES = ['21時以降は食べない', '甘い飲み物を飲まない', '間食なし'];
  const TYPE_LABEL = { weight: '重量×回数', body: '自重×回数', time: '時間' };
  // [部位, 種目名, 記録タイプ, 時間単位]
  const DEFAULT_EXERCISES = [
    ['胸', 'ベンチプレス', 'weight'], ['胸', 'ダンベルプレス', 'weight'], ['胸', '腕立て伏せ', 'body'],
    ['背中', 'デッドリフト', 'weight'], ['背中', 'ラットプルダウン', 'weight'], ['背中', '懸垂', 'body'],
    ['脚', 'スクワット', 'weight'], ['脚', 'レッグプレス', 'weight'], ['脚', '自重スクワット', 'body'], ['脚', 'ランジ', 'body'],
    ['肩', 'ショルダープレス', 'weight'], ['肩', 'サイドレイズ', 'weight'], ['肩', 'パイクプッシュアップ', 'body'],
    ['腕', 'アームカール', 'weight'], ['腕', 'トライセプスエクステンション', 'weight'], ['腕', 'ディップス', 'body'],
    ['腹', 'クランチ', 'body'], ['腹', 'レッグレイズ', 'body'], ['腹', 'プランク', 'time', 'sec'],
    ['有酸素', 'ランニング', 'time', 'min'], ['有酸素', 'ウォーキング', 'time', 'min'], ['有酸素', 'エアロバイク', 'time', 'min'],
  ];

  // ====================================================================
  // ユーティリティ
  // ====================================================================
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const today = () => ymd(new Date());
  const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return ymd(d); };
  const diffDays = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 86400000); // b - a
  const WD = ['日', '月', '火', '水', '木', '金', '土'];
  const fmtMD = (s) => { const d = parseDate(s); return `${d.getMonth() + 1}/${d.getDate()}`; };
  const fmtMDW = (s) => { const d = parseDate(s); return `${d.getMonth() + 1}/${d.getDate()}(${WD[d.getDay()]})`; };
  const weekStart = (s) => { const d = parseDate(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); }; // 月曜始まり
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
  const fmtN = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toString();
  const uid = () => 'ex' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // ====================================================================
  // 状態・保存
  // ====================================================================
  function defaultExercises() {
    return DEFAULT_EXERCISES.map((e, i) => ({ id: 'ex' + (i + 1), part: e[0], name: e[1], type: e[2], unit: e[3] || 'sec' }));
  }
  function defaultState() {
    return {
      version: 1,
      settings: {
        goalWeight: null, goalDate: '', startWeight: null, weeklyGoal: 3,
        rules: DEFAULT_RULES.slice(), autoTimer: true, timerSec: 90,
      },
      days: {},      // { 'YYYY-MM-DD': { weight, meal, rules:[b,b,b], reasons:[] } }
      workouts: {},  // { 'YYYY-MM-DD': { memo, entries:[{ exId, sets:[{w,r,t,done}] }] } }
      exercises: defaultExercises(),
    };
  }
  function normalize(s) {
    const d = defaultState();
    if (!s || typeof s !== 'object') return d;
    s.settings = Object.assign({}, d.settings, s.settings || {});
    if (!Array.isArray(s.settings.rules) || s.settings.rules.length !== 3) s.settings.rules = d.settings.rules;
    s.days = s.days && typeof s.days === 'object' ? s.days : {};
    Object.values(s.days).forEach((day) => {
      if (!Array.isArray(day.rules)) day.rules = [false, false, false];
      if (!Array.isArray(day.reasons)) day.reasons = [];
      if (day.weight === undefined) day.weight = null;
    });
    s.workouts = s.workouts && typeof s.workouts === 'object' ? s.workouts : {};
    Object.values(s.workouts).forEach((w) => {
      if (!Array.isArray(w.entries)) w.entries = [];
      if (typeof w.memo !== 'string') w.memo = '';
    });
    if (!Array.isArray(s.exercises) || !s.exercises.length) s.exercises = d.exercises;
    s.version = 1;
    return s;
  }
  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return normalize(JSON.parse(raw));
    } catch (e) { console.error('load error', e); }
    return defaultState();
  }
  let state = load();
  let saveTimerId = null;
  function save() {
    clearTimeout(saveTimerId); saveTimerId = null;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch (e) { console.error(e); toast('保存に失敗しました（容量不足の可能性）', 'error'); }
  }
  function saveSoon() { clearTimeout(saveTimerId); saveTimerId = setTimeout(save, 300); }
  window.addEventListener('pagehide', () => { if (saveTimerId) save(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && saveTimerId) save(); });

  // 画面状態（保存しない）
  const view = {
    tab: 'today',
    todayDate: today(),
    woDate: today(),
    addPart: '胸',
    wRange: '30',
    growthEx: null,
    calMonth: today().slice(0, 7),
    calSel: null,
    logLimit: 20,
  };

  // ====================================================================
  // データヘルパ
  // ====================================================================
  const exById = (id) => state.exercises.find((e) => e.id === id);
  const unitLabel = (ex) => (ex.unit === 'min' ? '分' : '秒');

  function getDay(date, create) {
    let d = state.days[date];
    if (!d && create) d = state.days[date] = { weight: null, meal: null, rules: [false, false, false], reasons: [] };
    return d;
  }
  function cleanupDay(date) {
    const d = state.days[date];
    if (d && d.weight == null && !d.meal && !d.rules.some(Boolean) && !d.reasons.length) delete state.days[date];
  }
  function getWorkout(date, create) {
    let w = state.workouts[date];
    if (!w && create) w = state.workouts[date] = { memo: '', entries: [] };
    return w;
  }
  function cleanupWorkout(date) {
    const w = state.workouts[date];
    if (w && !w.entries.length && !w.memo.trim()) delete state.workouts[date];
  }
  function validSet(ex, s) {
    if (!ex || !s) return false;
    if (ex.type === 'weight') return num(s.w) > 0 && num(s.r) > 0;
    if (ex.type === 'body') return num(s.r) > 0;
    return num(s.t) > 0;
  }
  function workoutHasData(w) {
    return !!w && w.entries.some((en) => { const ex = exById(en.exId); return ex && en.sets.some((s) => validSet(ex, s)); });
  }
  function workoutParts(w) {
    const set = new Set();
    if (!w) return [];
    w.entries.forEach((en) => { const ex = exById(en.exId); if (ex && en.sets.some((s) => validSet(ex, s))) set.add(ex.part); });
    return PARTS.filter((p) => set.has(p));
  }
  function fmtSet(ex, s) {
    if (ex.type === 'weight') return `${fmtN(num(s.w), 2)}kg×${num(s.r)}`;
    if (ex.type === 'body') return `${num(s.r)}回`;
    return `${fmtN(num(s.t), 1)}${unitLabel(ex)}`;
  }
  // 種目の履歴（有効セットのみ・日付昇順）
  function exHistory(exId) {
    const ex = exById(exId);
    const out = [];
    if (!ex) return out;
    Object.keys(state.workouts).sort().forEach((date) => {
      const sets = [];
      state.workouts[date].entries.forEach((en) => {
        if (en.exId === exId) en.sets.forEach((s) => { if (validSet(ex, s)) sets.push(s); });
      });
      if (sets.length) out.push({ date, sets });
    });
    return out;
  }
  function prevRecord(exId, date) {
    const h = exHistory(exId).filter((x) => x.date < date);
    return h.length ? h[h.length - 1] : null;
  }
  function bestBefore(exId, date) {
    const b = { has: false, w: 0, r: 0, vol: 0, t: 0 };
    exHistory(exId).forEach((x) => {
      if (x.date >= date) return;
      x.sets.forEach((s) => {
        b.has = true;
        b.w = Math.max(b.w, num(s.w));
        b.r = Math.max(b.r, num(s.r));
        b.vol = Math.max(b.vol, num(s.w) * num(s.r));
        b.t = Math.max(b.t, num(s.t));
      });
    });
    return b;
  }
  function prKinds(ex, s, best) {
    if (!best.has || !validSet(ex, s)) return [];
    const k = [];
    if (ex.type === 'weight') {
      if (num(s.w) > best.w) k.push('最大重量');
      if (num(s.r) > best.r) k.push('最大回数');
      if (num(s.w) * num(s.r) > best.vol) k.push('ボリューム');
    } else if (ex.type === 'body') {
      if (num(s.r) > best.r) k.push('最大回数');
    } else if (num(s.t) > best.t) k.push('最長時間');
    return k;
  }
  function lastWeightBefore(date) {
    const ds = Object.keys(state.days).filter((d) => d < date && state.days[d].weight != null).sort();
    if (!ds.length) return null;
    const d = ds[ds.length - 1];
    return { date: d, weight: state.days[d].weight };
  }
  function latestWeight() {
    const ds = Object.keys(state.days).filter((d) => d <= today() && state.days[d].weight != null).sort();
    if (!ds.length) return null;
    const d = ds[ds.length - 1];
    return { date: d, weight: state.days[d].weight };
  }
  function avgWeight(from, to) {
    let s = 0, c = 0;
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const day = state.days[d];
      if (day && day.weight != null) { s += day.weight; c++; }
    }
    return c ? s / c : null;
  }
  function partLastDates() {
    const last = {};
    const t = today();
    Object.keys(state.workouts).forEach((date) => {
      if (date > t) return;
      workoutParts(state.workouts[date]).forEach((p) => { if (!last[p] || last[p] < date) last[p] = date; });
    });
    return last;
  }
  const hasRecord = (date) => {
    const d = state.days[date];
    return !!(d && (d.weight != null || d.meal || d.rules.some(Boolean))) || workoutHasData(state.workouts[date]);
  };
  const allRulesDone = (date) => { const d = state.days[date]; return !!(d && d.rules.length === 3 && d.rules.every(Boolean)); };
  function streak(pred) {
    let d = today();
    if (!pred(d)) d = addDays(d, -1); // 今日まだ未記録なら昨日から数える
    let n = 0;
    while (pred(d) && n < 10000) { n++; d = addDays(d, -1); }
    return n;
  }
  function workoutCount(from, to) {
    return Object.keys(state.workouts).filter((d) => d >= from && d <= to && workoutHasData(state.workouts[d])).length;
  }

  // ====================================================================
  // トースト・フィードバック
  // ====================================================================
  let toastTimer = null;
  function toast(msg, type = '') {
    const el = $('#toast');
    el.textContent = msg;
    el.className = 'toast show ' + type;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = 'toast ' + type; }, type === 'pr' ? 2600 : 1800);
  }
  // confirm() の代わりのアプリ内ダイアログ（埋め込み環境では confirm が使えないため）
  function ask(msg, opts = {}) {
    const { ok = 'OK', cancel = 'キャンセル', danger = /削除|上書き|置き換え/.test(msg), extra = '' } = opts;
    return new Promise((resolve) => {
      const d = $('#dlg');
      $('#dlgMsg').textContent = msg;
      $('#dlgExtra').innerHTML = extra;
      const okB = $('#dlgOk'), cB = $('#dlgCancel');
      okB.textContent = ok;
      okB.className = 'btn ' + (danger ? 'danger-solid' : 'primary');
      cB.textContent = cancel;
      cB.style.display = cancel ? '' : 'none';
      d.classList.remove('hidden');
      const done = (v) => { d.classList.add('hidden'); okB.onclick = cB.onclick = d.onclick = null; resolve(v); };
      okB.onclick = () => done(true);
      cB.onclick = () => done(false);
      d.onclick = (e) => { if (e.target === d) done(false); };
      okB.focus();
    });
  }
  function ensureDialog() {
    if ($('#dlg')) return;
    const d = document.createElement('div');
    d.id = 'dlg'; d.className = 'dlg hidden';
    d.innerHTML = `<div class="dlg-box" role="dialog" aria-modal="true"><div id="dlgMsg" class="dlg-msg"></div><div id="dlgExtra"></div>
      <div class="btn-row"><button class="btn" id="dlgCancel">キャンセル</button><button class="btn primary" id="dlgOk">OK</button></div></div>`;
    document.body.appendChild(d);
  }

  const buzz = (p = 15) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* noop */ } };

  // ====================================================================
  // タブ切替
  // ====================================================================
  const TAB_TITLES = { today: '今日', workout: '筋トレ', analysis: '分析', settings: '設定' };
  function switchTab(name) {
    view.tab = name;
    $$('.tab').forEach((t) => t.classList.toggle('active', t.id === 'tab-' + name));
    $$('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    $('#pageTitle').textContent = TAB_TITLES[name];
    renderTab(name);
    updateTimerVisibility();
    window.scrollTo(0, 0);
  }
  function renderTab(name) {
    if (name === 'today') renderToday();
    else if (name === 'workout') renderWorkout();
    else if (name === 'analysis') renderAnalysis();
    else if (name === 'settings') renderSettings();
  }
  function renderHeader() {
    const d = new Date();
    $('#headerDate').textContent = `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}(${WD[d.getDay()]})`;
  }

  function dateNav(kind, date) {
    const t = today();
    const isToday = date === t;
    return `<div class="date-nav">
      <button class="arrow" data-act="date-prev" data-k="${kind}" aria-label="前の日">‹</button>
      <div class="date-label">${fmtMDW(date)}${isToday ? '<span class="tag">今日</span>' : ''}</div>
      <button class="arrow" data-act="date-next" data-k="${kind}" aria-label="次の日" ${date >= t ? 'disabled' : ''}>›</button>
      ${isToday ? '' : `<button class="go-today" data-act="date-today" data-k="${kind}">今日へ</button>`}
    </div>`;
  }

  // ====================================================================
  // 今日タブ
  // ====================================================================
  function renderToday() {
    const el = $('#tab-today');
    const date = view.todayDate;
    const day = state.days[date];
    const prev = lastWeightBefore(date);
    const recorded = !!(day && day.weight != null);
    const w = recorded ? day.weight : prev ? prev.weight : 60;
    const t = today();
    const recStreak = streak(hasRecord);
    const ruleStreak = streak(allRulesDone);
    const wk = workoutCount(weekStart(t), addDays(weekStart(t), 6));
    const goal = Math.max(1, num(state.settings.weeklyGoal) || 3);
    const meal = day ? day.meal : null;
    const rules = day ? day.rules : [false, false, false];
    const reasons = day ? day.reasons : [];
    const ruleDone = rules.filter(Boolean).length;

    let diffHtml = '';
    if (recorded && prev) {
      const df = Math.round((day.weight - prev.weight) * 10) / 10;
      diffHtml = `<span class="diff ${df < 0 ? 'down' : df > 0 ? 'up' : ''}">前回比 ${df > 0 ? '+' : ''}${df.toFixed(1)}kg</span>`;
    }

    el.innerHTML = `
      <div class="summary">
        <div class="stat fire"><div class="stat-num">${recStreak}<small>日</small></div><div class="stat-label">🔥 連続記録</div></div>
        <div class="stat"><div class="stat-num">${ruleStreak}<small>日</small></div><div class="stat-label">✅ ルール全達成</div></div>
        <div class="stat"><div class="stat-num">${wk}<small>/${goal}回</small></div><div class="stat-label">💪 今週の筋トレ</div>
          <div class="mini-bar"><i style="width:${Math.min(100, (wk / goal) * 100)}%"></i></div></div>
      </div>

      ${dateNav('today', date)}

      <div class="card">
        <div class="card-head"><h2>体重</h2>
          <span class="muted">${prev ? `前回 ${fmtMD(prev.date)}: ${prev.weight.toFixed(1)}kg` : '初回の記録です'}</span></div>
        <div class="weight-row">
          <button class="round-btn" data-act="w-step" data-v="-0.1" aria-label="0.1kg減らす">−</button>
          <div class="weight-input-wrap ${recorded ? 'saved' : ''}">
            <input id="weightInput" type="number" inputmode="decimal" step="0.1" min="20" max="300" value="${w.toFixed(1)}" aria-label="体重">
            <span>kg</span>
          </div>
          <button class="round-btn" data-act="w-step" data-v="0.1" aria-label="0.1kg増やす">＋</button>
        </div>
        <div class="weight-foot">
          ${recorded
            ? `<span class="ok">✓ 記録済み</span>${diffHtml}<button class="link-btn" data-act="w-clear">取消</button>`
            : `<button class="btn primary block" data-act="w-save">この体重で記録する</button>`}
        </div>
      </div>

      <div class="card">
        <div class="card-head"><h2>食事</h2><span class="muted">今日の食事は？</span></div>
        <div class="meal-btns">
          ${Object.entries(MEALS).map(([k, m]) => `
            <button class="meal-btn ${k} ${meal === k ? 'sel' : ''}" data-act="meal" data-v="${k}">
              <span class="sym">${m.sym}</span><span>${m.label}</span>
            </button>`).join('')}
        </div>
      </div>

      ${meal === 'bad' ? `
      <div class="card reason-card">
        <div class="card-head"><h2>食べすぎの理由</h2><span class="muted">複数選択OK</span></div>
        <div class="chips">
          ${REASONS.map((r) => `<button class="chip ${reasons.includes(r) ? 'sel' : ''}" data-act="reason" data-v="${esc(r)}">${esc(r)}</button>`).join('')}
        </div>
      </div>` : ''}

      <div class="card">
        <div class="card-head"><h2>マイルール</h2><span class="rule-count">${ruleDone} / 3</span></div>
        ${state.settings.rules.map((r, i) => `
          <button class="rule-row ${rules[i] ? 'on' : ''}" data-act="rule" data-i="${i}">
            <span class="rule-check">✓</span><span>${esc(r)}</span>
          </button>`).join('')}
      </div>
    `;
  }

  function setWeight(v, rerender = true) {
    if (!Number.isFinite(v) || v < 20 || v > 300) return false;
    const day = getDay(view.todayDate, true);
    day.weight = Math.round(v * 10) / 10;
    saveSoon();
    if (rerender) renderToday();
    return true;
  }

  // ====================================================================
  // 筋トレタブ
  // ====================================================================
  function relDays(date) {
    const n = diffDays(date, today());
    return n === 0 ? '今日' : n === 1 ? '昨日' : `${n}日前`;
  }

  function renderWorkout() {
    const el = $('#tab-workout');
    const date = view.woDate;
    const wo = state.workouts[date];
    const last = partLastDates();
    const t = today();

    const chips = PARTS.map((p) => {
      const d = last[p];
      let txt = '未実施', cls = 'none';
      if (d) {
        const n = diffDays(d, t);
        txt = relDays(d);
        cls = n <= 1 ? 'fresh' : n <= 3 ? 'mid' : 'old';
      }
      return `<div class="part-chip ${cls}"><i style="background:${PART_COLORS[p]}"></i><b>${p}</b><span>${txt}</span></div>`;
    }).join('');

    const entriesHtml = wo && wo.entries.length
      ? wo.entries.map((en, i) => renderEntry(en, i, date)).join('')
      : `<div class="card empty">下の「種目を追加」から今日のメニューを選びましょう 💪</div>`;

    const addedIds = new Set(wo ? wo.entries.map((e) => e.exId) : []);
    const exs = state.exercises.filter((e) => e.part === view.addPart);

    el.innerHTML = `
      <div class="card">
        <div class="card-head"><h2>部位別の休養日数</h2><span class="muted small">最終実施日から</span></div>
        <div class="part-status">${chips}</div>
      </div>

      ${dateNav('workout', date)}

      <div id="woEntries">${entriesHtml}</div>

      <div class="card">
        <div class="card-head"><h2>＋ 種目を追加</h2><button class="link-btn" data-act="goto-settings-ex">種目を管理</button></div>
        <div class="part-tabs">
          ${PARTS.map((p) => `<button class="part-tab ${p === view.addPart ? 'sel' : ''}" data-act="add-part" data-v="${p}">${p}</button>`).join('')}
        </div>
        <div class="ex-list">
          ${exs.length ? exs.map((e) => `
            <button class="ex-btn ${addedIds.has(e.id) ? 'added' : ''}" data-act="add-ex" data-id="${e.id}">
              ${esc(e.name)}<small>${addedIds.has(e.id) ? '✓ 追加済み' : TYPE_LABEL[e.type]}</small>
            </button>`).join('') : '<div class="muted">この部位の種目がありません。設定から追加できます。</div>'}
        </div>
      </div>

      <div class="card">
        <div class="card-head"><h2>メモ</h2><span class="muted small">フォームの気づきなど（任意）</span></div>
        <textarea id="woMemo" placeholder="例：ベンチはお尻を浮かせないよう意識">${esc(wo ? wo.memo : '')}</textarea>
      </div>
    `;
  }

  function renderEntry(en, i, date) {
    const ex = exById(en.exId);
    if (!ex) {
      return `<div class="card entry"><div class="entry-head"><h3>（削除された種目）</h3>
        <button class="icon-btn" data-act="del-entry" data-ei="${i}" aria-label="削除">×</button></div></div>`;
    }
    const prev = prevRecord(ex.id, date);
    const best = bestBefore(ex.id, date);
    const prevHtml = prev
      ? `<div class="prev-box">
          <div class="prev-text">前回 <b>${fmtMD(prev.date)}</b>（${prev.sets.length}セット）<br>${prev.sets.map((s) => fmtSet(ex, s)).join(' / ')}</div>
          <button class="btn sm outline" data-act="copy-prev" data-ei="${i}">前回をコピー</button>
        </div>`
      : `<div class="prev-box"><div class="prev-text">前回の記録はありません。今日が初回です！</div></div>`;
    return `
      <div class="card entry" data-ei="${i}">
        <div class="entry-head">
          <span class="dot" style="background:${PART_COLORS[ex.part]}"></span>
          <h3>${esc(ex.name)}</h3>
          <span class="type-badge">${TYPE_LABEL[ex.type]}</span>
          <button class="icon-btn" data-act="del-entry" data-ei="${i}" aria-label="種目を削除">×</button>
        </div>
        ${prevHtml}
        <div class="sets">${en.sets.map((s, si) => renderSetRow(ex, s, si, i, best)).join('')}</div>
        <button class="btn block add-set" data-act="add-set" data-ei="${i}">＋ セット追加</button>
      </div>`;
  }

  function setNoHtml(si, kinds) {
    return kinds.length ? `<span class="pr-badge">PR!</span><br>${si + 1}` : `${si + 1}`;
  }
  function renderSetRow(ex, s, si, ei, best) {
    const kinds = prKinds(ex, s, best);
    const inp = (f, val, ph) => `<input class="set-in" type="number" inputmode="decimal" step="any" min="0"
        data-ei="${ei}" data-si="${si}" data-f="${f}" value="${val === '' || val == null ? '' : val}" placeholder="${ph}">`;
    let fields;
    if (ex.type === 'weight') {
      fields = `<div class="set-field">${inp('w', s.w, 'kg')}<span class="unit">kg</span></div>
                <span class="set-x">×</span>
                <div class="set-field">${inp('r', s.r, '回')}<span class="unit">回</span></div>`;
    } else if (ex.type === 'body') {
      fields = `<div class="set-field">${inp('r', s.r, '回数')}<span class="unit">回</span></div>`;
    } else {
      fields = `<div class="set-field">${inp('t', s.t, unitLabel(ex))}<span class="unit">${unitLabel(ex)}</span></div>`;
    }
    return `
      <div class="set-row ${s.done ? 'done' : ''} ${kinds.length ? 'pr' : ''}" data-ei="${ei}" data-si="${si}">
        <div class="set-no">${setNoHtml(si, kinds)}</div>
        ${fields}
        <button class="done-btn" data-act="set-done" data-ei="${ei}" data-si="${si}" aria-label="セット完了">✓</button>
        <button class="set-del" data-act="del-set" data-ei="${ei}" data-si="${si}" aria-label="セット削除">✕</button>
      </div>`;
  }
  function updateSetRow(ei, si) {
    const wo = state.workouts[view.woDate];
    if (!wo) return;
    const en = wo.entries[ei];
    const ex = en && exById(en.exId);
    if (!ex) return;
    const s = en.sets[si];
    const kinds = prKinds(ex, s, bestBefore(ex.id, view.woDate));
    const row = $(`.set-row[data-ei="${ei}"][data-si="${si}"]`);
    if (!row) return;
    const wasPR = row.classList.contains('pr');
    row.classList.toggle('pr', kinds.length > 0);
    row.classList.toggle('done', !!s.done);
    if (wasPR !== kinds.length > 0) row.querySelector('.set-no').innerHTML = setNoHtml(si, kinds);
    return kinds;
  }
  const emptySet = () => ({ w: '', r: '', t: '', done: false });
  const copySet = (s) => ({ w: s.w ?? '', r: s.r ?? '', t: s.t ?? '', done: false });

  // ====================================================================
  // インターバルタイマー
  // ====================================================================
  const timer = { duration: state.settings.timerSec || 90, remaining: state.settings.timerSec || 90, endAt: 0, running: false, finished: false, iv: null };
  let actx = null;
  function ensureAudio() {
    try {
      if (!actx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        actx = new AC();
        // iOS 用: 無音を鳴らしてアンロック
        const b = actx.createBuffer(1, 1, 22050);
        const src = actx.createBufferSource();
        src.buffer = b; src.connect(actx.destination); src.start(0);
      }
      if (actx.state === 'suspended') actx.resume();
    } catch (e) { /* noop */ }
  }
  function beep() {
    try {
      ensureAudio();
      if (!actx) return;
      const t0 = actx.currentTime + 0.02;
      [0, 0.28, 0.56].forEach((o, i) => {
        const osc = actx.createOscillator();
        const g = actx.createGain();
        osc.type = 'sine';
        osc.frequency.value = i === 2 ? 1320 : 880;
        g.gain.setValueAtTime(0.0001, t0 + o);
        g.gain.exponentialRampToValueAtTime(0.35, t0 + o + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + o + (i === 2 ? 0.4 : 0.18));
        osc.connect(g); g.connect(actx.destination);
        osc.start(t0 + o); osc.stop(t0 + o + 0.45);
      });
    } catch (e) { /* noop */ }
  }
  function timerRemaining() {
    return timer.running ? Math.max(0, (timer.endAt - Date.now()) / 1000) : timer.remaining;
  }
  function timerStart() {
    ensureAudio();
    if (timer.remaining <= 0 || timer.finished) timer.remaining = timer.duration;
    timer.finished = false;
    timer.endAt = Date.now() + timer.remaining * 1000;
    timer.running = true;
    if (!timer.iv) timer.iv = setInterval(timerTick, 200);
    timerRender(); updateTimerVisibility();
  }
  function timerRestart() { timer.remaining = timer.duration; timer.finished = false; timerStart(); }
  function timerPause() {
    if (!timer.running) return;
    timer.remaining = timerRemaining();
    timer.running = false;
    timerRender(); updateTimerVisibility();
  }
  function timerReset() {
    timer.running = false; timer.finished = false; timer.remaining = timer.duration;
    timerRender(); updateTimerVisibility();
  }
  function timerPreset(sec) {
    timer.duration = sec;
    state.settings.timerSec = sec; saveSoon();
    timer.finished = false;
    if (timer.running) timer.endAt = Date.now() + sec * 1000;
    else timer.remaining = sec;
    timerRender();
  }
  function timerAdjust(d) {
    if (timer.running) {
      timer.endAt = Math.max(Date.now() + 1000, timer.endAt + d * 1000);
    } else {
      timer.finished = false;
      timer.remaining = clamp(Math.round(timer.remaining) + d, 5, 3600);
      timer.duration = timer.remaining;
    }
    timerRender();
  }
  function timerTick() {
    if (!timer.running) { clearInterval(timer.iv); timer.iv = null; return; }
    if (timerRemaining() <= 0) {
      timer.running = false; timer.remaining = 0; timer.finished = true;
      clearInterval(timer.iv); timer.iv = null;
      beep();
      try { if (navigator.vibrate) navigator.vibrate([300, 120, 300, 120, 300]); } catch (e) { /* noop */ }
      toast('⏰ 休憩終了！次のセットへ', 'success');
      updateTimerVisibility();
    }
    timerRender();
  }
  function timerRender() {
    const rem = timerRemaining();
    const sec = Math.ceil(rem - 0.001);
    $('#timerDisp').textContent = `${Math.floor(sec / 60)}:${pad(Math.max(0, sec % 60))}`;
    $('#timerProg').style.width = (timer.duration ? clamp((rem / timer.duration) * 100, 0, 100) : 0) + '%';
    const bar = $('#timerBar');
    bar.classList.toggle('running', timer.running);
    bar.classList.toggle('finished', timer.finished);
    $('#timerToggle').textContent = timer.running ? '❚❚' : '▶';
    $$('.timer-presets [data-act="t-preset"]').forEach((b) => b.classList.toggle('sel', +b.dataset.v === timer.duration));
    const auto = $('#autoToggle');
    auto.textContent = state.settings.autoTimer ? '自動 ON' : '自動 OFF';
    auto.classList.toggle('off', !state.settings.autoTimer);
  }
  function updateTimerVisibility() {
    const onWorkout = view.tab === 'workout';
    const show = onWorkout || timer.running || timer.finished;
    const bar = $('#timerBar');
    bar.classList.toggle('hidden', !show);
    bar.classList.toggle('compact', show && !onWorkout);
    document.body.classList.toggle('timer-on', show);
    document.body.classList.toggle('timer-compact', show && !onWorkout);
  }

  // ====================================================================
  // Canvas グラフ描画
  // ====================================================================
  function setupCanvas(cv, h) {
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth || cv.parentElement.clientWidth || 320;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    cv.style.height = h + 'px';
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.font = '11px -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif';
    return { ctx, w, h };
  }
  function niceScale(min, max, ticks = 4) {
    if (min === max) { min -= 1; max += 1; }
    const raw = (max - min) / ticks;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const norm = raw / mag;
    const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
    return { min: Math.floor(min / step) * step, max: Math.ceil(max / step) * step, step };
  }
  function chartEmpty(ctx, w, h, msg) {
    ctx.fillStyle = '#9ca3af'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '14px -apple-system, "Hiragino Sans", sans-serif';
    ctx.fillText(msg, w / 2, h / 2);
  }
  function fmtAxis(v, step) { return step < 1 ? v.toFixed(1) : Math.round(v).toString(); }

  function drawWeightChart() {
    const cv = $('#wChart');
    if (!cv || !cv.offsetParent) return;
    const H = 230;
    const { ctx, w } = setupCanvas(cv, H);
    const dates = Object.keys(state.days).filter((d) => state.days[d].weight != null).sort();
    if (!dates.length) { chartEmpty(ctx, w, H, '体重を記録するとグラフが表示されます'); return; }
    const t = today();
    const end = dates[dates.length - 1] > t ? dates[dates.length - 1] : t;
    let start = view.wRange === 'all' ? dates[0] : addDays(end, -(Number(view.wRange) - 1));
    if (diffDays(start, end) < 6) start = addDays(end, -6);
    const N = Math.max(1, diffDays(start, end));

    const pts = dates.filter((d) => d >= start && d <= end).map((d) => ({ x: diffDays(start, d), y: state.days[d].weight }));
    // 7日間移動平均（その日を含む直近7日のうち記録がある日の平均）
    const ma = [];
    const firstData = dates[0];
    for (let i = 0; i <= N; i++) {
      const d = addDays(start, i);
      if (d < firstData || d > dates[dates.length - 1]) continue;
      let s = 0, c = 0;
      for (let k = 0; k < 7; k++) {
        const dd = state.days[addDays(d, -k)];
        if (dd && dd.weight != null) { s += dd.weight; c++; }
      }
      if (c) ma.push({ x: i, y: s / c });
    }
    const goal = num(state.settings.goalWeight) || null;
    const ys = pts.map((p) => p.y).concat(ma.map((p) => p.y));
    if (!ys.length) { chartEmpty(ctx, w, H, 'この期間の記録はありません'); return; }
    let lo = Math.min(...ys), hi = Math.max(...ys);
    const goalInRange = goal && goal >= lo - 4 && goal <= hi + 4;
    if (goalInRange) { lo = Math.min(lo, goal); hi = Math.max(hi, goal); }
    const sc = niceScale(lo - 0.3, hi + 0.3, 4);

    const L = 38, R = 10, T = 12, B = 24;
    const pw = w - L - R, ph = H - T - B;
    const X = (x) => L + (x / N) * pw;
    const Y = (y) => T + (1 - (y - sc.min) / (sc.max - sc.min)) * ph;

    // グリッド
    ctx.strokeStyle = '#eef1f4'; ctx.lineWidth = 1; ctx.fillStyle = '#9ca3af';
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (let v = sc.min; v <= sc.max + 1e-9; v += sc.step) {
      const y = Y(v);
      ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(w - R, y); ctx.stroke();
      ctx.fillText(fmtAxis(v, sc.step), L - 6, y);
    }
    // X ラベル
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    const nTicks = Math.min(5, N + 1);
    for (let i = 0; i < nTicks; i++) {
      const x = Math.round((i / (nTicks - 1 || 1)) * N);
      ctx.fillText(fmtMD(addDays(start, x)), clamp(X(x), L + 12, w - R - 12), H - B + 6);
    }
    // 目標ライン
    if (goalInRange) {
      const gy = Y(goal);
      ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(L, gy); ctx.lineTo(w - R, gy); ctx.stroke(); ctx.restore();
      ctx.fillStyle = '#ef4444'; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
      ctx.fillText(`目標 ${goal.toFixed(1)}`, w - R - 2, gy - 2);
    }
    // 日々の体重（薄い線＋点）
    ctx.strokeStyle = 'rgba(100,116,139,.35)'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(X(p.x), Y(p.y)) : ctx.moveTo(X(p.x), Y(p.y))));
    ctx.stroke();
    ctx.fillStyle = '#94a3b8';
    const r = pts.length > 60 ? 2 : 3;
    pts.forEach((p) => { ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), r, 0, Math.PI * 2); ctx.fill(); });
    // 7日移動平均
    if (ma.length > 1) {
      ctx.strokeStyle = '#10b981'; ctx.lineWidth = 3.2; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.beginPath();
      ma.forEach((p, i) => (i ? ctx.lineTo(X(p.x), Y(p.y)) : ctx.moveTo(X(p.x), Y(p.y))));
      ctx.stroke();
      const lp = ma[ma.length - 1];
      ctx.fillStyle = '#10b981'; ctx.beginPath(); ctx.arc(X(lp.x), Y(lp.y), 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(X(lp.x), Y(lp.y), 2, 0, Math.PI * 2); ctx.fill();
    }
  }

  function growthData(exId) {
    const ex = exById(exId);
    if (!ex) return [];
    return exHistory(exId).map(({ date, sets }) => {
      let vol = 0, peak = 0;
      sets.forEach((s) => {
        if (ex.type === 'weight') {
          vol += num(s.w) * num(s.r);
          peak = Math.max(peak, num(s.w) * (1 + num(s.r) / 30));
        } else if (ex.type === 'body') {
          vol += num(s.r); peak = Math.max(peak, num(s.r));
        } else {
          vol += num(s.t); peak = Math.max(peak, num(s.t));
        }
      });
      return { date, vol, peak, sets: sets.length };
    }).slice(-30);
  }
  function growthLabels(ex) {
    if (ex.type === 'weight') return ['総ボリューム(kg)', '推定1RM(kg)'];
    if (ex.type === 'body') return ['総回数', '最大回数'];
    return [`総時間(${unitLabel(ex)})`, `最長(${unitLabel(ex)})`];
  }
  function drawGrowthChart() {
    const cv = $('#gChart');
    if (!cv || !cv.offsetParent) return;
    const H = 230;
    const { ctx, w } = setupCanvas(cv, H);
    const ex = exById(view.growthEx);
    if (!ex) { chartEmpty(ctx, w, H, '種目を選択してください'); return; }
    const data = growthData(ex.id);
    if (!data.length) { chartEmpty(ctx, w, H, 'この種目の記録はまだありません'); return; }

    const L = 40, R = 40, T = 14, B = 24;
    const pw = w - L - R, ph = H - T - B;
    const n = data.length;
    const slot = pw / n;
    const X = (i) => L + slot * (i + 0.5);
    const s1 = niceScale(0, Math.max(...data.map((d) => d.vol)) * 1.05, 4);
    const pMin = Math.min(...data.map((d) => d.peak)), pMax = Math.max(...data.map((d) => d.peak));
    const s2 = niceScale(Math.max(0, pMin - (pMax - pMin) * 0.3 - 1), pMax + (pMax - pMin) * 0.1 + 0.5, 4);
    const Y1 = (v) => T + (1 - (v - s1.min) / (s1.max - s1.min)) * ph;
    const Y2 = (v) => T + (1 - (v - s2.min) / (s2.max - s2.min)) * ph;

    ctx.strokeStyle = '#eef1f4'; ctx.lineWidth = 1;
    ctx.textBaseline = 'middle';
    for (let v = s1.min; v <= s1.max + 1e-9; v += s1.step) {
      const y = Y1(v);
      ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(w - R, y); ctx.stroke();
      ctx.fillStyle = '#93c5fd'; ctx.textAlign = 'right';
      ctx.fillText(v >= 10000 ? (v / 1000).toFixed(0) + 'k' : v >= 1000 ? (v / 1000).toFixed(1) + 'k' : fmtAxis(v, s1.step), L - 5, y);
    }
    ctx.fillStyle = '#6366f1'; ctx.textAlign = 'left';
    for (let v = s2.min; v <= s2.max + 1e-9; v += s2.step) ctx.fillText(fmtAxis(v, s2.step), w - R + 5, Y2(v));

    // 棒（ボリューム）
    const bw = Math.min(26, slot * 0.6);
    ctx.fillStyle = 'rgba(59,130,246,.28)';
    data.forEach((d, i) => {
      const y = Y1(d.vol);
      const x = X(i) - bw / 2, hgt = Y1(s1.min) - y;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, bw, hgt, [4, 4, 0, 0]); else ctx.rect(x, y, bw, hgt);
      ctx.fill();
    });
    // 線（1RM / 最大）
    ctx.strokeStyle = '#6366f1'; ctx.lineWidth = 2.8; ctx.lineJoin = 'round';
    ctx.beginPath();
    data.forEach((d, i) => (i ? ctx.lineTo(X(i), Y2(d.peak)) : ctx.moveTo(X(i), Y2(d.peak))));
    ctx.stroke();
    ctx.fillStyle = '#6366f1';
    data.forEach((d, i) => { ctx.beginPath(); ctx.arc(X(i), Y2(d.peak), 3.5, 0, Math.PI * 2); ctx.fill(); });

    // X ラベル
    ctx.fillStyle = '#9ca3af'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    const every = Math.ceil(n / 6);
    data.forEach((d, i) => { if (i % every === 0 || i === n - 1) ctx.fillText(fmtMD(d.date), X(i), H - B + 6); });
  }

  // ====================================================================
  // 分析タブ
  // ====================================================================
  function goalHtml() {
    const s = state.settings;
    const goal = num(s.goalWeight);
    const lw = latestWeight();
    if (!goal) {
      return `<div class="empty">設定タブで「目標体重」と「目標期限」を設定すると<br>残りkg・残り日数・今週の目安が表示されます<br><br>
        <button class="btn sm primary" data-act="goto-settings">目標を設定する</button></div>`;
    }
    if (!lw) return `<div class="empty">体重を記録すると目標までの進捗が表示されます</div>`;
    const t = today();
    const avg7 = avgWeight(addDays(t, -6), t) ?? lw.weight;
    const cur = avg7;
    const remain = Math.round((cur - goal) * 10) / 10;
    const daysLeft = s.goalDate ? diffDays(t, s.goalDate) : null;
    const startW = num(s.startWeight) || (() => {
      const ds = Object.keys(state.days).filter((d) => state.days[d].weight != null).sort();
      return ds.length ? state.days[ds[0]].weight : cur;
    })();
    const totalLose = startW - goal;
    const progress = totalLose > 0 ? clamp(((startW - cur) / totalLose) * 100, 0, 100) : remain <= 0 ? 100 : 0;

    let paceHtml = '';
    if (remain <= 0) {
      paceHtml = `<div class="goal-item wide"><div class="k">🎉 おめでとう！</div><div class="v">目標体重を達成しています</div></div>`;
    } else if (daysLeft == null) {
      paceHtml = `<div class="goal-item wide"><div class="k">今週の目安</div><div class="v" style="font-size:14px">目標期限を設定すると表示されます</div></div>`;
    } else if (daysLeft <= 0) {
      paceHtml = `<div class="goal-item wide"><div class="k">目標期限</div><div class="v" style="font-size:15px">期限を過ぎました。設定で新しい期限を決めましょう</div></div>`;
    } else {
      const perWeek = remain / (daysLeft / 7);
      const sunday = addDays(weekStart(t), 6);
      const toSun = Math.max(1, diffDays(t, sunday) + 1);
      const target = cur - (remain / daysLeft) * toSun;
      paceHtml = `
        <div class="goal-item"><div class="k">必要ペース</div><div class="v">−${perWeek.toFixed(2)}<small>kg/週</small></div></div>
        <div class="goal-item"><div class="k">1日あたり</div><div class="v">−${((remain / daysLeft) * 1000).toFixed(0)}<small>g/日</small></div></div>
        <div class="goal-item wide"><div class="k">今週の目安ライン（${fmtMDW(sunday)}まで・7日平均で）</div>
          <div class="v">${target.toFixed(1)}<small>kg 以下</small></div></div>`;
    }
    return `
      <div class="muted small">スタート ${startW.toFixed(1)}kg → 目標 ${goal.toFixed(1)}kg（達成率 ${progress.toFixed(0)}%）</div>
      <div class="goal-progress"><i style="width:${progress}%"></i></div>
      <div class="goal-grid">
        <div class="goal-item"><div class="k">現在（7日平均）</div><div class="v">${cur.toFixed(1)}<small>kg</small></div></div>
        <div class="goal-item"><div class="k">目標まで</div><div class="v">${remain > 0 ? remain.toFixed(1) : '0.0'}<small>kg</small></div></div>
        <div class="goal-item"><div class="k">目標期限</div><div class="v" style="font-size:16px">${s.goalDate ? fmtMDW(s.goalDate) : '未設定'}</div></div>
        <div class="goal-item"><div class="k">残り日数</div><div class="v">${daysLeft != null ? Math.max(0, daysLeft) : '—'}<small>日</small></div></div>
        ${paceHtml}
      </div>`;
  }

  function reviewHtml() {
    const t = today();
    const tw = weekStart(t);
    const lw = addDays(tw, -7);
    const stats = (from, to) => {
      const meals = { good: 0, normal: 0, bad: 0 };
      let rulesAll = 0;
      for (let d = from; d <= to; d = addDays(d, 1)) {
        const day = state.days[d];
        if (day) { if (day.meal) meals[day.meal]++; if (allRulesDone(d)) rulesAll++; }
      }
      return { avg: avgWeight(from, to), meals, rulesAll, wo: workoutCount(from, to) };
    };
    const a = stats(tw, t), b = stats(lw, addDays(tw, -1));
    const wfmt = (v) => (v == null ? '—' : v.toFixed(1));
    let msg = '';
    if (a.avg != null && b.avg != null) {
      const df = a.avg - b.avg;
      msg = df < -0.05 ? `先週より平均 ${Math.abs(df).toFixed(1)}kg 減っています。この調子！👏`
        : df > 0.05 ? `先週より平均 ${df.toFixed(1)}kg 増えています。食事評価とルールを見直してみましょう。`
          : '先週とほぼ同じ体重です。小さな積み重ねを続けましょう。';
    } else msg = '2週分の体重記録がそろうと、先週との比較コメントが表示されます。';
    return `
      <table class="review-table">
        <tr><th></th><th>今週</th><th>先週</th></tr>
        <tr><td>平均体重</td><td><b>${wfmt(a.avg)}</b></td><td>${wfmt(b.avg)}</td></tr>
        <tr><td>食事 ◎/○/×</td><td><b>${a.meals.good}/${a.meals.normal}/${a.meals.bad}</b></td><td>${b.meals.good}/${b.meals.normal}/${b.meals.bad}</td></tr>
        <tr><td>ルール全達成</td><td><b>${a.rulesAll}日</b></td><td>${b.rulesAll}日</td></tr>
        <tr><td>筋トレ</td><td><b>${a.wo}回</b></td><td>${b.wo}回</td></tr>
      </table>
      <div class="review-msg">${msg}</div>`;
  }

  function triggerHtml() {
    const counts = Object.fromEntries(REASONS.map((r) => [r, 0]));
    let badDays = 0;
    Object.values(state.days).forEach((d) => {
      if (d.meal === 'bad') badDays++;
      (d.reasons || []).forEach((r) => { counts[r] = (counts[r] || 0) + 1; });
    });
    const arr = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const max = Math.max(1, ...arr.map((x) => x[1]));
    if (!arr.some((x) => x[1] > 0)) return `<div class="empty">「× 食べすぎ」の日に理由タグを選ぶと集計されます</div>`;
    return `<div class="muted small" style="margin-bottom:10px">食べすぎた日: 合計 ${badDays}日</div>` +
      arr.map(([r, c], i) => `
        <div class="hbar"><span class="lbl">${i === 0 && c > 0 ? '👑 ' : ''}${esc(r)}</span>
          <div class="track"><div class="fill" style="width:${(c / max) * 100}%"></div></div>
          <span class="num">${c}</span></div>`).join('');
  }

  function calendarHtml() {
    const [y, m] = view.calMonth.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const daysIn = new Date(y, m, 0).getDate();
    const t = today();
    let cells = WD.map((w, i) => `<div class="cal-wd ${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${w}</div>`).join('');
    for (let i = 0; i < first.getDay(); i++) cells += '<div class="cal-cell blank"></div>';
    let monthCount = 0;
    for (let d = 1; d <= daysIn; d++) {
      const ds = `${y}-${pad(m)}-${pad(d)}`;
      const parts = workoutParts(state.workouts[ds]);
      if (parts.length) monthCount++;
      const day = state.days[ds];
      const mealMark = day && day.meal ? MEALS[day.meal].sym : '';
      cells += `<button class="cal-cell ${parts.length ? 'has-wo' : ''} ${ds === t ? 'today' : ''} ${ds === view.calSel ? 'sel' : ''}" data-act="cal-sel" data-d="${ds}">
        ${d}<span class="dots">${parts.map((p) => `<i style="background:${PART_COLORS[p]}"></i>`).join('')}</span>
        ${mealMark ? `<span class="meal-mark">${mealMark}</span>` : ''}</button>`;
    }
    return `
      <div class="cal-head">
        <button data-act="cal-prev" aria-label="前の月">‹</button>
        <div class="title">${y}年${m}月<div class="muted small">筋トレ ${monthCount}日</div></div>
        <button data-act="cal-next" aria-label="次の月">›</button>
      </div>
      <div class="cal-grid">${cells}</div>
      <div class="part-legend">${PARTS.map((p) => `<span><i style="background:${PART_COLORS[p]}"></i>${p}</span>`).join('')}</div>
      <div id="calDetail">${calDetailHtml()}</div>`;
  }
  function calDetailHtml() {
    const ds = view.calSel;
    if (!ds) return '<div class="cal-detail muted small">日付をタップすると、その日のメニュー詳細が表示されます</div>';
    const wo = state.workouts[ds];
    const day = state.days[ds];
    let html = `<div class="cal-detail"><h3>${fmtMDW(ds)} の記録</h3>`;
    const info = [];
    if (day && day.weight != null) info.push(`体重 ${day.weight.toFixed(1)}kg`);
    if (day && day.meal) info.push(`食事 ${MEALS[day.meal].sym}${MEALS[day.meal].label}`);
    if (day) info.push(`ルール ${day.rules.filter(Boolean).length}/3`);
    if (info.length) html += `<div class="muted small" style="margin-bottom:8px">${info.join('　')}</div>`;
    if (workoutHasData(wo)) {
      wo.entries.forEach((en) => {
        const ex = exById(en.exId);
        if (!ex) return;
        const sets = en.sets.filter((s) => validSet(ex, s));
        if (!sets.length) return;
        html += `<div class="detail-ex"><b><span style="color:${PART_COLORS[ex.part]}">●</span> ${esc(ex.name)}</b>
          <span class="muted">（${sets.length}セット）</span><br>${sets.map((s) => fmtSet(ex, s)).join(' / ')}</div>`;
      });
      if (wo.memo) html += `<div class="detail-ex">📝 ${esc(wo.memo)}</div>`;
    } else {
      html += '<div class="muted small">この日の筋トレ記録はありません</div>';
    }
    html += `<div class="btn-row" style="margin-top:8px">
      <button class="btn sm outline" data-act="edit-workout" data-d="${ds}">筋トレを編集</button>
      <button class="btn sm outline" data-act="edit-day" data-d="${ds}">体重・食事を編集</button></div></div>`;
    return html;
  }

  function renderAnalysis() {
    const el = $('#tab-analysis');
    // 成長グラフの初期種目：直近に記録した種目
    if (!view.growthEx || !exById(view.growthEx)) {
      let latest = null;
      Object.keys(state.workouts).sort().forEach((d) => state.workouts[d].entries.forEach((en) => {
        const ex = exById(en.exId);
        if (ex && en.sets.some((s) => validSet(ex, s))) latest = en.exId;
      }));
      view.growthEx = latest || (state.exercises[0] && state.exercises[0].id);
    }
    const usedIds = new Set();
    Object.values(state.workouts).forEach((w) => w.entries.forEach((en) => usedIds.add(en.exId)));
    const gex = exById(view.growthEx);
    const labels = gex ? growthLabels(gex) : ['', ''];
    const gdata = gex ? growthData(gex.id) : [];
    const gBest = gdata.length ? Math.max(...gdata.map((d) => d.peak)) : null;
    const gLast = gdata.length ? gdata[gdata.length - 1] : null;
    const gFirst = gdata.length ? gdata[0] : null;
    const gUnit = gex ? (gex.type === 'weight' ? 'kg' : gex.type === 'body' ? '回' : unitLabel(gex)) : '';

    el.innerHTML = `
      <div class="card">
        <div class="card-head"><h2>体重推移</h2>
          <div class="seg">
            ${[['14', '14日'], ['30', '30日'], ['all', '全期間']].map(([k, l]) => `<button class="${view.wRange === k ? 'sel' : ''}" data-act="w-range" data-v="${k}">${l}</button>`).join('')}
          </div></div>
        <canvas id="wChart" class="chart"></canvas>
        <div class="legend"><span><i class="dot" style="background:#94a3b8"></i>日々の体重</span>
          <span><i style="background:#10b981"></i>7日移動平均</span><span><i class="dash"></i>目標</span></div>
      </div>

      <div class="card">
        <div class="card-head"><h2>🎯 目標まで</h2></div>
        ${goalHtml()}
      </div>

      <div class="card">
        <div class="card-head"><h2>筋トレ成長グラフ</h2></div>
        <select class="select" id="growthSel">
          ${PARTS.map((p) => {
            const list = state.exercises.filter((e) => e.part === p);
            if (!list.length) return '';
            return `<optgroup label="${p}">${list.map((e) => `<option value="${e.id}" ${e.id === view.growthEx ? 'selected' : ''}>${esc(e.name)}${usedIds.has(e.id) ? '' : '（記録なし）'}</option>`).join('')}</optgroup>`;
          }).join('')}
        </select>
        <canvas id="gChart" class="chart" style="margin-top:10px"></canvas>
        <div class="legend"><span><i style="background:rgba(59,130,246,.4);height:10px"></i>${labels[0]}</span>
          <span><i style="background:#6366f1"></i>${labels[1]}</span></div>
        ${gdata.length ? `<div class="stat-row">
          <div><div class="k">実施回数</div><div class="v">${gdata.length}回</div></div>
          <div><div class="k">${gex.type === 'weight' ? '最高1RM' : '自己ベスト'}</div><div class="v">${fmtN(gBest)}${gUnit}</div></div>
          <div><div class="k">初回比</div><div class="v">${gFirst.peak ? (gLast.peak - gFirst.peak >= 0 ? '+' : '') + fmtN(gLast.peak - gFirst.peak) : '—'}${gUnit}</div></div>
        </div>` : ''}
      </div>

      <div class="card">
        <div class="card-head"><h2>筋トレカレンダー</h2></div>
        <div id="calWrap">${calendarHtml()}</div>
      </div>

      <div class="card">
        <div class="card-head"><h2>今週の振り返り</h2><span class="muted small">月曜はじまり</span></div>
        ${reviewHtml()}
      </div>

      <div class="card">
        <div class="card-head"><h2>食べすぎトリガー ランキング</h2></div>
        ${triggerHtml()}
      </div>
    `;
    drawWeightChart(); drawGrowthChart();
  }

  // ====================================================================
  // 設定タブ
  // ====================================================================
  function typeKey(e) { return e.type === 'time' ? (e.unit === 'min' ? 'time-min' : 'time-sec') : e.type; }
  const TYPE_OPTIONS = [['weight', '重量×回数'], ['body', '自重×回数'], ['time-sec', '時間（秒）'], ['time-min', '時間（分）']];
  const typeSelect = (cur, attrs) => `<select ${attrs}>${TYPE_OPTIONS.map(([k, l]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${l}</option>`).join('')}</select>`;

  function renderSettings() {
    const el = $('#tab-settings');
    const s = state.settings;
    const logDates = Array.from(new Set(Object.keys(state.days).concat(Object.keys(state.workouts)))).sort().reverse();
    const shown = logDates.slice(0, view.logLimit);

    el.innerHTML = `
      <div class="section-title">目標</div>
      <div class="card">
        <div class="form-2">
          <div class="form-row"><label>目標体重 (kg)</label>
            <input class="input" type="number" inputmode="decimal" step="0.1" data-set="goalWeight" value="${s.goalWeight ?? ''}" placeholder="例: 65.0"></div>
          <div class="form-row"><label>目標期限</label>
            <input class="input" type="date" data-set="goalDate" value="${esc(s.goalDate)}"></div>
          <div class="form-row"><label>開始時の体重 (kg)</label>
            <input class="input" type="number" inputmode="decimal" step="0.1" data-set="startWeight" value="${s.startWeight ?? ''}" placeholder="空欄=最初の記録"></div>
          <div class="form-row"><label>週間筋トレ目標</label>
            <select class="input" data-set="weeklyGoal">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<option value="${n}" ${n === +s.weeklyGoal ? 'selected' : ''}>週${n}回</option>`).join('')}</select></div>
        </div>
      </div>

      <div class="section-title">マイルール</div>
      <div class="card">
        ${s.rules.map((r, i) => `<div class="form-row"><label>ルール ${i + 1}</label>
          <input class="input" type="text" maxlength="30" data-rule="${i}" value="${esc(r)}"></div>`).join('')}
      </div>

      <div class="section-title">タイマー</div>
      <div class="card">
        <div class="switch-row"><div><b>セット完了で自動スタート</b><div class="muted small">完了チェックを入れるとインターバルタイマーが始まります</div></div>
          <button class="switch ${s.autoTimer ? 'on' : ''}" data-act="toggle-auto" aria-label="自動スタート切替"></button></div>
      </div>

      <div class="section-title" id="exMaster">筋トレ種目マスタ</div>
      <div class="card">
        ${PARTS.map((p) => {
          const list = state.exercises.filter((e) => e.part === p);
          return `<div class="ex-group"><h4><i style="background:${PART_COLORS[p]}"></i>${p}<span class="muted small">（${list.length}）</span></h4>
            ${list.map((e) => `<div class="ex-row">
              <input class="input" type="text" maxlength="30" data-exname="${e.id}" value="${esc(e.name)}">
              ${typeSelect(typeKey(e), `data-extype="${e.id}"`)}
              <button class="icon-btn" data-act="del-ex" data-id="${e.id}" aria-label="削除">🗑</button>
            </div>`).join('') || '<div class="muted small">種目なし</div>'}</div>`;
        }).join('')}
        <div class="ex-add">
          <select id="newExPart">${PARTS.map((p) => `<option>${p}</option>`).join('')}</select>
          ${typeSelect('weight', 'id="newExType"')}
          <input class="input full" id="newExName" type="text" maxlength="30" placeholder="新しい種目名（例：インクラインベンチ）">
          <button class="btn primary full" data-act="add-ex-master">＋ 種目を追加</button>
        </div>
      </div>

      <div class="section-title">過去ログ（${logDates.length}日分）</div>
      <div class="card">
        ${shown.length ? shown.map((d) => {
          const day = state.days[d];
          const wo = state.workouts[d];
          const info = [];
          if (day && day.weight != null) info.push(`${day.weight.toFixed(1)}kg`);
          if (day && day.meal) info.push(MEALS[day.meal].sym);
          if (day) info.push(`ルール${day.rules.filter(Boolean).length}/3`);
          const parts = workoutParts(wo);
          if (parts.length) info.push('💪' + parts.join('・'));
          return `<div class="log-row">
            <div class="log-main"><div class="log-date">${fmtMDW(d)} <span class="muted small">${d.slice(0, 4)}</span></div>
              <div class="log-info">${info.join('　') || '（データなし）'}</div></div>
            <div class="log-btns">
              <button class="btn outline" data-act="edit-day" data-d="${d}">記録</button>
              <button class="btn outline" data-act="edit-workout" data-d="${d}">筋トレ</button>
              <button class="btn danger" data-act="del-log" data-d="${d}" aria-label="削除">削除</button>
            </div></div>`;
        }).join('') : '<div class="empty">まだ記録がありません</div>'}
        ${logDates.length > view.logLimit ? `<button class="btn block" data-act="more-logs" style="margin-top:8px">もっと見る</button>` : ''}
      </div>

      <div class="section-title">データ管理</div>
      <div class="card">
        <p class="muted small" style="margin-top:0">データはこの端末のブラウザ内（localStorage）だけに保存されています。機種変更やブラウザのデータ削除に備えて、定期的にバックアップしてください。</p>
        <div class="btn-row">
          <button class="btn primary" data-act="export">⬇ エクスポート</button>
          <button class="btn outline" data-act="import">⬆ インポート</button>
        </div>
      </div>

      <div class="section-title">デバッグ</div>
      <div class="card debug-card">
        <p class="muted small" style="margin-top:0">動作確認用：過去14日分の体重・食事・ルール・筋トレ履歴（7回）を投入します。既存の記録は上書きされます。</p>
        <div class="btn-row">
          <button class="btn outline" data-act="sample">🧪 サンプルデータ投入</button>
          <button class="btn danger" data-act="wipe">🗑 全データ削除</button>
        </div>
      </div>
      <p class="muted small" style="text-align:center;margin:16px 0 0">痩せよう v1.0 ・ オフライン動作・外部送信なし</p>
    `;
  }

  // ====================================================================
  // サンプルデータ
  // ====================================================================
  function mulberry32(a) {
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function loadSample() {
    const rnd = mulberry32(20261206);
    const t = today();
    const exId = (name, part, type, unit) => {
      let ex = state.exercises.find((e) => e.name === name);
      if (!ex) { ex = { id: uid(), part, name, type, unit: unit || 'sec' }; state.exercises.push(ex); }
      return ex.id;
    };
    state.days = {};
    state.workouts = {};
    // 体重・食事・ルール（14日分：14日前〜昨日）
    let w = 72.4;
    for (let i = 14; i >= 1; i--) {
      const d = addDays(t, -i);
      w += -0.09 + (rnd() - 0.5) * 0.5;
      const r = rnd();
      const meal = r < 0.45 ? 'good' : r < 0.78 ? 'normal' : 'bad';
      const reasons = [];
      if (meal === 'bad') {
        const pool = ['ストレス', '寝不足', 'ストレス', '付き合い', '暇', 'その他', 'ストレス', '寝不足'];
        reasons.push(pool[Math.floor(rnd() * pool.length)]);
        if (rnd() < 0.5) { const x = pool[Math.floor(rnd() * pool.length)]; if (!reasons.includes(x)) reasons.push(x); }
      }
      const good = meal !== 'bad';
      state.days[d] = {
        weight: Math.round(w * 10) / 10,
        meal,
        rules: [good && rnd() < 0.85, rnd() < 0.8, good && rnd() < 0.75],
        reasons,
      };
    }
    // 直近3日はルール全達成にして連続記録を見せる
    [1, 2, 3].forEach((i) => { const day = state.days[addDays(t, -i)]; day.rules = [true, true, true]; if (day.meal === 'bad') { day.meal = 'good'; day.reasons = []; } });

    const S = (arr) => arr.map(([a, b]) => ({ w: a, r: b, t: '', done: true }));
    const R = (arr) => arr.map((b) => ({ w: '', r: b, t: '', done: true }));
    const T = (arr) => arr.map((x) => ({ w: '', r: '', t: x, done: true }));
    const bench = exId('ベンチプレス', '胸', 'weight'), push = exId('腕立て伏せ', '胸', 'body'),
      sp = exId('ショルダープレス', '肩', 'weight'), curl = exId('アームカール', '腕', 'weight'),
      dl = exId('デッドリフト', '背中', 'weight'), pull = exId('懸垂', '背中', 'body'),
      sq = exId('スクワット', '脚', 'weight'), plank = exId('プランク', '腹', 'time', 'sec'),
      run = exId('ランニング', '有酸素', 'time', 'min'), crunch = exId('クランチ', '腹', 'body');
    const plan = [
      [13, 'push', 0], [11, 'pull', 0], [9, 'cardio', 0], [7, 'push', 1], [5, 'pull', 1], [3, 'cardio', 1], [1, 'push', 2],
    ];
    plan.forEach(([ago, kind, lv]) => {
      const d = addDays(t, -ago);
      let entries, memo = '';
      if (kind === 'push') {
        const bw = 50 + lv * 2.5;
        entries = [
          { exId: bench, sets: S([[bw, 10], [bw, 8 + lv], [bw - 5, 10]]) },
          { exId: push, sets: R([15 + lv * 2, 12 + lv, 10 + lv]) },
          { exId: sp, sets: S([[20 + lv * 2, 10], [20 + lv * 2, 8]]) },
          { exId: curl, sets: S([[10, 12], [10, 10 + lv]]) },
        ];
        memo = ['肩甲骨を寄せる意識', 'ベンチ 最後の1回キツかった', 'ベンチ重量アップ成功！'][lv];
      } else if (kind === 'pull') {
        entries = [
          { exId: dl, sets: S([[70 + lv * 5, 8], [70 + lv * 5, 8], [70 + lv * 5, 6]]) },
          { exId: pull, sets: R([6 + lv, 5 + lv, 4 + lv]) },
          { exId: sq, sets: S([[60 + lv * 5, 10], [60 + lv * 5, 10], [60 + lv * 5, 8]]) },
          { exId: plank, sets: T([60 + lv * 15, 45 + lv * 15]) },
        ];
        memo = lv ? 'スクワット深めに' : '';
      } else {
        entries = [
          { exId: run, sets: T([20 + lv * 5]) },
          { exId: crunch, sets: R([20, 20, 15 + lv * 5]) },
        ];
      }
      state.workouts[d] = { memo, entries };
    });
    if (!num(state.settings.goalWeight)) state.settings.goalWeight = 68;
    if (!state.settings.goalDate) state.settings.goalDate = addDays(t, 90);
    view.todayDate = t; view.woDate = t; view.calSel = null; view.calMonth = t.slice(0, 7); view.growthEx = bench;
    save();
  }

  // ====================================================================
  // エクスポート / インポート
  // ====================================================================
  // claude.ai 上で開いた場合は downloads 機能を使う（ローカルでは通常のダウンロード）
  const embedded = !!(window.claude && typeof window.claude.use === 'function');
  let downloadsNs = null;
  if (embedded) {
    try { window.claude.use('downloads').then((ns) => { downloadsNs = ns; }).catch(() => {}); } catch (e) { /* noop */ }
  }
  async function exportData() {
    save();
    const json = JSON.stringify(state, null, 2);
    const filename = `yaseyou-backup-${today().replace(/-/g, '')}.json`;
    if (embedded) {
      if (downloadsNs) {
        try {
          await downloadsNs.save({ filename, data: json });
          toast('バックアップを書き出しました', 'success');
          return;
        } catch (e) {
          if (e && (e.code === 'declined' || e.code === 'rate_limited')) { toast('保存をキャンセルしました'); return; }
        }
      }
      showJsonDialog(json);
      return;
    }
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('バックアップを書き出しました', 'success');
  }
  // ファイル保存できない環境向け：JSON をコピーできるダイアログ
  function showJsonDialog(json) {
    ask('この環境ではファイル保存ができません。下の内容をコピーしてメモ帳などに保存してください（インポート時は .json ファイルとして保存したものを選択）。', {
      ok: 'コピーする', cancel: '閉じる', danger: false,
      extra: `<textarea id="jsonOut" readonly style="min-height:160px;font-size:12px;margin-top:10px">${esc(json)}</textarea>`,
    }).then(async (ok) => {
      if (!ok) return;
      try { await navigator.clipboard.writeText(json); toast('コピーしました ✓', 'success'); }
      catch (e) { toast('コピーできませんでした。手動で選択してコピーしてください', 'error'); }
    });
  }
  function importData(file) {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const data = JSON.parse(reader.result);
        if (!data || typeof data !== 'object' || !('days' in data || 'workouts' in data)) throw new Error('形式が違います');
        if (!await ask('現在のデータを読み込んだバックアップで置き換えます。よろしいですか？')) return;
        state = normalize(data);
        save();
        timer.duration = timer.remaining = state.settings.timerSec || 90;
        timerRender();
        toast('インポートしました', 'success');
        renderTab(view.tab);
      } catch (e) {
        toast('読み込めませんでした：' + e.message, 'error');
      }
    };
    reader.readAsText(file);
  }

  // ====================================================================
  // イベント
  // ====================================================================
  const actions = {
    // 共通：日付移動
    'date-prev': (b) => shiftDate(b.dataset.k, -1),
    'date-next': (b) => shiftDate(b.dataset.k, 1),
    'date-today': (b) => { if (b.dataset.k === 'today') view.todayDate = today(); else view.woDate = today(); renderTab(view.tab); },

    // 今日
    'w-step': (b) => {
      const inp = $('#weightInput');
      const v = num(inp.value) + Number(b.dataset.v);
      if (setWeight(Math.round(v * 10) / 10)) buzz(8);
    },
    'w-save': () => {
      const v = num($('#weightInput').value);
      if (setWeight(v)) { toast('体重を記録しました ✓', 'success'); buzz(); }
      else toast('20〜300kg の範囲で入力してください', 'error');
    },
    'w-clear': () => {
      const day = state.days[view.todayDate];
      if (day) { day.weight = null; cleanupDay(view.todayDate); save(); renderToday(); }
    },
    meal: (b) => {
      const day = getDay(view.todayDate, true);
      const v = b.dataset.v;
      day.meal = day.meal === v ? null : v;
      if (day.meal !== 'bad') day.reasons = [];
      cleanupDay(view.todayDate);
      save(); buzz();
      renderToday();
      if (day.meal === 'good') toast('◎ 節制！えらい！', 'success');
    },
    reason: (b) => {
      const day = getDay(view.todayDate, true);
      const v = b.dataset.v;
      day.reasons = day.reasons.includes(v) ? day.reasons.filter((x) => x !== v) : day.reasons.concat(v);
      save(); buzz(8);
      b.classList.toggle('sel', day.reasons.includes(v));
    },
    rule: (b) => {
      const day = getDay(view.todayDate, true);
      const i = +b.dataset.i;
      day.rules[i] = !day.rules[i];
      cleanupDay(view.todayDate);
      save(); buzz();
      renderToday();
      if (day.rules.every(Boolean)) toast('🎉 マイルール全達成！', 'success');
    },

    // 筋トレ
    'add-part': (b) => { view.addPart = b.dataset.v; renderWorkout(); },
    'add-ex': (b) => {
      const wo = getWorkout(view.woDate, true);
      const id = b.dataset.id;
      const idx = wo.entries.findIndex((e) => e.exId === id);
      if (idx >= 0) {
        toast('この種目は追加済みです');
        const card = $(`.entry[data-ei="${idx}"]`);
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      wo.entries.push({ exId: id, sets: [emptySet()] });
      save(); buzz();
      renderWorkout();
      const card = $(`.entry[data-ei="${wo.entries.length - 1}"]`);
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    },
    'del-entry': async (b) => {
      const wo = state.workouts[view.woDate];
      const en = wo.entries[+b.dataset.ei];
      const ex = exById(en.exId);
      const hasData = ex && en.sets.some((s) => validSet(ex, s));
      if (hasData && !await ask(`「${ex.name}」の記録を削除しますか？`)) return;
      wo.entries.splice(+b.dataset.ei, 1);
      cleanupWorkout(view.woDate);
      save(); renderWorkout();
    },
    'copy-prev': async (b) => {
      const wo = state.workouts[view.woDate];
      const en = wo.entries[+b.dataset.ei];
      const prev = prevRecord(en.exId, view.woDate);
      if (!prev) return;
      const ex = exById(en.exId);
      const hasData = en.sets.some((s) => validSet(ex, s));
      if (hasData && !await ask('入力済みのセットを前回の内容で置き換えますか？')) return;
      en.sets = prev.sets.map(copySet);
      save(); buzz();
      renderWorkout();
      toast(`前回の${prev.sets.length}セットをコピーしました`);
    },
    'add-set': (b) => {
      const wo = state.workouts[view.woDate];
      const en = wo.entries[+b.dataset.ei];
      const last = en.sets[en.sets.length - 1];
      en.sets.push(last ? copySet(last) : emptySet());
      save(); buzz(8);
      renderWorkout();
    },
    'del-set': (b) => {
      const wo = state.workouts[view.woDate];
      const en = wo.entries[+b.dataset.ei];
      en.sets.splice(+b.dataset.si, 1);
      save(); renderWorkout();
    },
    'set-done': (b) => {
      ensureAudio();
      const ei = +b.dataset.ei, si = +b.dataset.si;
      const wo = state.workouts[view.woDate];
      const en = wo.entries[ei];
      const ex = exById(en.exId);
      const s = en.sets[si];
      if (!s.done && !validSet(ex, s)) { toast('先に数値を入力してください', 'error'); return; }
      s.done = !s.done;
      save();
      const kinds = updateSetRow(ei, si) || [];
      if (s.done) {
        buzz(25);
        if (kinds.length) toast(`🏆 PR更新！ ${ex.name}（${kinds.join('・')}）`, 'pr');
        else toast(`✓ ${ex.name} ${si + 1}セット目 完了`);
        if (state.settings.autoTimer) timerRestart();
      }
      // 今週の回数などに影響するので、部位チップのみ再描画は不要（タブ切替時に更新）
    },
    'goto-settings-ex': () => { switchTab('settings'); const t = $('#exMaster'); if (t) t.scrollIntoView(); },
    'goto-settings': () => switchTab('settings'),

    // タイマー
    't-toggle': () => (timer.running ? timerPause() : timerStart()),
    't-reset': () => timerReset(),
    't-preset': (b) => timerPreset(+b.dataset.v),
    't-adj': (b) => timerAdjust(+b.dataset.v),
    't-auto': () => {
      state.settings.autoTimer = !state.settings.autoTimer; save(); timerRender();
      toast(state.settings.autoTimer ? 'セット完了で自動スタート：ON' : '自動スタート：OFF');
      if (view.tab === 'settings') renderSettings();
    },

    // 分析
    'w-range': (b) => { view.wRange = b.dataset.v; renderAnalysis(); },
    'cal-prev': () => shiftMonth(-1),
    'cal-next': () => shiftMonth(1),
    'cal-sel': (b) => {
      view.calSel = view.calSel === b.dataset.d ? null : b.dataset.d;
      $('#calWrap').innerHTML = calendarHtml();
    },
    'edit-workout': (b) => { view.woDate = b.dataset.d; switchTab('workout'); },
    'edit-day': (b) => { view.todayDate = b.dataset.d; switchTab('today'); },

    // 設定
    'toggle-auto': () => { state.settings.autoTimer = !state.settings.autoTimer; save(); timerRender(); renderSettings(); },
    'del-ex': async (b) => {
      const ex = exById(b.dataset.id);
      if (!ex) return;
      const used = Object.values(state.workouts).some((w) => w.entries.some((e) => e.exId === ex.id));
      if (!await ask(used ? `「${ex.name}」を削除すると、この種目の過去の記録も削除されます。よろしいですか？` : `「${ex.name}」を削除しますか？`)) return;
      state.exercises = state.exercises.filter((e) => e.id !== ex.id);
      Object.keys(state.workouts).forEach((d) => {
        state.workouts[d].entries = state.workouts[d].entries.filter((e) => e.exId !== ex.id);
        cleanupWorkout(d);
      });
      if (view.growthEx === ex.id) view.growthEx = null;
      save(); renderSettings(); toast('削除しました');
    },
    'add-ex-master': () => {
      const name = $('#newExName').value.trim();
      if (!name) { toast('種目名を入力してください', 'error'); return; }
      const part = $('#newExPart').value;
      const tk = $('#newExType').value;
      if (state.exercises.some((e) => e.part === part && e.name === name)) { toast('同じ名前の種目があります', 'error'); return; }
      state.exercises.push({ id: uid(), part, name, type: tk.startsWith('time') ? 'time' : tk, unit: tk === 'time-min' ? 'min' : 'sec' });
      save(); renderSettings(); toast(`「${name}」を追加しました`, 'success');
    },
    'del-log': async (b) => {
      const d = b.dataset.d;
      if (!await ask(`${fmtMDW(d)} の記録（体重・食事・ルール・筋トレ）をすべて削除しますか？`)) return;
      delete state.days[d]; delete state.workouts[d];
      save(); renderSettings(); toast('削除しました');
    },
    'more-logs': () => { view.logLimit += 30; renderSettings(); },
    export: () => exportData(),
    import: () => $('#importFile').click(),
    sample: async () => {
      if (Object.keys(state.days).length + Object.keys(state.workouts).length > 0
        && !await ask('サンプルデータを投入します。現在の記録は上書きされます。よろしいですか？')) return;
      loadSample();
      toast('🧪 サンプルデータを投入しました', 'success');
      renderSettings();
    },
    wipe: async () => {
      if (!await ask('すべてのデータ（記録・設定・種目）を削除します。元に戻せません。よろしいですか？')) return;
      state = defaultState();
      save();
      timerReset();
      Object.assign(view, { todayDate: today(), woDate: today(), calSel: null, growthEx: null, logLimit: 20 });
      toast('全データを削除しました');
      renderSettings();
    },
  };

  function shiftDate(kind, n) {
    const key = kind === 'today' ? 'todayDate' : 'woDate';
    const next = addDays(view[key], n);
    if (next > today()) return;
    view[key] = next;
    renderTab(view.tab);
  }
  function shiftMonth(n) {
    const [y, m] = view.calMonth.split('-').map(Number);
    const d = new Date(y, m - 1 + n, 1);
    view.calMonth = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    $('#calWrap').innerHTML = calendarHtml();
  }

  document.addEventListener('click', (e) => {
    const nav = e.target.closest('.nav-btn');
    if (nav) { switchTab(nav.dataset.tab); return; }
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const fn = actions[b.dataset.act];
    if (fn) {
      try { Promise.resolve(fn(b, e)).catch((err) => { console.error(err); toast('エラーが発生しました', 'error'); }); } catch (err) { console.error(err); toast('エラーが発生しました', 'error'); }
    }
  });

  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'weightInput') {
      setWeight(parseFloat(t.value), false);
    } else if (t.classList.contains('set-in')) {
      const wo = state.workouts[view.woDate];
      if (!wo) return;
      const s = wo.entries[+t.dataset.ei].sets[+t.dataset.si];
      const v = parseFloat(t.value);
      s[t.dataset.f] = Number.isFinite(v) && v >= 0 ? v : '';
      saveSoon();
      updateSetRow(+t.dataset.ei, +t.dataset.si);
    } else if (t.id === 'woMemo') {
      getWorkout(view.woDate, true).memo = t.value;
      if (!t.value.trim()) cleanupWorkout(view.woDate);
      saveSoon();
    }
  });

  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'weightInput') {
      const v = parseFloat(t.value);
      if (setWeight(v)) toast('体重を記録しました ✓', 'success');
      else { toast('20〜300kg の範囲で入力してください', 'error'); renderToday(); }
    } else if (t.id === 'growthSel') {
      view.growthEx = t.value; renderAnalysis();
    } else if (t.dataset.set) {
      const k = t.dataset.set;
      const s = state.settings;
      if (k === 'goalWeight' || k === 'startWeight') {
        const v = parseFloat(t.value);
        s[k] = Number.isFinite(v) && v > 0 ? Math.round(v * 10) / 10 : null;
      } else if (k === 'weeklyGoal') s.weeklyGoal = +t.value;
      else s[k] = t.value;
      save(); toast('保存しました ✓', 'success');
    } else if (t.dataset.rule != null) {
      const v = t.value.trim();
      state.settings.rules[+t.dataset.rule] = v || DEFAULT_RULES[+t.dataset.rule];
      if (!v) t.value = state.settings.rules[+t.dataset.rule];
      save(); toast('ルールを保存しました ✓', 'success');
    } else if (t.dataset.exname) {
      const ex = exById(t.dataset.exname);
      const v = t.value.trim();
      if (ex && v) { ex.name = v; save(); toast('種目名を変更しました ✓', 'success'); } else if (ex) t.value = ex.name;
    } else if (t.dataset.extype) {
      const ex = exById(t.dataset.extype);
      if (ex) {
        ex.type = t.value.startsWith('time') ? 'time' : t.value;
        ex.unit = t.value === 'time-min' ? 'min' : 'sec';
        save(); toast('記録タイプを変更しました ✓', 'success');
      }
    } else if (t.id === 'importFile') {
      if (t.files && t.files[0]) importData(t.files[0]);
      t.value = '';
    }
  });

  // Enter で入力欄を閉じる（スマホのキーボード）
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('input.set-in, #weightInput, #newExName')) {
      if (e.target.id === 'newExName') actions['add-ex-master']();
      else e.target.blur();
    }
  });

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (view.tab === 'analysis') { drawWeightChart(); drawGrowthChart(); } }, 150);
  });

  // 日付が変わったら（アプリを開きっぱなしの場合）表示を更新
  let lastToday = today();
  setInterval(() => {
    const t = today();
    if (t !== lastToday) {
      if (view.todayDate === lastToday) view.todayDate = t;
      if (view.woDate === lastToday) view.woDate = t;
      lastToday = t; renderHeader();
      if (view.tab !== 'settings') renderTab(view.tab);
    }
  }, 60000);

  // iOS ホーム画面用アイコン（PNG を Canvas で生成）
  function makeAppleIcon() {
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 180;
      const x = c.getContext('2d');
      x.fillStyle = '#10b981'; x.fillRect(0, 0, 180, 180);
      x.fillStyle = '#fff';
      const rr = (a, b, w, h) => { x.beginPath(); if (x.roundRect) x.roundRect(a, b, w, h, 6); else x.rect(a, b, w, h); x.fill(); };
      rr(34, 72, 17, 36); rr(129, 72, 17, 36); rr(51, 62, 14, 56); rr(115, 62, 14, 56); rr(65, 84, 50, 12);
      $('#appleIcon').href = c.toDataURL('image/png');
    } catch (e) { /* noop */ }
  }

  // ====================================================================
  // 起動
  // ====================================================================
  ensureDialog();
  renderHeader();
  makeAppleIcon();
  timerRender();
  switchTab('today');

  // デバッグ・テスト用に一部を公開
  window.__yaseyou = { get state() { return state; }, view, timer, switchTab, loadSample, actions };
})();
