
window.BT = (function () {
  const MONTHS = ['2027-01','2027-02','2027-03','2027-04','2027-05','2027-06','2027-07','2027-08','2027-09','2027-10','2027-11','2027-12'];
  const C = { g: '#DBFF59', g4: '#9EA4AA', g5: '#72787F', g6: '#454C53', g7: '#26282B' };
  function P() {
    const p = dash.params() || {};
    return { f_month: p.f_month || '', f_rev: p.f_rev || '', f_period: p.f_period || '', f_cust: p.f_cust || '', f_channel: p.f_channel || '', f_product: p.f_product || '', dim: p.dim || 'channel', view: p.view || 'month' };
  }
  function pass(r, p, skip) {
    skip = skip || [];
    if (!skip.includes('month') && p.f_month && r.date.slice(0, 7) !== p.f_month) return false;
    if (!skip.includes('rev') && p.f_rev && r.rev_type !== p.f_rev) return false;
    if (!skip.includes('period') && p.f_period && r.period !== p.f_period) return false;
    if (!skip.includes('cust') && p.f_cust && r.cust !== p.f_cust) return false;
    if (!skip.includes('channel') && p.f_channel && r.channel !== p.f_channel) return false;
    if (!skip.includes('product') && p.f_product && r.product !== p.f_product) return false;
    return true;
  }
  function narrow(p) { return !!(p.f_period || p.f_cust || p.f_channel || p.f_product); }
  function eok(v) {
    if (v == null || isNaN(v)) return '—';
    const a = Math.abs(v);
    if (a >= 1e8) return (v / 1e8).toFixed(2) + '억';
    if (a >= 1e4) return Math.round(v / 1e4).toLocaleString('ko-KR') + '만';
    return Math.round(v).toLocaleString('ko-KR') + '원';
  }
  function won(v) { return v == null || isNaN(v) ? '—' : Math.round(v).toLocaleString('ko-KR') + '원'; }
  function pct(v) { return v == null || isNaN(v) ? '—' : (+v).toFixed(1) + '%'; }
  function n(v) { return v == null || v === '' || isNaN(v) ? '—' : Math.round(+v).toLocaleString('ko-KR'); }
  function monday(iso) {
    const d = new Date(iso + 'T00:00:00Z'); const w = (d.getUTCDay() + 6) % 7;
    d.setUTCDate(d.getUTCDate() - w); return d.toISOString().slice(0, 10);
  }
  function mlabel(m) { return (+m.slice(5)) + '월'; }
  function settle(el, st) {
    if (st.status !== 'loading') el.classList.remove('dash-skeleton');
  }
  function tipBox(el) {
    let t = el.querySelector('.tip');
    if (!t) { t = document.createElement('div'); t.className = 'tip'; t.hidden = true; el.appendChild(t); }
    return t;
  }
  function showTip(el, t, html, x, y) {
    t.replaceChildren();
    html.forEach((line, i) => { const s = document.createElement('div'); if (i === 0) { const b = document.createElement('b'); b.textContent = line; s.appendChild(b); } else s.textContent = line; t.appendChild(s); });
    t.hidden = false;
    const w = el.clientWidth, tw = t.offsetWidth;
    t.style.left = Math.max(0, Math.min(w - tw, x - tw / 2)) + 'px';
    t.style.top = Math.max(0, y - t.offsetHeight - 12) + 'px';
  }
  function failBox(el, msg) {
    el.replaceChildren(); const d = document.createElement('div'); d.className = 'errbox'; d.textContent = msg; el.appendChild(d);
  }
  function emptyMsg(el, msg) {
    el.replaceChildren(); const d = document.createElement('p'); d.className = 'muted'; d.textContent = msg; el.appendChild(d);
  }
  return { MONTHS, C, P, pass, narrow, eok, won, pct, n, monday, mlabel, settle, tipBox, showTip, failBox, emptyMsg };
})();


/* ---------- 계산 ---------- */
dash.calc('kpi', {
  title: '핵심 지표 (선택 기간)',
  description: '필터를 반영한 누적 매출, 같은 기간 목표, 달성률, 상시 매출 비중(가정), 구독 매출',
  inputs: ['sales', 'targets'],
  fn: (sales, targets) => {
    const p = BT.P();
    const months = [...new Set(sales.map((r) => r.date.slice(0, 7)))].sort();
    const inMonths = p.f_month ? [p.f_month] : months;
    let cum = 0, sub = 0, all = 0, base = 0;
    sales.forEach((r) => {
      const v = +r.revenue;
      if (BT.pass(r, p)) { cum += v; if (r.rev_type === '구독') sub += v; }
      if (BT.pass(r, p, ['period'])) { all += v; if (r.rev_type === '구독' || r.period === '비행사') base += v; }
    });
    const key = p.f_rev === '상품' ? 'product_target' : p.f_rev === '구독' ? 'sub_target' : 'total_target';
    const target = targets.filter((t) => inMonths.includes(t.month)).reduce((s, t) => s + (+t[key]), 0);
    const ok = !BT.narrow(p);
    const bt = targets.filter((t) => inMonths.includes(t.month) && t.base_share_target_pct != null && t.base_share_target_pct !== '').map((t) => +t.base_share_target_pct);
    const base_target_pct = bt.length ? bt.reduce((s, v) => s + v, 0) / bt.length : null;
    return [{ base_target_pct, cum_rev: cum, cum_target: ok ? target : null, attain_pct: ok && target ? cum / target * 100 : null, base_share_pct: all ? base / all * 100 : null, sub_rev: sub, months: inMonths.join(',') }];
  }
});

