/*
 * dash runtime (standalone)
 * claude.ai 대시보드 런타임(dash.*)을 정적 배포용으로 대체하는 경량 구현.
 * - 데이터셋: CSV(public/data) 로드
 * - 로더: targets → /api/targets (구글 시트 CSV 프록시, 실패 시 스냅샷)
 * - 계산(calc): 입력 데이터·파라미터 변경 시 재계산(메모이즈)
 * - 그리기(draw): [data-draw=name] 요소마다 실행, 프레임 단위 일괄 처리
 * - 파라미터: URL ?query 로 유지 (공유 링크에 필터 상태 포함)
 */
(function () {
  'use strict';

  // ---------- 설정 ----------
  const DATASETS = {
    sales: 'data/sales.csv',
    events: 'data/events.csv',
    actual2026: 'data/actual2026.csv',
    sub_metrics: 'data/sub_metrics.csv',
    leading: 'data/leading.csv',
    funnel: 'data/funnel.csv',
    repeat: 'data/repeat.csv',
    ads: 'data/ads.csv',
    creatives: 'data/creatives.csv'
  };
  const LOADER_URLS = { targets: 'api/targets' };
  const STATIC_FALLBACK = { targets: 'data/targets.csv' };

  // ---------- CSV ----------
  function parseCSV(text) {
    text = String(text).replace(/^﻿/, '');
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
        else f += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(f); rows.push(row); row = []; f = '';
      } else f += c;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    const head = (rows.shift() || []).map((h) => h.trim());
    return rows.filter((r) => r.length > 1 || (r[0] || '').trim() !== '').map((r) => {
      const o = {}; head.forEach((h, i) => { o[h] = r[i] == null ? '' : r[i]; }); return o;
    });
  }

  // ---------- 상태 ----------
  const sources = {};   // id -> {status, data, message, refreshing, source}
  const calcs = {};     // id -> {inputs, fn, cache, key}
  const loaders = {};   // id -> {fn}
  const draws = {};     // name -> fn
  const onDataCbs = [];
  let params = readParams();
  let version = 0;      // 데이터·파라미터 변경 카운터

  function readParams() {
    const p = {};
    new URLSearchParams(location.search).forEach((v, k) => { p[k] = v; });
    return p;
  }
  function writeParams() {
    const u = new URL(location.href);
    u.search = '';
    Object.keys(params).forEach((k) => { if (params[k] != null && params[k] !== '') u.searchParams.set(k, params[k]); });
    history.replaceState(null, '', u.pathname + u.search + u.hash);
  }

  // ---------- 데이터 조회 ----------
  const calcState = {};
  function data(id) {
    if (sources[id]) return sources[id];
    const c = calcs[id];
    if (!c) return { status: 'loading', data: null };
    if (c.v === version && calcState[id]) return calcState[id];
    // 입력 확인
    const ins = c.inputs.map((n) => data(n));
    let st;
    const err = ins.find((s) => s.status === 'error');
    if (err) st = { status: 'error', data: null, message: err.message || '입력 데이터 오류' };
    else if (ins.some((s) => s.status !== 'ok')) st = { status: 'loading', data: null };
    else {
      try {
        const out = c.fn.apply(null, ins.map((s) => s.data));
        st = { status: 'ok', data: Array.isArray(out) ? out : (out && out.rows) || [], refreshing: ins.some((s) => s.refreshing) };
      } catch (e) {
        console.error('[dash] calc ' + id, e);
        st = { status: 'error', data: null, message: e && e.message ? e.message : String(e) };
      }
    }
    c.v = version; calcState[id] = st;
    return st;
  }

  // ---------- 그리기 ----------
  let pending = new Set(), scheduled = false, all = false;
  function schedule(name) {
    if (name) pending.add(name); else all = true;
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(flush);
  }
  const widths = new WeakMap();
  const ro = 'ResizeObserver' in window ? new ResizeObserver((entries) => {
    entries.forEach((en) => {
      const el = en.target, w = Math.round(en.contentRect.width);
      if (widths.get(el) === w) return;
      const had = widths.has(el);
      widths.set(el, w);
      if (had || w > 0) runOne(el);
    });
  }) : null;
  function runOne(el) {
    const fn = draws[el.dataset.draw];
    if (!fn) return;
    try { fn(el); } catch (e) { console.error('[dash] draw ' + el.dataset.draw, e); }
  }
  function flush() {
    scheduled = false;
    const names = all ? Object.keys(draws) : [...pending];
    pending = new Set(); all = false;
    names.forEach((n) => {
      document.querySelectorAll('[data-draw="' + n + '"]').forEach((el) => {
        if (ro && !widths.has(el) && (el.classList.contains('chart') || el.dataset.draw.startsWith('ch_'))) { ro.observe(el); }
        runOne(el);
      });
    });
    onDataCbs.forEach((cb) => { try { cb(); } catch (e) { console.error('[dash] onData', e); } });
  }
  function changed() { version++; schedule(); }

  // ---------- 로드 ----------
  async function loadDataset(id, url) {
    const prev = sources[id];
    sources[id] = prev && prev.status === 'ok' ? Object.assign({}, prev, { refreshing: true }) : { status: 'loading', data: null };
    changed();
    try {
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const rows = parseCSV(await res.text());
      sources[id] = { status: 'ok', data: rows };
    } catch (e) {
      sources[id] = { status: 'error', data: null, message: id + ' 로드 실패(' + e.message + ')' };
    }
    changed();
  }
  async function runLoader(id) {
    const L = loaders[id];
    if (!L) return;
    const prev = sources[id];
    sources[id] = prev && prev.status === 'ok' ? Object.assign({}, prev, { refreshing: true }) : { status: 'loading', data: null };
    changed();
    let text = null, src = 'live', lastErr = null;
    for (const url of [LOADER_URLS[id], STATIC_FALLBACK[id]].filter(Boolean)) {
      try {
        const res = await fetch(url + (url.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        text = await res.text();
        src = res.headers.get('x-targets-source') || (url === STATIC_FALLBACK[id] ? 'snapshot' : 'live');
        break;
      } catch (e) { lastErr = e; }
    }
    try {
      if (text == null) throw lastErr || new Error('응답 없음');
      const out = L.fn({ answer: text, items: [] });
      const rows = Array.isArray(out) ? out : out.rows;
      sources[id] = { status: 'ok', data: rows, source: src };
    } catch (e) {
      sources[id] = { status: 'error', data: null, message: e && e.message ? e.message : String(e) };
    }
    changed();
  }

  // ---------- 공개 API ----------
  window.dash = {
    calc(id, def) { calcs[id] = { inputs: def.inputs || [], fn: def.fn, v: -1, meta: def }; changed(); },
    draw(name, fn) {
      if (typeof fn === 'function') { draws[name] = fn; schedule(name); }
      else schedule(name);
    },
    data,
    params() { return Object.assign({}, params); },
    setParams(o) {
      Object.keys(o || {}).forEach((k) => { if (o[k] == null) delete params[k]; else params[k] = String(o[k]); });
      writeParams(); changed();
    },
    onData(cb) { onDataCbs.push(cb); schedule(); },
    refresh(id) {
      if (loaders[id]) return runLoader(id);
      if (DATASETS[id]) return loadDataset(id, DATASETS[id]);
    },
    setLink(id) { history.replaceState(null, '', location.pathname + location.search + '#' + id); },
    loader(id, def) { loaders[id] = def; runLoader(id); }
  };

  document.addEventListener('DOMContentLoaded', () => {
    Object.keys(DATASETS).forEach((id) => loadDataset(id, DATASETS[id]));
    schedule();
  });
  window.addEventListener('popstate', () => { params = readParams(); changed(); });
})();
