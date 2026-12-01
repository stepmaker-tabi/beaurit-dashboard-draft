/* ---------- 탭 · 필터 ---------- */
(function () {
  function open(id) {
    document.querySelectorAll('.bt [data-section]').forEach((s) => { s.hidden = s.id !== id; });
    document.querySelectorAll('.bt .tab').forEach((b) => { b.setAttribute('aria-selected', b.dataset.tab === id ? 'true' : 'false'); });
    document.querySelectorAll('.bt #filters').forEach((f) => { f.hidden = !(id === 'overview' || id === 'product'); });
    dash.setLink(id);
  }
  document.querySelectorAll('.bt .tab').forEach((b) => b.addEventListener('click', () => { open(b.dataset.tab); window.scrollTo({ top: 0 }); }));
  const h = (location.hash || '').slice(1);
  const he = h ? document.getElementById(h) : null;
  if (he && he.hasAttribute('data-section')) open(h);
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


/* ---------- 숫자 ---------- */
function kpiDraw(name, field, fmt, alt) {
  dash.draw(name, (el) => {
    const k = dash.data('kpi'); BT.settle(el, k);
    if (k.status === 'error') { el.textContent = '불러오지 못함'; return; }
    if (k.status !== 'ok' || !k.data || !k.data[0]) { el.textContent = '—'; return; }
    const v = k.data[0][field];
    el.textContent = v == null && alt ? alt : fmt(v);
  });
}
kpiDraw('tk_cum', 'cum_rev', BT.eok);
kpiDraw('tk_attain', 'attain_pct', BT.pct, '비교 불가(세부 필터 적용 중)');
kpiDraw('tk_base', 'base_share_pct', BT.pct);
kpiDraw('k_cum', 'cum_rev', BT.eok);
kpiDraw('k_target', 'cum_target', BT.eok);
kpiDraw('k_attain', 'attain_pct', BT.pct);
kpiDraw('k_base', 'base_share_pct', BT.pct);
kpiDraw('k_sub', 'sub_rev', BT.eok);
dash.draw('k_period', (el) => {
  const k = dash.data('kpi');
  if (k.status !== 'ok' || !k.data || !k.data[0]) { el.textContent = '—'; return; }
  const ms = k.data[0].months.split(',').filter(Boolean);
  el.textContent = ms.length > 1 ? '2027년 ' + BT.mlabel(ms[0]) + '~' + BT.mlabel(ms[ms.length - 1]) + ' 누적' : ms.length ? '2027년 ' + BT.mlabel(ms[0]) : '—';
});
dash.draw('k_attain_note', (el) => {
  const k = dash.data('kpi');
  if (k.status !== 'ok' || !k.data || !k.data[0]) { el.textContent = '—'; return; }
  el.textContent = k.data[0].attain_pct == null ? '기간유형·고객유형·채널·상품군 필터를 걸면 목표가 없어 비교하지 않아요' : '누적 매출 ÷ 같은 기간 목표';
});
function subDraw(name, field, fmt) {
  dash.draw(name, (el) => {
    const k = dash.data('sub_kpi'); BT.settle(el, k);
    if (k.status === 'error') { el.textContent = '불러오지 못함'; return; }
    if (k.status !== 'ok' || !k.data || !k.data[0]) { el.textContent = '—'; return; }
    el.textContent = fmt(k.data[0][field]);
  });
}
subDraw('s_rev', 'sub_rev', BT.eok);
subDraw('s_attain', 'attain_pct', BT.pct);
subDraw('s_users', 'users_total', (v) => BT.n(v) + '명');
dash.draw('s_users_t', (el) => {
  const t = dash.data('targets'), k = dash.data('sub_kpi');
  const m = k.status === 'ok' && k.data && k.data[0] ? k.data[0].month : null;
  const row = t.status === 'ok' && t.data ? t.data.find((x) => x.month === m) || t.data[0] : null;
  const v = row && row.users_target != null && row.users_target !== '' ? +row.users_target : null;
  const u = k.status === 'ok' && k.data && k.data[0] ? k.data[0].users_total : null;
  el.textContent = v == null ? '목표 미입력' : '목표 ' + BT.n(v) + '명 · 달성률 ' + (u == null ? '—' : BT.pct(u / v * 100));
});
dash.draw('s_month', (el) => {
  const k = dash.data('sub_kpi');
  el.textContent = k.status === 'ok' && k.data && k.data[0] ? '2027년 ' + BT.mlabel(k.data[0].month) + ' 기준' : '—';
});


/* ---------- 월별 차트 ---------- */
dash.draw('ch_monthly', (el) => {
  const st = dash.data('monthly');
  if (st.status === 'error') { BT.failBox(el, '월별 매출을 불러오지 못했어요.'); return; }
  if (st.status !== 'ok' || !st.data) { el.replaceChildren(); return; }
  const cum = BT.P().view === 'cum';
  const rows = st.data;
  const W = el.clientWidth || 600, H = 280, m = { t: 16, r: 8, b: 28, l: 52 };
  el.replaceChildren();
  const tip = BT.tipBox(el);
  const svg = d3.select(el).insert('svg', ':first-child').attr('width', W).attr('height', H).attr('role', 'img')
    .attr('aria-label', cum ? '2027 누적 매출과 누적 목표' : '2027 월별 매출, 2026 같은 달 매출, 월 목표');
  const x = d3.scaleBand().domain(rows.map((d) => d.month)).range([m.l, W - m.r]).padding(0.25);
  const vals = rows.flatMap((d) => cum ? [d.cum_actual, d.cum_target] : [d.actual, d.prev, d.target]).filter((v) => v != null);
  const y = d3.scaleLinear().domain([0, (d3.max(vals) || 1) * 1.1]).nice().range([H - m.b, m.t]);
  svg.append('g').selectAll('line').data(y.ticks(5)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', (d) => y(d)).attr('y2', (d) => y(d)).attr('stroke', BT.C.g7);
  svg.append('g').selectAll('text').data(y.ticks(5)).join('text').attr('x', m.l - 8).attr('y', (d) => y(d) + 4).attr('text-anchor', 'end').text((d) => d === 0 ? '0' : (d / 1e8).toFixed(cum ? 0 : 1) + '억');
  const step = W < 460 ? 2 : 1;
  svg.append('g').selectAll('text').data(rows.filter((d, i) => i % step === 0)).join('text').attr('x', (d) => x(d.month) + x.bandwidth() / 2).attr('y', H - 8).attr('text-anchor', 'middle').text((d) => BT.mlabel(d.month));
  const sel = BT.P().f_month;
  if (!cum) {
    const bw = x.bandwidth() / 2;
    svg.append('g').selectAll('rect').data(rows.filter((d) => d.prev != null)).join('rect').attr('x', (d) => x(d.month)).attr('width', bw - 2).attr('y', (d) => y(d.prev)).attr('height', (d) => y(0) - y(d.prev)).attr('fill', BT.C.g6);
    svg.append('g').selectAll('rect').data(rows.filter((d) => d.actual != null)).join('rect').attr('x', (d) => x(d.month) + bw).attr('width', bw - 2).attr('y', (d) => y(d.actual)).attr('height', (d) => y(0) - y(d.actual)).attr('fill', BT.C.g).attr('opacity', (d) => !sel || d.month === sel ? 1 : 0.35);
    const tg = rows.filter((d) => d.target != null);
    svg.append('g').selectAll('line').data(tg).join('line').attr('x1', (d) => x(d.month) - 3).attr('x2', (d) => x(d.month) + x.bandwidth() + 3).attr('y1', (d) => y(d.target)).attr('y2', (d) => y(d.target)).attr('stroke', BT.C.g4).attr('stroke-width', 2).attr('stroke-dasharray', '4 3');
  } else {
    const cx = (d) => x(d.month) + x.bandwidth() / 2;
    const t = rows.filter((d) => d.cum_target != null), a = rows.filter((d) => d.cum_actual != null);
    svg.append('path').datum(t).attr('fill', 'none').attr('stroke', BT.C.g4).attr('stroke-width', 2).attr('stroke-dasharray', '4 3').attr('d', d3.line().x(cx).y((d) => y(d.cum_target)));
    svg.append('path').datum(a).attr('fill', 'none').attr('stroke', BT.C.g).attr('stroke-width', 3).attr('d', d3.line().x(cx).y((d) => y(d.cum_actual)));
    svg.append('g').selectAll('circle').data(a).join('circle').attr('cx', cx).attr('cy', (d) => y(d.cum_actual)).attr('r', 3.5).attr('fill', BT.C.g);
  }
  svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (d) => x(d.month) - x.step() * x.paddingInner() / 2).attr('width', x.step()).attr('y', m.t).attr('height', H - m.t - m.b).attr('fill', 'transparent')
    .on('pointermove', (ev, d) => {
      const [px, py] = d3.pointer(ev, el);
      const lines = cum
        ? ['2027년 ' + BT.mlabel(d.month) + ' 누적', '실적 ' + BT.eok(d.cum_actual), '목표 ' + BT.eok(d.cum_target)]
        : ['2027년 ' + BT.mlabel(d.month), '실적(샘플) ' + BT.eok(d.actual), '2026 같은 달 ' + BT.eok(d.prev), '목표 ' + BT.eok(d.target)];
      BT.showTip(el, tip, lines, px, py);
    })
    .on('pointerleave', () => { tip.hidden = true; });
});


/* ---------- 매출 분해 트리 ---------- */
(function () {
  const open = new Set(['상품', '구독']);
  dash.draw('tree', (tb) => {
    const st = dash.data('tree');
    tb.replaceChildren();
    if (st.status === 'error') { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = 4; td.textContent = '매출 분해를 불러오지 못했어요.'; td.style.color = '#FF5C5C'; return; }
    if (st.status !== 'ok' || !st.data) return;
    const rows = st.data;
    if (!rows.length) { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = 4; td.className = 'muted'; td.textContent = '선택한 조건에 해당하는 매출이 없어요.'; return; }
    const kids = {};
    rows.forEach((r) => { const par = r.path.split(' > ').slice(0, -1).join(' > '); (kids[par] = kids[par] || []).push(r); });
    Object.values(kids).forEach((a) => a.sort((p, q) => q.revenue - p.revenue));
    const walk = (par) => (kids[par] || []).forEach((r) => {
      const tr = tb.insertRow(); tr.className = 'lv' + r.level; tr.dataset.key = encodeURIComponent(r.path);
      const c0 = tr.insertCell(); c0.style.paddingLeft = (12 + r.level * 24) + 'px';
      if (!r.leaf) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'tree-btn'; b.setAttribute('aria-expanded', open.has(r.path) ? 'true' : 'false');
        const car = document.createElement('span'); car.className = 'car'; car.textContent = open.has(r.path) ? '−' : '+';
        const lb = document.createElement('span'); lb.textContent = r.label;
        b.append(car, lb);
        b.addEventListener('click', () => { if (open.has(r.path)) open.delete(r.path); else open.add(r.path); dash.draw('tree'); });
        c0.appendChild(b);
      } else { const lb = document.createElement('span'); lb.style.paddingLeft = '22px'; lb.textContent = r.label; c0.appendChild(lb); }
      const c1 = tr.insertCell(); c1.className = 'r num'; c1.textContent = BT.eok(r.revenue);
      const c2 = tr.insertCell(); c2.className = 'r num';
      const bar = document.createElement('span'); bar.className = 'bar-in'; bar.style.width = Math.max(1, Math.round(r.share_pct * 0.8)) + 'px';
      if (r.level === 0) bar.style.background = '#9EA4AA';
      const t = document.createElement('span'); t.textContent = BT.pct(r.share_pct);
      c2.append(bar, t);
      const c3 = tr.insertCell(); c3.className = 'r num'; c3.textContent = BT.n(r.orders);
      if (!r.leaf && open.has(r.path)) walk(r.path);
    });
    walk('');
  });
})();


/* ---------- 상품 탭 ---------- */
dash.draw('ch_weekly', (el) => {
  const st = dash.data('weekly');
  if (st.status === 'error') { BT.failBox(el, '주간 매출을 불러오지 못했어요.'); return; }
  if (st.status !== 'ok' || !st.data) { el.replaceChildren(); return; }
  const rows = st.data;
  if (!rows.length) { BT.emptyMsg(el, '선택한 조건에 해당하는 상품 매출이 없어요.'); return; }
  const W = el.clientWidth || 600, H = 280, m = { t: 16, r: 12, b: 28, l: 52 };
  el.replaceChildren(); const tip = BT.tipBox(el);
  const svg = d3.select(el).insert('svg', ':first-child').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', '주간 상품 매출, 비행사기간과 행사기간');
  const x = d3.scalePoint().domain(rows.map((d) => d.week)).range([m.l + 6, W - m.r - 6]);
  const y = d3.scaleLinear().domain([0, d3.max(rows, (d) => Math.max(d.offpeak, d.peak)) * 1.1 || 1]).nice().range([H - m.b, m.t]);
  svg.append('g').selectAll('line').data(y.ticks(5)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', (d) => y(d)).attr('y2', (d) => y(d)).attr('stroke', BT.C.g7);
  svg.append('g').selectAll('text').data(y.ticks(5)).join('text').attr('x', m.l - 8).attr('y', (d) => y(d) + 4).attr('text-anchor', 'end').text((d) => d === 0 ? '0' : (d / 1e8).toFixed(1) + '억');
  const every = Math.max(1, Math.ceil(rows.length / Math.max(2, Math.floor((W - m.l) / 70))));
  svg.append('g').selectAll('text').data(rows.filter((d, i) => i % every === 0)).join('text').attr('x', (d) => x(d.week)).attr('y', H - 8).attr('text-anchor', 'middle').text((d) => (+d.week.slice(5, 7)) + '/' + (+d.week.slice(8)));
  svg.append('path').datum(rows).attr('fill', 'none').attr('stroke', BT.C.g5).attr('stroke-width', 2).attr('d', d3.line().x((d) => x(d.week)).y((d) => y(d.peak)));
  svg.append('path').datum(rows).attr('fill', 'none').attr('stroke', BT.C.g).attr('stroke-width', 3).attr('d', d3.line().x((d) => x(d.week)).y((d) => y(d.offpeak)));
  svg.append('g').selectAll('circle').data(rows).join('circle').attr('cx', (d) => x(d.week)).attr('cy', (d) => y(d.offpeak)).attr('r', 3).attr('fill', BT.C.g);
  const stepW = rows.length > 1 ? x(rows[1].week) - x(rows[0].week) : W;
  svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (d) => x(d.week) - stepW / 2).attr('width', stepW).attr('y', m.t).attr('height', H - m.t - m.b).attr('fill', 'transparent')
    .on('pointermove', (ev, d) => { const [px, py] = d3.pointer(ev, el); BT.showTip(el, tip, [d.week + ' 주', '비행사기간 ' + BT.eok(d.offpeak), '행사기간 ' + BT.eok(d.peak)], px, py); })
    .on('pointerleave', () => { tip.hidden = true; });
});

dash.draw('ch_dim', (el) => {
  const st = dash.data('bydim');
  if (st.status === 'error') { BT.failBox(el, '기준별 매출을 불러오지 못했어요.'); return; }
  if (st.status !== 'ok' || !st.data) { el.replaceChildren(); return; }
  const rows = st.data;
  if (!rows.length) { BT.emptyMsg(el, '선택한 조건에 해당하는 매출이 없어요.'); return; }
  el.replaceChildren();
  const svg0 = d3.select(el).insert('svg', ':first-child');
  const probe = svg0.append('g');
  const widest = d3.max(rows, (d) => { const t = probe.append('text').text(d.key); const w = t.node().getComputedTextLength(); return w; }) || 60;
  probe.remove();
  const W = el.clientWidth || 600, rh = 34, m = { t: 4, r: 120, b: 4, l: Math.min(140, widest + 16) };
  const H = m.t + m.b + rows.length * rh;
  const svg = svg0.attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', '고른 기준별 매출 막대');
  const x = d3.scaleLinear().domain([0, d3.max(rows, (d) => d.revenue) || 1]).range([m.l, W - m.r]);
  const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (d, i) => 'translate(0,' + (m.t + i * rh) + ')');
  g.append('text').attr('x', m.l - 10).attr('y', rh / 2 + 4).attr('text-anchor', 'end').style('fill', '#C9CDD2').style('font-size', '13px').text((d) => d.key);
  g.append('rect').attr('x', m.l).attr('y', 7).attr('height', rh - 14).attr('width', (d) => Math.max(1, x(d.revenue) - m.l)).attr('fill', (d, i) => i === 0 ? BT.C.g : BT.C.g6);
  g.append('text').attr('x', (d) => x(d.revenue) + 8).attr('y', rh / 2 + 4).style('fill', '#fff').style('font-size', '12px').text((d) => BT.eok(d.revenue) + ' · ' + BT.pct(d.share_pct));
});