dash.calc('monthly', {
  title: '월별 실적 · 목표 · 2026 같은 달',
  description: '필터(기간 제외)를 반영한 2027 월별 매출, 매출유형에 맞는 월 목표, 2026 같은 달 실제 매출',
  inputs: ['sales', 'targets', 'actual2026'],
  fn: (sales, targets, actual2026) => {
    const p = BT.P();
    const by = {};
    sales.forEach((r) => { if (BT.pass(r, p, ['month'])) { const m = r.date.slice(0, 7); by[m] = (by[m] || 0) + (+r.revenue); } });
    const key = p.f_rev === '상품' ? 'product_target' : p.f_rev === '구독' ? 'sub_target' : 'total_target';
    const nar = BT.narrow(p);
    let ca = 0, ct = 0;
    return BT.MONTHS.map((m) => {
      const t = targets.find((x) => x.month === m);
      const prevRow = actual2026.find((x) => x.month === '2026-' + m.slice(5));
      let prev = null;
      if (prevRow && !nar) prev = p.f_rev === '상품' ? (+prevRow.revenue) - (+prevRow.core_revenue) : p.f_rev === '구독' ? +prevRow.core_revenue : +prevRow.revenue;
      const actual = by[m] != null ? by[m] : null;
      const target = t && !nar ? +t[key] : null;
      ct += target || 0; if (actual != null) ca += actual;
      return { month: m, actual, target, prev, cum_actual: actual != null ? ca : null, cum_target: target != null ? ct : null };
    });
  }
});

dash.calc('tree', {
  title: '매출 분해 (레이어별)',
  description: '필터를 반영한 매출을 상품: 기간유형 > 고객유형 > 채널, 구독: 고객유형 > 상품 순서로 나눈 값',
  inputs: ['sales'],
  fn: (sales) => {
    const p = BT.P();
    const levels = { '상품': ['period', 'cust', 'channel'], '구독': ['cust', 'product'] };
    const nodes = {}; let total = 0;
    sales.forEach((r) => {
      if (!BT.pass(r, p)) return;
      const v = +r.revenue, o = +r.orders; total += v;
      const parts = [r.rev_type].concat(levels[r.rev_type].map((k) => r[k]));
      for (let i = 1; i <= parts.length; i++) {
        const path = parts.slice(0, i).join(' > ');
        const nd = nodes[path] || (nodes[path] = { path, level: i - 1, label: parts[i - 1], revenue: 0, orders: 0, leaf: i === parts.length });
        nd.revenue += v; nd.orders += o;
      }
    });
    return Object.values(nodes).map((d) => Object.assign(d, { share_pct: total ? d.revenue / total * 100 : 0 }));
  }
});

dash.calc('bydim', {
  title: '기준별 매출',
  description: '필터를 반영한 매출을 고른 기준(채널·상품군·고객유형·기간유형)으로 나눈 값',
  inputs: ['sales'],
  fn: (sales) => {
    const p = BT.P(); const by = {}; let total = 0;
    sales.forEach((r) => { if (!BT.pass(r, p)) return; const k = r[p.dim]; by[k] = (by[k] || 0) + (+r.revenue); total += +r.revenue; });
    return Object.entries(by).map(([key, revenue]) => ({ key, revenue, share_pct: total ? revenue / total * 100 : 0 })).sort((a, b) => b.revenue - a.revenue);
  }
});

dash.calc('weekly', {
  title: '주간 상품 매출 (행사 / 비행사)',
  description: '고객유형·채널·상품군 필터를 반영한 주간 상품 매출을 행사기간과 비행사기간으로 나눈 값',
  inputs: ['sales'],
  fn: (sales) => {
    const p = BT.P(); const by = {};
    sales.forEach((r) => {
      if (r.rev_type !== '상품' || !BT.pass(r, p, ['month', 'rev', 'period'])) return;
      const w = BT.monday(r.date); const d = by[w] || (by[w] = { week: w, offpeak: 0, peak: 0 });
      if (r.period === '행사') d.peak += +r.revenue; else d.offpeak += +r.revenue;
    });
    return Object.values(by).sort((a, b) => a.week < b.week ? -1 : 1);
  }
});

dash.calc('events_rev', {
  title: '행사·공구별 기간 매출',
  description: '행사 일정표의 시작~종료일에 들어온 전체 매출과 인플루언서 채널 매출',
  inputs: ['events', 'sales'],
  fn: (events, sales) => events.map((e) => {
    let revenue = 0, infl = 0;
    sales.forEach((r) => { if (r.date >= e.start && r.date <= e.end) { revenue += +r.revenue; if (r.channel === '인플루언서') infl += +r.revenue; } });
    return { name: e.name, type: e.type, start: e.start, end: e.end, revenue, infl_rev: infl };
  })
});

