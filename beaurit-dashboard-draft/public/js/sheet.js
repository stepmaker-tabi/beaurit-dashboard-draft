/* ---------- 구글 시트 목표 연동 ---------- */
dash.loader('targets', {
  description: '구글 시트 첫 번째 탭(목표)을 CSV로 수신해 2027-01 형식의 월 행만 추출, 숫자로 변환. 합계 행·빈 행 제외.',
  fn: ({ answer, items }) => {
    const texts = [];
    const seen = new Set();
    const decode = (s) => {
      try {
        const bin = atob(s.replace(/\s+/g, ''));
        const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
        return new TextDecoder('utf-8').decode(bytes);
      } catch (e) { return null; }
    };
    const visit = (v, depth) => {
      if (v == null || depth > 8) return;
      if (typeof v === 'string') {
        texts.push(v);
        if (v.length > 40 && /^[A-Za-z0-9+/=\s]+$/.test(v)) { const d = decode(v); if (d) texts.push(d); }
        return;
      }
      if (typeof v !== 'object' || seen.has(v)) return;
      seen.add(v);
      if (Array.isArray(v)) { v.forEach((x) => visit(x, depth + 1)); return; }
      Object.keys(v).forEach((k) => visit(v[k], depth + 1));
    };
    visit(answer, 0); visit(items, 0);
    let csv = null;
    for (const t of texts) {
      const i = t.search(/(^|\n)﻿?월,/);
      if (i >= 0) { csv = t.slice(i).replace(/^\n/, '').replace(/^﻿/, ''); break; }
    }
    if (!csv) throw new Error('목표 탭 미확인: 첫 행 머리글 \'월\' 없음. 목표 탭의 첫 번째 탭 위치 확인 필요.');
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < csv.length; i++) {
      const c = csv[i];
      if (q) { if (c === '"') { if (csv[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && csv[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
      else f += c;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    const head = rows[0].map((h) => h.trim());
    const map = { '월': 'month', '상품 월 가중치': 'product_weight', '구독 월 가중치': 'sub_weight', '상품 목표(원)': 'product_target', '구독 목표(원)': 'sub_target', '전체 목표(원)': 'total_target', '상시 매출 비중 목표': 'base_share_target_pct', '메모': 'memo',
      '비행사기간 상품 목표(원)': 'offpeak_target', '행사기간 상품 목표(원)': 'peak_target',
      '토핑2 세트 목표(원)': 'pg_t2', '베이직바 세트 목표(원)': 'pg_bb', '토핑1 세트 목표(원)': 'pg_t1', '홈필라테스 세트 목표(원)': 'pg_hp', '기타·단품 목표(원)': 'pg_et',
      '코어클럽 목표(원)': 'core_target', '유료 마사지클럽 목표(원)': 'massage_target',
      '광고비 예산(원)': 'ad_budget', '목표 ROAS': 'roas_target_pct', '목표 CPA(원)': 'cpa_target', '목표 신규 고객 획득 비용(원)': 'ncac_target',
      '주간 신규 주문 목표(건)': 'new_orders_target', '옵션 추가 구매자 비율 목표': 'option_target_pct', '첫 구매 전환율 목표': 'cvr_target_pct', '유료 이용자 목표(명)': 'users_target' };
    const NUMK = ['offpeak_target', 'peak_target', 'pg_t2', 'pg_bb', 'pg_t1', 'pg_hp', 'pg_et', 'core_target', 'massage_target', 'ad_budget', 'cpa_target', 'ncac_target', 'new_orders_target', 'users_target'];
    const PCTK = ['option_target_pct', 'cvr_target_pct'];
    const keys = head.map((h) => map[h] || null);
    ['month', 'product_target', 'sub_target', 'total_target'].forEach((k) => { if (!keys.includes(k)) throw new Error('목표 탭 필수 열 누락: ' + Object.keys(map).find((h) => map[h] === k)); });
    const num = (s) => { const t = String(s || '').replace(/[,\s원]/g, ''); if (t === '') return null; const n = parseFloat(t.replace('%', '')); return isNaN(n) ? null : n; };
    const out = [];
    rows.slice(1).forEach((r) => {
      const o = {};
      keys.forEach((k, i) => { if (k) o[k] = r[i] == null ? '' : r[i].trim(); });
      const m = String(o.month || '').match(/(\d{4})\D+(\d{1,2})/);
      if (!m) return;
      o.month = m[1] + '-' + m[2].padStart(2, '0');
      ['product_weight', 'sub_weight', 'product_target', 'sub_target', 'total_target'].forEach((k) => { o[k] = num(o[k]); });
      if (o.base_share_target_pct != null) { const raw = String(o.base_share_target_pct); const n = num(raw); o.base_share_target_pct = n == null ? null : (raw.includes('%') || n > 1 ? n : n * 100); }
      NUMK.forEach((k) => { o[k] = o[k] == null ? null : num(o[k]); });
      PCTK.forEach((k) => { if (o[k] == null || o[k] === '') { o[k] = null; return; } const raw = String(o[k]); const n = num(raw); o[k] = n == null ? null : (raw.includes('%') ? n : n <= 1 ? n * 100 : n); });
      if (o.roas_target_pct == null || o.roas_target_pct === '') o.roas_target_pct = null;
      else { const raw = String(o.roas_target_pct); const n = num(raw); o.roas_target_pct = n == null ? null : (raw.includes('%') ? n : n <= 20 ? n * 100 : n); }
      out.push(o);
    });
    if (!out.length) throw new Error('목표 탭 월 행 미확인(2027-01 형식 필요)');
    return { columns: ['month', 'product_target', 'sub_target', 'total_target', 'base_share_target_pct', 'product_weight', 'sub_weight', 'memo', 'offpeak_target', 'peak_target', 'pg_t2', 'pg_bb', 'pg_t1', 'pg_hp', 'pg_et', 'core_target', 'massage_target', 'ad_budget', 'roas_target_pct', 'cpa_target', 'ncac_target', 'new_orders_target', 'option_target_pct', 'cvr_target_pct', 'users_target'], rows: out };
  }
});

dash.calc('target_year', {
  title: '연간 목표 합계 (구글 시트)',
  description: '시트 목표 탭의 월 목표를 더한 연간 상품·구독·전체 목표',
  inputs: ['targets'],
  fn: (targets) => [{
    total: targets.reduce((s, t) => s + (+t.total_target || 0), 0),
    product: targets.reduce((s, t) => s + (+t.product_target || 0), 0),
    sub: targets.reduce((s, t) => s + (+t.sub_target || 0), 0),
    months: targets.length
  }]
});

(function () {
  function yDraw(name, field) {
    dash.draw(name, (el) => {
      const s = dash.data('target_year');
      if (s.status === 'error') { el.textContent = '불러오지 못함'; return; }
      el.textContent = s.status === 'ok' && s.data && s.data[0] ? BT.eok(s.data[0][field]) : '—';
    });
  }
  yDraw('y_total', 'total'); yDraw('y_product', 'product'); yDraw('y_sub', 'sub');
  dash.draw('s_target', (el) => {
    const k = dash.data('sub_kpi');
    el.textContent = k.status === 'ok' && k.data && k.data[0] ? BT.eok(k.data[0].sub_target) : '—';
  });
  dash.draw('k_base_t', (el) => {
    const k = dash.data('kpi');
    el.textContent = k.status === 'ok' && k.data && k.data[0] && k.data[0].base_target_pct != null ? BT.pct(k.data[0].base_target_pct) : '미입력';
  });
  let lastData = null, lastAt = null;
  dash.draw('tg_status', (el) => {
    const s = dash.data('targets');
    el.classList.remove('is-err', 'is-ok');
    if (s.status === 'loading') { el.textContent = '목표 데이터 수신 중'; return; }
    if (s.status === 'error') { el.classList.add('is-err'); el.textContent = '목표 시트 로드 실패: ' + (s.message || ''); return; }
    if (s.refreshing) { el.textContent = '목표 데이터 갱신 중'; return; }
    if (s.status === 'ok') {
      if (s.data !== lastData) { lastData = s.data; lastAt = new Date(); }
      el.classList.add('is-ok');
      const src = s.source === 'snapshot' ? ' · 스냅샷' : '';
      el.textContent = '목표 반영 완료 · ' + s.data.length + '개월 · ' + lastAt.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) + ' 기준' + src;
      return;
    }
    el.textContent = '—';
  });
  document.querySelectorAll('.bt #refresh-targets').forEach((b) => b.addEventListener('click', () => { dash.refresh('targets'); }));
  dash.onData(() => {
    const s = dash.data('targets');
    document.querySelectorAll('.bt #refresh-targets').forEach((b) => { b.disabled = s.status === 'loading' || !!s.refreshing; });
    const k = dash.data('kpi');
    const a = k.status === 'ok' && k.data && k.data[0] ? k.data[0].attain_pct : null;
    document.querySelectorAll('.bt [data-draw="k_attain"], .bt [data-draw="tk_attain"]').forEach((el) => { el.style.color = a == null ? '' : (a >= 100 ? BT.C.g : BT.C.red); });
    const sk = dash.data('sub_kpi');
    const sa = sk.status === 'ok' && sk.data && sk.data[0] ? sk.data[0].attain_pct : null;
    document.querySelectorAll('.bt [data-draw="s_attain"]').forEach((el) => { el.style.color = sa == null ? '' : (sa >= 100 ? BT.C.g : BT.C.red); });
  });
})();
