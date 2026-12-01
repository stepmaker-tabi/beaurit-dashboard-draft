/* ---------- 목표 모니터링 ---------- */
window.MN = (function () {
  const SPLITS = {
    type: [
      { k: 'prod', label: '상품', color: '#2563EB' },
      { k: 'sub', label: '구독', color: '#93C5FD' }
    ],
    period: [
      { k: 'off', label: '비행사기간 상품', color: '#2563EB' },
      { k: 'peak', label: '행사기간 상품', color: '#F87171' },
      { k: 'sub', label: '구독', color: '#93C5FD' }
    ],
    product: [
      { k: 't2', label: '토핑2 세트', color: '#1E3A8A', product: '토핑2 세트' },
      { k: 'bb', label: '베이직바 세트', color: '#2563EB', product: '베이직바 세트' },
      { k: 't1', label: '토핑1 세트', color: '#60A5FA', product: '토핑1 세트' },
      { k: 'hp', label: '홈필라테스 세트', color: '#93C5FD', product: '홈필라테스 세트' },
      { k: 'et', label: '기타·단품', color: '#BFDBFE', product: '기타·단품' },
      { k: 'sub', label: '구독', color: '#CBD5E1' }
    ]
  };
  const UNIT_LABEL = { week: '주간', month: '월간', cum: '누적' };
  const SPLIT_LABEL = { type: '상품 + 구독', period: '행사·비행사기간', product: '상품군' };
  function P() {
    const p = dash.params() || {};
    return {
      unit: ['week', 'month', 'cum'].includes(p.mn_unit) ? p.mn_unit : 'month',
      split: ['type', 'period', 'product'].includes(p.mn_split) ? p.mn_split : 'type',
      off: p.mn_off != null && p.mn_off !== '' && !isNaN(p.mn_off) ? +p.mn_off : 50,
      sel: p.mn_sel || ''
    };
  }
  const iso = (d) => d.toISOString().slice(0, 10);
  const addDays = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const dim = (m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate();
  const md = (s) => (+s.slice(5, 7)) + '/' + (+s.slice(8));
  function segOf(r, split) {
    if (r.rev_type === '구독') return 'sub';
    if (split === 'type') return 'prod';
    if (split === 'period') return r.period === '행사' ? 'peak' : 'off';
    const s = SPLITS.product.find((x) => x.product === r.product);
    return s ? s.k : 'et';
  }
  // 월별 구분 목표. hasTarget=false 이면 구분별 목표 없음(상품군)
  function monthTargets(t, split, off) {
    const prod = +t.product_target || 0, sub = +t.sub_target || 0, total = +t.total_target || prod + sub;
    if (split === 'type') return { prod, sub, _total: total, _src: 'sheet' };
    if (split === 'period') {
      const b = t.base_share_target_pct;
      let o, src;
      if (t.offpeak_target != null && t.offpeak_target !== '' && !isNaN(t.offpeak_target)) { o = +t.offpeak_target; src = 'sheet'; }
      else if (b != null && b !== '' && !isNaN(b)) { o = Math.min(prod, Math.max(0, total * (+b) / 100 - sub)); src = 'sheet'; }
      else { o = prod * off / 100; src = 'assume'; }
      const pk = t.peak_target != null && t.peak_target !== '' && !isNaN(t.peak_target) && src === 'sheet' ? +t.peak_target : prod - o;
      return { off: o, peak: pk, sub, _total: total, _src: src };
    }
    const r = { sub, _prod: prod, _total: total, _src: 'sheet' };
    ['t2', 'bb', 't1', 'hp', 'et'].forEach((k) => { const v = t['pg_' + k]; if (v != null && v !== '' && !isNaN(v)) r[k] = +v; });
    return r;
  }
  return { SPLITS, UNIT_LABEL, SPLIT_LABEL, P, addDays, dim, md, segOf, monthTargets, iso };
})();

dash.calc('mn_rows', {
  title: '목표 대비 실적 (기간 단위 · 구분별)',
  description: '주간·월간·누적 단위로 구분별 목표와 실적. 목표는 구글 시트 목표 탭의 월 목표를 일할 계산해 데이터 마지막 날짜까지만 반영(진행 중 기간은 경과일 기준). 행사·비행사 구분 목표: 시트의 상시 매출 비중 목표 입력 시 (전체 목표 × 비중 - 구독 목표)를 비행사기간 상품 목표로 사용, 미입력 시 상품 목표 × 가정 비중. 상품군은 구분별 목표 없이 상품 목표 대비 기여도로 표시. 전역 필터 미적용',
  inputs: ['sales', 'targets'],
  fn: (sales, targets) => {
    const p = MN.P();
    const segs = MN.SPLITS[p.split];
    if (!sales.length) return [];
    const asof = sales.reduce((m, r) => (r.date > m ? r.date : m), '');
    const start = '2027-01-01';
    const tm = {};
    targets.forEach((t) => { tm[t.month] = MN.monthTargets(t, p.split, p.off); });
    // 일별 실적 집계
    const day = {};
    sales.forEach((r) => {
      if (r.date < start || r.date > asof) return;
      const d = day[r.date] || (day[r.date] = {});
      const k = MN.segOf(r, p.split);
      d[k] = (d[k] || 0) + (+r.revenue);
    });
    // 기간 목록
    const periods = [];
    if (p.unit === 'week') {
      let w = BT.monday(start);
      while (w <= asof) {
        const e = MN.addDays(w, 6);
        periods.push({ period: w, label: MN.md(w > start ? w : start) + '~' + MN.md(e < asof ? e : asof), from: w < start ? start : w, to: e < asof ? e : asof, partial: e > asof });
        w = MN.addDays(w, 7);
      }
    } else {
      const last = asof.slice(0, 7);
      BT.MONTHS.filter((m) => m <= last).forEach((m) => {
        const e = m + '-' + String(MN.dim(m)).padStart(2, '0');
        periods.push({ period: m, label: '2027년 ' + BT.mlabel(m) + (p.unit === 'cum' ? ' 누적' : ''), from: p.unit === 'cum' ? start : m + '-01', to: e < asof ? e : asof, partial: e > asof });
      });
    }
    const sum = (from, to) => {
      const a = {}, t = {};
      let tt = 0, tp = 0;
      for (let d = from; d <= to; d = MN.addDays(d, 1)) {
        const x = day[d] || {};
        Object.keys(x).forEach((k) => { a[k] = (a[k] || 0) + x[k]; });
        const mt = tm[d.slice(0, 7)];
        if (!mt) continue;
        const f = 1 / MN.dim(d.slice(0, 7));
        segs.forEach((s) => { if (mt[s.k] != null) t[s.k] = (t[s.k] || 0) + mt[s.k] * f; });
        tt += mt._total * f;
        if (mt._prod != null) tp += mt._prod * f;
      }
      return { a, t, tt, tp };
    };
    return periods.map((pr) => {
      const { a, t, tt, tp } = sum(pr.from, pr.to);
      const o = { period: pr.period, label: pr.label, from: pr.from, to: pr.to, partial: pr.partial, unit: p.unit, split: p.split };
      let ta = 0;
      segs.forEach((s) => {
        const av = a[s.k] || 0; ta += av;
        o['a_' + s.k] = av;
        o['t_' + s.k] = t[s.k] != null ? t[s.k] : null;
        o['p_' + s.k] = t[s.k] ? av / t[s.k] * 100 : null;
      });
      if (p.split === 'product') {
        const pa = segs.filter((s) => s.k !== 'sub').reduce((s, x) => s + (a[x.k] || 0), 0);
        segs.forEach((s) => { if (s.k !== 'sub') o['c_' + s.k] = tp ? (a[s.k] || 0) / tp * 100 : null; });
        o.a_prod = pa; o.t_prod = tp; o.p_prod = tp ? pa / tp * 100 : null;
      }
      o.total_target = tt; o.total_actual = ta;
      o.total_pct = tt ? ta / tt * 100 : null;
      o.gap = ta - tt;
      return o;
    });
  }
});

dash.calc('mn_seg', {
  title: '선택 기간 구분별 달성 현황',
  description: '선택 기간(미선택 시 최근 기간)의 구분별 목표·실적·달성률·실적 구성비. 상품군은 구분별 목표 대신 상품 목표 대비 기여도',
  inputs: ['mn_rows', 'targets'],
  fn: (rows, targets) => {
    const p = MN.P();
    if (!rows.length) return [];
    const r = rows.find((x) => x.period === p.sel) || rows[rows.length - 1];
    const segs = MN.SPLITS[p.split];
    const assume = p.split === 'period' && !targets.some((t) => (t.base_share_target_pct != null && t.base_share_target_pct !== '' && !isNaN(t.base_share_target_pct)) || (t.offpeak_target != null && t.offpeak_target !== ''));
    const out = segs.map((s) => ({
      period: r.period, label: r.label, segment: s.k, name: s.label, color: s.color,
      target: r['t_' + s.k], actual: r['a_' + s.k], pct: r['p_' + s.k],
      contrib_pct: r['c_' + s.k] != null ? r['c_' + s.k] : null,
      share_pct: r.total_actual ? r['a_' + s.k] / r.total_actual * 100 : null,
      assumed: assume && s.k !== 'sub'
    }));
    if (p.split === 'product') out.unshift({ period: r.period, label: r.label, segment: 'prod', name: '상품 합계', color: '#2563EB', target: r.t_prod, actual: r.a_prod, pct: r.p_prod, contrib_pct: null, share_pct: r.total_actual ? r.a_prod / r.total_actual * 100 : null, assumed: false });
    out.push({ period: r.period, label: r.label, segment: 'total', name: '전체', color: '#111827', target: r.total_target, actual: r.total_actual, pct: r.total_pct, contrib_pct: null, share_pct: 100, assumed: false });
    return out;
  }
});

dash.calc('mn_kpi', {
  title: '목표 모니터링 요약',
  description: '선택 기간(미선택 시 최근 기간)의 전체 목표·실적·달성률·차이와 직전 기간 대비 달성률 변화. 진행 중 기간은 경과일 기준 목표',
  inputs: ['mn_rows'],
  fn: (rows) => {
    const p = MN.P();
    if (!rows.length) return [];
    let i = rows.findIndex((x) => x.period === p.sel);
    if (i < 0) i = rows.length - 1;
    const r = rows[i], prev = rows[i - 1];
    const below = MN.SPLITS[p.split].filter((s) => r['p_' + s.k] != null && r['p_' + s.k] < 100).map((s) => s.label);
    if (p.split === 'product' && r.p_prod != null && r.p_prod < 100) below.unshift('상품 합계');
    return [{
      period: r.period, label: r.label, partial: r.partial, unit: p.unit,
      target: r.total_target, actual: r.total_actual, pct: r.total_pct, gap: r.gap,
      d_pct_pp: prev && prev.total_pct != null && r.total_pct != null ? r.total_pct - prev.total_pct : null,
      prev_label: prev ? prev.label : null,
      below: below.join(', ')
    }];
  }
});

(function () {
  const one = (id) => { const d = dash.data(id); return d.status === 'ok' && d.data && d.data[0] ? d.data[0] : null; };
  const pctColor = (v) => (v == null ? '' : v >= 100 ? BT.C.g : BT.C.red);
  const sgnEok = (v) => (v == null ? '—' : (v < 0 ? '-' : '+') + BT.eok(Math.abs(v)));

  // 단위·구분 버튼, 가정 비중 선택
  document.querySelectorAll('.bt [data-mn-set]').forEach((b) => b.addEventListener('click', () => {
    const o = {}; o[b.dataset.mnSet] = b.dataset.mnVal;
    if (b.dataset.mnSet === 'mn_unit') o.mn_sel = null;
    dash.setParams(o);
  }));
  document.querySelectorAll('.bt select[data-mn]').forEach((s) => s.addEventListener('change', () => { const o = {}; o[s.dataset.mn] = s.value || null; dash.setParams(o); }));
  dash.onData(() => {
    const p = MN.P();
    document.querySelectorAll('.bt [data-mn-set]').forEach((b) => { b.setAttribute('aria-pressed', p[b.dataset.mnSet.slice(3)] === b.dataset.mnVal ? 'true' : 'false'); });
    document.querySelectorAll('.bt select[data-mn]').forEach((s) => { if (document.activeElement !== s) s.value = String(p[s.dataset.mn.slice(3)]); });
    const t = dash.data('targets');
    const hasSheet = t.status === 'ok' && t.data.some((x) => (x.base_share_target_pct != null && x.base_share_target_pct !== '' && !isNaN(x.base_share_target_pct)) || (x.offpeak_target != null && x.offpeak_target !== ''));
    document.querySelectorAll('.bt #mn-assume').forEach((el) => { el.hidden = p.split !== 'period' || hasSheet; });
  });

  // 요약 타일
  function tile(name, fn) {
    dash.draw(name, (el) => {
      const d = dash.data('mn_kpi'); BT.settle(el, d);
      if (d.status === 'error') { el.textContent = '데이터 로드 실패'; return; }
      const r = one('mn_kpi'); fn(el, r);
    });
  }
  tile('mn_t_target', (el, r) => { el.textContent = r ? BT.eok(r.target) : '—'; });
  tile('mn_t_actual', (el, r) => { el.textContent = r ? BT.eok(r.actual) : '—'; });
  tile('mn_t_pct', (el, r) => { el.textContent = r ? BT.pct(r.pct) : '—'; el.style.color = r ? pctColor(r.pct) : ''; });
  tile('mn_t_gap', (el, r) => { el.textContent = r ? sgnEok(r.gap) : '—'; el.style.color = r && r.gap != null ? (r.gap >= 0 ? BT.C.g : BT.C.red) : ''; });
  dash.draw('mn_t_period', (el) => {
    const r = one('mn_kpi');
    el.textContent = r ? r.label + (r.partial ? ' · 진행 중(경과일 기준 목표)' : '') : '—';
  });
  dash.draw('mn_t_delta', (el) => {
    const r = one('mn_kpi');
    if (!r || r.d_pct_pp == null) { el.textContent = '직전 기간 없음'; el.style.color = ''; return; }
    el.textContent = '직전 기간 대비 ' + (r.d_pct_pp >= 0 ? '+' : '') + r.d_pct_pp.toFixed(1) + '%p';
    el.style.color = r.d_pct_pp >= 0 ? BT.C.g : BT.C.red;
  });
  dash.draw('mn_t_below', (el) => {
    const r = one('mn_kpi');
    el.textContent = !r ? '—' : r.below ? '목표 미달 구분: ' + r.below : '구분별 목표 모두 달성 또는 목표 미설정';
  });
  dash.draw('mn_caption', (el) => {
    const p = MN.P();
    const base = p.unit === 'week' ? '주 시작일(월요일) 기준, 월 목표를 일할 계산해 주간 목표 산출.' : p.unit === 'month' ? '월 목표는 구글 시트 목표 탭 기준.' : '1월 1일부터 각 월말까지 누적. 연간 목표 대비가 아닌 동기간 누적 목표 대비.';
    const sp = p.split === 'product' ? ' 상품군은 시트에 구분별 목표가 없어 실적 구성과 상품 목표 대비 기여도로 표시.' : p.split === 'period' ? ' 행사·비행사기간 목표는 시트 상시 매출 비중 목표 기준(미입력 시 가정 비중 적용).' : '';
    el.textContent = '막대는 구분별 실적, 빨간 점선은 기간 전체 목표. 막대 또는 표의 행 선택 시 아래 구분별 달성 현황 갱신. ' + base + sp;
  });

  // 범례
  dash.draw('mn_legend', (el) => {
    const p = MN.P();
    el.replaceChildren();
    MN.SPLITS[p.split].forEach((s) => { const sp = document.createElement('span'); sp.style.setProperty('--c', s.color); sp.textContent = s.label; el.appendChild(sp); });
    const t = document.createElement('span'); t.className = 'dash'; t.style.setProperty('--c', '#DC2626'); t.textContent = '전체 목표'; el.appendChild(t);
  });

  // 누적 막대 + 목표선
  dash.draw('ch_mn', (el) => {
    const st = dash.data('mn_rows');
    if (st.status === 'error') { BT.failBox(el, '목표 대비 실적 데이터 로드 실패'); return; }
    if (st.status !== 'ok' || !st.data) { el.replaceChildren(); return; }
    const rows = st.data;
    if (!rows.length) { BT.emptyMsg(el, '데이터 없음'); return; }
    const p = MN.P(); const segs = MN.SPLITS[p.split];
    const sel = (rows.find((x) => x.period === p.sel) || rows[rows.length - 1]).period;
    const W = el.clientWidth || 600, H = 300, m = { t: 24, r: 8, b: 30, l: 56 };
    el.replaceChildren(); const tip = BT.tipBox(el);
    const svg = d3.select(el).insert('svg', ':first-child').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', MN.UNIT_LABEL[p.unit] + ' 구분별 실적 누적 막대와 전체 목표');
    const x = d3.scaleBand().domain(rows.map((d) => d.period)).range([m.l, W - m.r]).padding(rows.length > 12 ? 0.2 : 0.35);
    const mx = d3.max(rows, (d) => Math.max(d.total_actual, d.total_target || 0)) || 1;
    const y = d3.scaleLinear().domain([0, mx * 1.12]).nice(5).range([H - m.b, m.t]);
    const fmtY = (v) => (v === 0 ? '0' : v >= 1e8 ? (v / 1e8).toFixed(v >= 1e9 ? 0 : 1) + '억' : Math.round(v / 1e4).toLocaleString('ko-KR') + '만');
    svg.append('g').selectAll('line').data(y.ticks(5)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', (d) => y(d)).attr('y2', (d) => y(d)).attr('stroke', BT.C.g7);
    svg.append('g').selectAll('text').data(y.ticks(5)).join('text').attr('x', m.l - 8).attr('y', (d) => y(d) + 4).attr('text-anchor', 'end').text(fmtY);
    const every = Math.max(1, Math.ceil(rows.length / Math.max(2, Math.floor((W - m.l) / 56))));
    svg.append('g').selectAll('text').data(rows.filter((d, i) => i % every === 0)).join('text').attr('x', (d) => x(d.period) + x.bandwidth() / 2).attr('y', H - 10).attr('text-anchor', 'middle')
      .text((d) => (p.unit === 'week' ? MN.md(d.from) : BT.mlabel(d.period)));
    rows.forEach((d) => {
      let y0 = 0;
      const g = svg.append('g').attr('opacity', d.period === sel ? 1 : 0.55);
      segs.forEach((s) => {
        const v = d['a_' + s.k] || 0;
        if (v <= 0) return;
        g.append('rect').attr('x', x(d.period)).attr('width', x.bandwidth()).attr('y', y(y0 + v)).attr('height', Math.max(0, y(y0) - y(y0 + v))).attr('fill', s.color);
        y0 += v;
      });
      if (d.partial) g.append('rect').attr('x', x(d.period)).attr('width', x.bandwidth()).attr('y', y(y0)).attr('height', Math.max(0, y(0) - y(y0))).attr('fill', 'none').attr('stroke', '#6B7280').attr('stroke-dasharray', '3 2');
    });
    svg.append('g').selectAll('line').data(rows.filter((d) => d.total_target)).join('line')
      .attr('x1', (d) => x(d.period) - 3).attr('x2', (d) => x(d.period) + x.bandwidth() + 3).attr('y1', (d) => y(d.total_target)).attr('y2', (d) => y(d.total_target))
      .attr('stroke', BT.C.red).attr('stroke-width', 2).attr('stroke-dasharray', '4 3');
    if (x.bandwidth() >= 26) {
      svg.append('g').selectAll('text').data(rows.filter((d) => d.total_pct != null)).join('text')
        .attr('x', (d) => x(d.period) + x.bandwidth() / 2).attr('y', (d) => y(Math.max(d.total_actual, d.total_target || 0)) - 6).attr('text-anchor', 'middle')
        .style('font-size', '11px').style('font-weight', 700).style('fill', (d) => pctColor(d.total_pct)).text((d) => Math.round(d.total_pct) + '%');
    }
    svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (d) => x(d.period) - x.step() * x.paddingInner() / 2).attr('width', x.step()).attr('y', m.t).attr('height', H - m.t - m.b).attr('fill', 'transparent').style('cursor', 'pointer')
      .on('pointermove', (ev, d) => {
        const [px, py] = d3.pointer(ev, el);
        const lines = [d.label + (d.partial ? ' (진행 중)' : '')];
        segs.slice().reverse().forEach((s) => { lines.push(s.label + ' ' + BT.eok(d['a_' + s.k]) + (d['t_' + s.k] != null ? ' / 목표 ' + BT.eok(d['t_' + s.k]) + ' (' + BT.pct(d['p_' + s.k]) + ')' : '')); });
        lines.push('전체 ' + BT.eok(d.total_actual) + ' / 목표 ' + BT.eok(d.total_target) + ' (' + BT.pct(d.total_pct) + ')');
        BT.showTip(el, tip, lines, px, py);
      })
      .on('pointerleave', () => { tip.hidden = true; })
      .on('click', (ev, d) => dash.setParams({ mn_sel: d.period === MN.P().sel ? null : d.period }));
  });

  // 표 머리 · 본문
  function cols(split, pg) {
    const segs = MN.SPLITS[split];
    const c = [];
    c.push({ f: 'total_target', h: '전체 목표', g: 'total', strong: true }); c.push({ f: 'total_actual', h: '전체 실적', g: 'total' });
    c.push({ f: 'total_pct', h: '달성률', g: 'total', pct: true, rate: true }); c.push({ f: 'gap', h: '차이', g: 'total', gap: true });
    if (split === 'product') {
      if (pg) segs.filter((s) => s.k !== 'sub').forEach((s) => { c.push({ f: 't_' + s.k, h: s.label + ' 목표', g: s.k, strong: true }); c.push({ f: 'a_' + s.k, h: '실적', g: s.k }); c.push({ f: 'p_' + s.k, h: '달성률', g: s.k, pct: true, rate: true }); });
      else segs.filter((s) => s.k !== 'sub').forEach((s) => { c.push({ f: 'a_' + s.k, h: s.label + ' 실적', g: s.k }); c.push({ f: 'c_' + s.k, h: '기여도', g: s.k, pct: true, sub: true }); });
      c.push({ f: 't_prod', h: '상품 목표', g: 'prod', strong: true }); c.push({ f: 'a_prod', h: '상품 실적', g: 'prod' }); c.push({ f: 'p_prod', h: '달성률', g: 'prod', pct: true, rate: true });
      c.push({ f: 't_sub', h: '구독 목표', g: 'sub', strong: true }); c.push({ f: 'a_sub', h: '구독 실적', g: 'sub' }); c.push({ f: 'p_sub', h: '달성률', g: 'sub', pct: true, rate: true });
    } else {
      segs.forEach((s) => { c.push({ f: 't_' + s.k, h: s.label + ' 목표', g: s.k, strong: true }); c.push({ f: 'a_' + s.k, h: '실적', g: s.k }); c.push({ f: 'p_' + s.k, h: '달성률', g: s.k, pct: true, rate: true }); });
    }
    return c;
  }
  dash.draw('mn_head', (tr) => {
    const p = MN.P();
    tr.replaceChildren();
    const th0 = document.createElement('th'); th0.dataset.field = 'label'; th0.textContent = p.unit === 'week' ? '주' : p.unit === 'month' ? '월' : '누적 기준월'; tr.appendChild(th0);
    let prevG = null;
    const md = dash.data('mn_rows');
    const pg = md.status === 'ok' && md.data && md.data.some((x) => x.t_t2 != null);
    cols(p.split, pg).forEach((c) => {
      const th = document.createElement('th'); th.className = 'r' + (c.g !== prevG ? ' mn-gs' : ''); th.dataset.field = c.f; th.textContent = c.h; tr.appendChild(th); prevG = c.g;
    });
  });
  dash.draw('mn_body', (tb) => {
    const st = dash.data('mn_rows');
    tb.replaceChildren();
    const p = MN.P(); const cs = cols(p.split, st.status === 'ok' && st.data && st.data.some((x) => x.t_t2 != null));
    if (st.status === 'error') { const td = tb.insertRow().insertCell(); td.colSpan = cs.length + 1; td.textContent = '목표 대비 실적 데이터 로드 실패'; td.style.color = '#DC2626'; return; }
    if (st.status !== 'ok' || !st.data) return;
    const rows = st.data;
    const sel = (rows.find((x) => x.period === p.sel) || rows[rows.length - 1] || {}).period;
    rows.slice().reverse().forEach((r) => {
      const tr = tb.insertRow(); tr.dataset.key = encodeURIComponent(r.period);
      tr.className = 'mn-row' + (r.period === sel ? ' is-sel' : '');
      const c0 = tr.insertCell(); c0.textContent = r.label + (r.partial ? ' *' : '');
      let prevG = null;
      cs.forEach((c) => {
        const td = tr.insertCell(); td.className = 'r num' + (c.g !== prevG ? ' mn-gs' : '') + (c.sub ? ' muted' : ''); prevG = c.g;
        const v = r[c.f];
        if (c.gap) { td.textContent = sgnEok(v); td.style.color = v == null ? '' : v >= 0 ? BT.C.g : BT.C.red; }
        else if (c.pct) { td.textContent = BT.pct(v); if (c.rate) { td.style.color = pctColor(v); td.style.fontWeight = '700'; } }
        else td.textContent = BT.eok(v);
      });
      tr.addEventListener('click', () => dash.setParams({ mn_sel: r.period === MN.P().sel ? null : r.period }));
    });
  });

  // 구분별 달성 현황(불릿)
  dash.draw('mn_seg_title', (el) => {
    const d = dash.data('mn_seg');
    el.textContent = d.status === 'ok' && d.data && d.data[0] ? d.data[0].label + ' 구분별 달성 현황' : '구분별 달성 현황';
  });
  dash.draw('ch_mn_seg', (el) => {
    const st = dash.data('mn_seg');
    if (st.status === 'error') { BT.failBox(el, '구분별 달성 데이터 로드 실패'); return; }
    if (st.status !== 'ok' || !st.data) { el.replaceChildren(); return; }
    const rows = st.data;
    if (!rows.length) { BT.emptyMsg(el, '데이터 없음'); return; }
    el.replaceChildren(); const tip = BT.tipBox(el);
    const W = el.clientWidth || 600, rh = 44, m = { t: 4, r: 210, b: 4, l: 132 };
    const H = m.t + m.b + rows.length * rh;
    const svg = d3.select(el).insert('svg', ':first-child').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', '구분별 목표 대비 실적 막대');
    const mx = d3.max(rows.filter((d) => d.segment !== 'total'), (d) => Math.max(d.actual || 0, d.target || 0)) || 1;
    const x = d3.scaleLinear().domain([0, mx * 1.05]).range([m.l, W - m.r]);
    const xt = d3.scaleLinear().domain([0, Math.max(rows[rows.length - 1].actual || 0, rows[rows.length - 1].target || 0) * 1.05 || 1]).range([m.l, W - m.r]);
    const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (d, i) => 'translate(0,' + (m.t + i * rh) + ')');
    const sx = (d) => (d.segment === 'total' ? xt : x);
    g.filter((d) => d.segment === 'total').append('line').attr('x1', 0).attr('x2', W).attr('y1', 1).attr('y2', 1).attr('stroke', BT.C.g7);
    g.append('text').attr('x', m.l - 12).attr('y', rh / 2 + 4).attr('text-anchor', 'end').style('fill', '#111827').style('font-size', '13px').style('font-weight', (d) => (d.segment === 'total' || d.segment === 'prod' ? 700 : 400)).text((d) => d.name);
    g.filter((d) => d.target != null).append('rect').attr('x', m.l).attr('y', 10).attr('height', rh - 20).attr('rx', 3).attr('width', (d) => Math.max(1, sx(d)(d.target) - m.l)).attr('fill', '#F1F5F9').attr('stroke', BT.C.g6);
    g.append('rect').attr('x', m.l).attr('y', 15).attr('height', rh - 30).attr('rx', 2).attr('width', (d) => Math.max(1, sx(d)(d.actual || 0) - m.l)).attr('fill', (d) => d.color);
    g.filter((d) => d.target != null).append('line').attr('x1', (d) => sx(d)(d.target)).attr('x2', (d) => sx(d)(d.target)).attr('y1', 6).attr('y2', rh - 6).attr('stroke', BT.C.red).attr('stroke-width', 2);
    g.append('text').attr('x', W - m.r + 12).attr('y', rh / 2 + 4).style('font-size', '12px').style('fill', '#374151')
      .text((d) => d.target != null ? BT.eok(d.actual) + ' / ' + BT.eok(d.target) + (d.assumed ? ' (가정)' : '') : BT.eok(d.actual) + ' · 상품 목표 기여 ' + BT.pct(d.contrib_pct));
    g.filter((d) => d.pct != null).append('text').attr('x', W - 4).attr('y', rh / 2 + 4).attr('text-anchor', 'end').style('font-size', '13px').style('font-weight', 700).style('fill', (d) => pctColor(d.pct)).text((d) => BT.pct(d.pct));
    g.append('rect').attr('x', 0).attr('width', W).attr('y', 0).attr('height', rh).attr('fill', 'transparent')
      .on('pointermove', (ev, d) => {
        const [px, py] = d3.pointer(ev, el);
        const l = [d.name, '실적 ' + BT.eok(d.actual) + ' (구성비 ' + BT.pct(d.share_pct) + ')'];
        if (d.target != null) l.push('목표 ' + BT.eok(d.target) + (d.assumed ? ' · 가정 비중 적용' : '') + ' · 달성률 ' + BT.pct(d.pct));
        else if (d.contrib_pct != null) l.push('구분 목표 미설정 · 상품 목표 대비 기여도 ' + BT.pct(d.contrib_pct));
        BT.showTip(el, tip, l, px, py);
      })
      .on('pointerleave', () => { tip.hidden = true; });
  });
})();