dash.draw('ev_tbody', (tb) => {
  const st = dash.data('events_rev');
  tb.replaceChildren();
  if (st.status === 'error') { const td = tb.insertRow().insertCell(); td.colSpan = 6; td.textContent = '행사 매출을 불러오지 못했어요.'; td.style.color = '#FF5C5C'; return; }
  if (st.status !== 'ok' || !st.data) return;
  st.data.forEach((r) => {
    const tr = tb.insertRow(); tr.dataset.key = encodeURIComponent(r.name);
    [r.name, r.type, r.start, r.end].forEach((v) => { tr.insertCell().textContent = v; });
    const a = tr.insertCell(); a.className = 'r num'; a.textContent = BT.eok(r.revenue);
    const b = tr.insertCell(); b.className = 'r num'; b.textContent = BT.eok(r.infl_rev);
  });
});


/* ---------- 구독 탭 ---------- */
dash.draw('ch_sub', (el) => {
  const st = dash.data('sub_monthly');
  if (st.status === 'error') { BT.failBox(el, '구독 매출을 불러오지 못했어요.'); return; }
  if (st.status !== 'ok' || !st.data) { el.replaceChildren(); return; }
  const rows = st.data;
  const W = el.clientWidth || 600, H = 260, m = { t: 16, r: 8, b: 28, l: 56 };
  el.replaceChildren(); const tip = BT.tipBox(el);
  const svg = d3.select(el).insert('svg', ':first-child').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', '월별 구독 매출(코어클럽, 유료 마사지클럽)과 월 목표');
  const x = d3.scaleBand().domain(rows.map((d) => d.month)).range([m.l, W - m.r]).padding(0.4);
  const y = d3.scaleLinear().domain([0, d3.max(rows, (d) => Math.max(d.total, d.target || 0)) * 1.1 || 1]).nice().range([H - m.b, m.t]);
  svg.append('g').selectAll('line').data(y.ticks(5)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', (d) => y(d)).attr('y2', (d) => y(d)).attr('stroke', BT.C.g7);
  svg.append('g').selectAll('text').data(y.ticks(5)).join('text').attr('x', m.l - 8).attr('y', (d) => y(d) + 4).attr('text-anchor', 'end').text((d) => d === 0 ? '0' : Math.round(d / 1e4).toLocaleString('ko-KR') + '만');
  svg.append('g').selectAll('text').data(rows).join('text').attr('x', (d) => x(d.month) + x.bandwidth() / 2).attr('y', H - 8).attr('text-anchor', 'middle').text((d) => BT.mlabel(d.month));
  svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (d) => x(d.month)).attr('width', x.bandwidth()).attr('y', (d) => y(d.core)).attr('height', (d) => y(0) - y(d.core)).attr('fill', BT.C.g5);
  svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (d) => x(d.month)).attr('width', x.bandwidth()).attr('y', (d) => y(d.total)).attr('height', (d) => y(d.core) - y(d.total)).attr('fill', BT.C.g);
  svg.append('g').selectAll('line').data(rows.filter((d) => d.target != null)).join('line').attr('x1', (d) => x(d.month) - 8).attr('x2', (d) => x(d.month) + x.bandwidth() + 8).attr('y1', (d) => y(d.target)).attr('y2', (d) => y(d.target)).attr('stroke', BT.C.g4).attr('stroke-width', 2).attr('stroke-dasharray', '4 3');
  svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (d) => x(d.month) - x.step() * 0.2).attr('width', x.step()).attr('y', m.t).attr('height', H - m.t - m.b).attr('fill', 'transparent')
    .on('pointermove', (ev, d) => { const [px, py] = d3.pointer(ev, el); BT.showTip(el, tip, ['2027년 ' + BT.mlabel(d.month), '코어클럽 ' + BT.eok(d.core), '유료 마사지클럽 ' + BT.eok(d.massage), '합계 ' + BT.eok(d.total) + ' / 목표 ' + BT.eok(d.target)], px, py); })
    .on('pointerleave', () => { tip.hidden = true; });
});