dash.calc('sub_monthly', {
  title: '월별 구독 매출',
  description: '코어클럽·유료 마사지클럽 월 매출과 구독 월 목표',
  inputs: ['sales', 'targets'],
  fn: (sales, targets) => {
    const by = {};
    sales.forEach((r) => {
      if (r.rev_type !== '구독') return;
      const m = r.date.slice(0, 7); const d = by[m] || (by[m] = { month: m, core: 0, massage: 0 });
      if (r.product === '코어클럽') d.core += +r.revenue; else d.massage += +r.revenue;
    });
    return Object.values(by).sort((a, b) => a.month < b.month ? -1 : 1).map((d) => {
      const t = targets.find((x) => x.month === d.month);
      return Object.assign(d, { total: d.core + d.massage, target: t ? +t.sub_target : null });
    });
  }
});

dash.calc('sub_kpi', {
  title: '구독 최근 월 요약',
  description: '가장 최근 월의 구독 매출, 월 목표 대비, 유료 이용자 합계',
  inputs: ['sub_monthly', 'sub_metrics'],
  fn: (sub_monthly, sub_metrics) => {
    const last = sub_monthly[sub_monthly.length - 1];
    if (!last) return [];
    const users = sub_metrics.filter((r) => r.month === last.month).reduce((s, r) => s + (+r.paying_users), 0);
    return [{ month: last.month, sub_rev: last.total, attain_pct: last.target ? last.total / last.target * 100 : null, users_total: users }];
  }
});

dash.calc('leading_calc', {
  title: '주간 선행 지표',
  description: '주간 신규 주문 수, Meta·Google 광고비 ÷ 두 채널 신규 주문 수, 옵션 추가 구매자 비율, 첫 구매 전환율',
  inputs: ['leading', 'sales'],
  fn: (leading, sales) => {
    const by = {};
    sales.forEach((r) => {
      if (r.rev_type !== '상품' || r.cust !== '신규') return;
      const w = BT.monday(r.date); const d = by[w] || (by[w] = { all: 0, paid: 0 });
      d.all += +r.orders; if (r.channel === 'Meta' || r.channel === 'Google') d.paid += +r.orders;
    });
    return leading.map((l) => {
      const d = by[l.week] || { all: 0, paid: 0 };
      const spend = (+l.meta_spend) + (+l.google_spend);
      return { week: l.week, new_orders: d.all, cac: d.paid ? spend / d.paid : null, option_attach_pct: +l.option_attach_pct, lp_cvr_pct: +l.lp_cvr_pct, spend };
    });
  }
});


/* ---------- 탭 · 필터 ---------- */
(function () {
  function open(id) {
    document.querySelectorAll('.bt [data-section]').forEach((s) => { s.hidden = s.id !== id; });
    document.querySelectorAll('.bt .tab').forEach((b) => { b.setAttribute('aria-selected', b.dataset.tab === id ? 'true' : 'false'); });
    const fl = document.querySelectorAll('.bt #filters');
    fl.forEach((f) => { f.hidden = !(id === 'overview' || id === 'product'); });
    dash.setLink(id);
  }
  document.querySelectorAll('.bt .tab').forEach((b) => b.addEventListener('click', () => open(b.dataset.tab)));
  const h = (location.hash || '').slice(1);
  if (h && document.getElementById(h) && document.getElementById(h).hasAttribute('data-section')) open(h);
  document.querySelectorAll('.bt select[data-filter]:not([data-draw])').forEach((s) => {
    s.addEventListener('change', () => { const o = {}; o[s.dataset.filter] = s.value || null; dash.setParams(o); });
  });
  document.querySelectorAll('.bt #reset').forEach((b) => b.addEventListener('click', () => {
    dash.setParams({ f_month: null, f_rev: null, f_period: null, f_cust: null, f_channel: null, f_product: null });
  }));
  dash.onData(() => {
    const p = BT.P();
    document.querySelectorAll('.bt select[data-filter]:not([data-draw])').forEach((s) => {
      if (document.activeElement === s) return;
      const v = p[s.dataset.filter]; s.value = v == null ? '' : v;
    });
  });
  let shown = [];
  window.addEventListener('beforeprint', () => { shown = []; document.querySelectorAll('.bt [data-section]').forEach((s) => { if (s.hidden) { shown.push(s); s.hidden = false; } }); });
  window.addEventListener('afterprint', () => { shown.forEach((s) => { s.hidden = true; }); shown = []; });
})();

dash.draw('f_month', (sel) => {
  const s = dash.data('sales');
  const months = s.status === 'ok' ? [...new Set(s.data.map((r) => r.date.slice(0, 7)))].sort() : [];
  sel.replaceChildren(new Option('전체 (누적)', ''), ...months.map((m) => new Option('2027년 ' + BT.mlabel(m), m)));
  sel.value = BT.P().f_month;
  sel.onchange = () => dash.setParams({ f_month: sel.value || null });
});