dash.draw('sub_tbody', (tb) => {
  const st = dash.data('sub_metrics');
  tb.replaceChildren();
  if (st.status === 'error') { const td = tb.insertRow().insertCell(); td.colSpan = 6; td.textContent = '유지 지표를 불러오지 못했어요.'; td.style.color = '#FF5C5C'; return; }
  if (st.status !== 'ok') return;
  st.data.forEach((r) => {
    const tr = tb.insertRow(); tr.dataset.key = encodeURIComponent(r.month) + ',' + encodeURIComponent(r.product);
    tr.insertCell().textContent = '2027년 ' + BT.mlabel(r.month);
    tr.insertCell().textContent = r.product;
    [[r.paying_users, (v) => BT.n(v) + '명'], [r.new_subs, (v) => BT.n(v) + '명'], [r.renew_1to2_pct, BT.pct], [r.reach4_pct, BT.pct]].forEach(([v, f]) => {
      const c = tr.insertCell(); c.className = 'r num'; c.textContent = v === '' || v == null ? '—' : f(+v);
    });
  });
});


/* ---------- 선행 지표 ---------- */
dash.draw('lead', (el) => {
  const st = dash.data('leading_calc');
  const key = el.dataset.metric;
  if (st.status === 'error') { BT.failBox(el, '선행 지표를 불러오지 못했어요.'); return; }
  if (st.status !== 'ok' || !st.data) { el.replaceChildren(); return; }
  const rows = st.data.filter((d) => d[key] != null && !isNaN(d[key]));
  if (!rows.length) { BT.emptyMsg(el, '데이터가 없어요.'); return; }
  const fmt = key === 'cac' ? (v) => BT.n(v) + '원' : key.endsWith('_pct') ? (v) => (+v).toFixed(key === 'lp_cvr_pct' ? 2 : 1) + '%' : (v) => BT.n(v) + '건';
  const tick = key === 'cac' ? (v) => Math.round(v / 1e3) + 'k' : key.endsWith('_pct') ? (v) => v + '%' : (v) => v;
  const W = el.clientWidth || 300, H = 170, m = { t: 24, r: 12, b: 24, l: 40 };
  el.replaceChildren(); const tip = BT.tipBox(el);
  const svg = d3.select(el).insert('svg', ':first-child').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', '주간 추이');
  const x = d3.scalePoint().domain(rows.map((d) => d.week)).range([m.l + 4, W - m.r - 4]);
  const ext = d3.extent(rows, (d) => +d[key]);
  const TK = { new_orders: 'new_orders_target', cac: 'ncac_target', option_attach_pct: 'option_target_pct', lp_cvr_pct: 'cvr_target_pct' }[key];
  const tgs = dash.data('targets');
  const tmap = {};
  if (tgs.status === 'ok' && tgs.data) tgs.data.forEach((t) => { const v = t[TK]; if (v != null && v !== '' && !isNaN(v)) tmap[t.month] = +v; });
  const trow = rows.map((d) => ({ week: d.week, v: tmap[d.week.slice(0, 7)] })).filter((d) => d.v != null);
  const tmax = trow.length ? d3.max(trow, (d) => d.v) : -Infinity;
  const y = d3.scaleLinear().domain([Math.min(0, ext[0]), Math.max(ext[1], tmax) * 1.15]).nice(4).range([H - m.b, m.t]);
  svg.append('g').selectAll('line').data(y.ticks(3)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', (d) => y(d)).attr('y2', (d) => y(d)).attr('stroke', BT.C.g7);
  svg.append('g').selectAll('text').data(y.ticks(3)).join('text').attr('x', m.l - 6).attr('y', (d) => y(d) + 4).attr('text-anchor', 'end').text(tick);
  const first = rows[0], last = rows[rows.length - 1];
  svg.append('text').attr('x', x(first.week)).attr('y', H - 6).attr('text-anchor', 'start').text((+first.week.slice(5, 7)) + '/' + (+first.week.slice(8)));
  svg.append('text').attr('x', x(last.week)).attr('y', H - 6).attr('text-anchor', 'end').text((+last.week.slice(5, 7)) + '/' + (+last.week.slice(8)));
  svg.append('path').datum(rows).attr('fill', 'none').attr('stroke', BT.C.g).attr('stroke-width', 2.5).attr('d', d3.line().x((d) => x(d.week)).y((d) => y(+d[key])));
  if (trow.length) svg.append('path').datum(trow).attr('fill', 'none').attr('stroke', BT.C.red).attr('stroke-width', 1.5).attr('stroke-dasharray', '4 3').attr('d', d3.line().x((d) => x(d.week)).y((d) => y(d.v)));
  svg.append('circle').attr('cx', x(last.week)).attr('cy', y(+last[key])).attr('r', 3.5).attr('fill', BT.C.g);
  svg.append('text').attr('x', W - m.r).attr('y', 12).attr('text-anchor', 'end').style('fill', '#fff').style('font-size', '13px').style('font-weight', 700).text('최근 ' + fmt(last[key]));
  const stepW = rows.length > 1 ? x(rows[1].week) - x(rows[0].week) : W;
  svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (d) => x(d.week) - stepW / 2).attr('width', stepW).attr('y', m.t).attr('height', H - m.t - m.b).attr('fill', 'transparent')
    .on('pointermove', (ev, d) => { const [px, py] = d3.pointer(ev, el); const tv = tmap[d.week.slice(0, 7)]; BT.showTip(el, tip, [d.week + ' 주', fmt(d[key])].concat(tv != null ? ['목표 ' + fmt(tv)] : []), px, py); })
    .on('pointerleave', () => { tip.hidden = true; });
});
