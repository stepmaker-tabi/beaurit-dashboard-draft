/* ---------- 퍼널 ---------- */
window.FN = {
  ST: [
    { k: 's1', label: '유입 세션', engine: '① 상시 유입', block: 'acq', parent: null },
    { k: 's2', label: '상품 상세 조회', engine: '① 상시 유입', block: 'acq', parent: 's1' },
    { k: 's3', label: '장바구니 담기', engine: '① 상시 유입', block: 'acq', parent: 's2' },
    { k: 's4', label: '결제 시작', engine: '① 상시 유입', block: 'acq', parent: 's3' },
    { k: 's5', label: '첫 구매', engine: '① 상시 유입', block: 'acq', parent: 's4' },
    { k: 's6', label: '90일 내 재구매', engine: '② 재구매·교차', block: 'ret', parent: 's5' },
    { k: 's7', label: '구독 전환', engine: '③ 구독', block: 'ret', parent: 's5' },
    { k: 's8', label: '구독 2회차 결제', engine: '③ 구독', block: 'ret', parent: 's7' },
    { k: 's9', label: '구독 4회차 도달', engine: '③ 구독', block: 'ret', parent: 's8' }
  ],
  TR: { s2: '유입 → 상세 조회', s3: '상세 조회 → 장바구니', s4: '장바구니 → 결제 시작', s5: '결제 시작 → 첫 구매', s6: '첫 구매 → 90일 재구매', s7: '첫 구매 → 구독 전환', s8: '구독 → 2회차', s9: '2회차 → 4회차' },
  P: () => { const p = dash.params() || {}; return { month: p.fn_month || '', ch: p.fn_ch || '', tr: p.fn_tr || 's5' }; }
};

dash.calc('funnel_view', {
  title: '퍼널 단계별 현황 (선택 월)',
  description: '선택 월·첫 구매 채널 기준 단계별 고객 수, 직전 단계 대비 전환율, 기준 단계 대비 비율, 전월 대비 전환율 증감. 획득 퍼널 기준은 유입 세션, 전환 퍼널 기준은 첫 구매 고객. 관찰 기간 미충족 단계는 증감 산출 제외',
  inputs: ['funnel'],
  fn: (funnel) => {
    const f = FN.P();
    const months = [...new Set(funnel.map((r) => r.month))].sort();
    const m = f.month || months[months.length - 1];
    const pm = months[months.indexOf(m) - 1];
    const agg = (mm) => {
      const o = {}, pv = {};
      funnel.forEach((r) => { if (r.month !== mm || (f.ch && r.channel !== f.ch)) return; o[r.stage] = (o[r.stage] || 0) + (+r.count); if (+r.provisional) pv[r.stage] = true; });
      return { o, pv };
    };
    const cur = agg(m), prev = pm ? agg(pm) : null;
    return FN.ST.map((s) => {
      const c = cur.o[s.k] || 0;
      const par = s.parent ? (cur.o[s.parent] || 0) : null;
      const step = s.parent ? (par ? c / par * 100 : null) : null;
      const base = s.block === 'acq' ? cur.o.s1 : cur.o.s5;
      let pstep = null;
      if (prev && s.parent) { const pp = prev.o[s.parent] || 0; pstep = pp ? (prev.o[s.k] || 0) / pp * 100 : null; }
      const prov = !!cur.pv[s.k];
      const comparable = !prov && !(prev && prev.pv[s.k]);
      return { stage: s.k, label: s.label, engine: s.engine, block: s.block, month: m, count: c, step_pct: step, from_base_pct: base ? c / base * 100 : null, prev_step_pct: pstep, delta_pp: comparable && step != null && pstep != null ? step - pstep : null, provisional: prov };
    });
  }
});

dash.calc('funnel_trend', {
  title: '퍼널 구간별 전환율 월별 추이',
  description: '첫 구매 채널 필터 반영. 각 구간 전환율 = 해당 단계 고객 수 ÷ 직전 단계 고객 수. p_ 열은 관찰 기간 미충족 여부',
  inputs: ['funnel'],
  fn: (funnel) => {
    const f = FN.P();
    const by = {};
    funnel.forEach((r) => {
      if (f.ch && r.channel !== f.ch) return;
      const d = by[r.month] || (by[r.month] = { month: r.month, c: {}, pv: {} });
      d.c[r.stage] = (d.c[r.stage] || 0) + (+r.count); if (+r.provisional) d.pv[r.stage] = true;
    });
    return Object.values(by).sort((a, b) => a.month < b.month ? -1 : 1).map((d) => {
      const o = { month: d.month };
      FN.ST.forEach((s) => { if (!s.parent) return; const par = d.c[s.parent] || 0; o['r_' + s.k] = par ? (d.c[s.k] || 0) / par * 100 : null; o['p_' + s.k] = !!d.pv[s.k]; });
      return o;
    });
  }
});

(function () {
  const view = () => { const v = dash.data('funnel_view'); return v.status === 'ok' && v.data ? v.data : null; };
  const pct2 = (v) => v == null ? '—' : (v < 1 ? v.toFixed(2) : v.toFixed(1)) + '%';
  const dpp = (v) => v == null ? '' : (v >= 0 ? '+' : '') + v.toFixed(2) + '%p';

  dash.draw('fn_month', (sel) => {
    const s = dash.data('funnel');
    const months = s.status === 'ok' ? [...new Set(s.data.map((r) => r.month))].sort() : [];
    sel.replaceChildren(...months.map((m) => new Option('2027년 ' + BT.mlabel(m), m)));
    sel.value = FN.P().month || months[months.length - 1] || '';
    sel.onchange = () => dash.setParams({ fn_month: sel.value || null });
  });
  document.querySelectorAll('.bt select[data-fn]').forEach((s) => s.addEventListener('change', () => { const o = {}; o[s.dataset.fn] = s.value || null; dash.setParams(o); }));
  dash.onData(() => {
    const p = dash.params() || {};
    document.querySelectorAll('.bt select[data-fn]').forEach((s) => { if (document.activeElement !== s) s.value = p[s.dataset.fn] || s.options[0].value; });
  });

  function tile(name, stage, field, fmt) {
    dash.draw(name, (el) => {
      const v = dash.data('funnel_view'); BT.settle(el, v);
      if (v.status === 'error') { el.textContent = '데이터 로드 실패'; return; }
      const rows = view(); const r = rows && rows.find((x) => x.stage === stage);
      el.textContent = r ? fmt(r[field]) : '—';
    });
  }
  tile('fn_t_first', 's5', 'count', (v) => BT.n(v) + '명');
  tile('fn_t_conv', 's5', 'from_base_pct', pct2);
  tile('fn_t_rep', 's6', 'step_pct', pct2);
  tile('fn_t_sub', 's7', 'step_pct', pct2);
  function tileNote(name, stage) {
    dash.draw(name, (el) => {
      const rows = view(); const r = rows && rows.find((x) => x.stage === stage);
      if (!r) { el.textContent = '—'; return; }
      el.textContent = r.provisional ? '관찰 기간 미충족(잠정치)' : (r.delta_pp == null ? '전월 비교 불가' : '전월 대비 ' + dpp(r.delta_pp));
      el.style.color = r.delta_pp == null || r.provisional ? '' : (r.delta_pp >= 0 ? BT.C.g : BT.C.red);
    });
  }
  tileNote('fn_n_conv', 's5'); tileNote('fn_n_rep', 's6'); tileNote('fn_n_sub', 's7');
  dash.draw('fn_n_first', (el) => {
    const rows = view(); const r = rows && rows[0];
    el.textContent = r ? '2027년 ' + BT.mlabel(r.month) + (FN.P().ch ? ' · ' + FN.P().ch : ' · 전체 채널') : '—';
  });

  dash.draw('fn_note', (el) => {
    const rows = view();
    if (!rows) { el.textContent = '—'; return; }
    const cand = rows.filter((r) => r.delta_pp != null);
    if (!cand.length) { el.textContent = '전월 데이터 부재로 증감 비교 불가.'; return; }
    const worst = cand.reduce((a, b) => (b.delta_pp < a.delta_pp ? b : a));
    el.textContent = worst.delta_pp < 0
      ? '전월 대비 전환율 하락 폭 최대 구간: ' + FN.TR[worst.stage] + '(' + dpp(worst.delta_pp) + ').'
      : '전월 대비 전 구간 전환율 유지 또는 상승.';
  });

  function block(name, blockKey) {
    dash.draw(name, (el) => {
      const v = dash.data('funnel_view');
      el.replaceChildren();
      if (v.status === 'error') { BT.failBox(el, '퍼널 데이터 로드 실패'); return; }
      const rows = view(); if (!rows) return;
      const list = rows.filter((r) => r.block === blockKey);
      const max = d3.max(list, (r) => r.count) || 1;
      const head = document.createElement('div'); head.className = 'fn-row fn-headrow';
      ['단계', '', '고객 수', '직전 단계 대비', '전월 대비'].forEach((t) => { const s = document.createElement('span'); s.textContent = t; head.appendChild(s); });
      el.appendChild(head);
      list.forEach((r) => {
        const row = document.createElement('div'); row.className = 'fn-row'; row.dataset.key = r.stage;
        const lab = document.createElement('span'); lab.className = 'fn-lab';
        const nm = document.createElement('b'); nm.textContent = r.label;
        const en = document.createElement('small'); en.textContent = r.engine;
        lab.append(nm, en);
        if (r.provisional) { const pv = document.createElement('em'); pv.className = 'fn-prov'; pv.textContent = '관찰 중'; lab.appendChild(pv); }
        const barw = document.createElement('span'); barw.className = 'fn-barw';
        const bar = document.createElement('i'); bar.className = 'fn-bar';
        bar.style.width = Math.max(0.5, r.count / max * 100) + '%';
        bar.style.background = r.stage === 's5' ? BT.C.g : (blockKey === 'acq' ? '#93C5FD' : '#BFDBFE');
        barw.appendChild(bar);
        const cnt = document.createElement('span'); cnt.className = 'num r'; cnt.textContent = BT.n(r.count);
        const st = document.createElement('span'); st.className = 'num r'; st.textContent = r.step_pct == null ? '기준' : pct2(r.step_pct);
        const dl = document.createElement('span'); dl.className = 'num r';
        dl.textContent = r.provisional ? '잠정' : (r.delta_pp == null ? '—' : dpp(r.delta_pp));
        if (r.delta_pp != null) dl.style.color = r.delta_pp >= 0 ? BT.C.g : BT.C.red;
        row.append(lab, barw, cnt, st, dl);
        el.appendChild(row);
      });
    });
  }
  block('fn_acq', 'acq');
  block('fn_ret', 'ret');

  dash.draw('ch_fn_trend', (el) => {
    const st = dash.data('funnel_trend');
    if (st.status === 'error') { BT.failBox(el, '퍼널 추이 데이터 로드 실패'); return; }
    if (st.status !== 'ok' || !st.data) { el.replaceChildren(); return; }
    const key = FN.P().tr;
    const rows = st.data.filter((d) => d['r_' + key] != null);
    if (!rows.length) { BT.emptyMsg(el, '데이터 없음'); return; }
    const W = el.clientWidth || 600, H = 240, m = { t: 20, r: 16, b: 28, l: 52 };
    el.replaceChildren(); const tip = BT.tipBox(el);
    const svg = d3.select(el).insert('svg', ':first-child').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', FN.TR[key] + ' 전환율 월별 추이');
    const x = d3.scalePoint().domain(rows.map((d) => d.month)).range([m.l + 20, W - m.r - 20]);
    const ext = d3.extent(rows, (d) => d['r_' + key]);
    const y = d3.scaleLinear().domain([Math.max(0, ext[0] * 0.8), ext[1] * 1.15]).nice(4).range([H - m.b, m.t]);
    svg.append('g').selectAll('line').data(y.ticks(4)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', (d) => y(d)).attr('y2', (d) => y(d)).attr('stroke', BT.C.g7);
    svg.append('g').selectAll('text').data(y.ticks(4)).join('text').attr('x', m.l - 8).attr('y', (d) => y(d) + 4).attr('text-anchor', 'end').text((d) => d + '%');
    svg.append('g').selectAll('text').data(rows).join('text').attr('x', (d) => x(d.month)).attr('y', H - 8).attr('text-anchor', 'middle').text((d) => BT.mlabel(d.month));
    const solid = rows.filter((d) => !d['p_' + key]);
    svg.append('path').datum(rows).attr('fill', 'none').attr('stroke', BT.C.g).attr('stroke-width', 1.5).attr('stroke-dasharray', '4 3').attr('d', d3.line().x((d) => x(d.month)).y((d) => y(d['r_' + key])));
    if (solid.length > 1) svg.append('path').datum(solid).attr('fill', 'none').attr('stroke', BT.C.g).attr('stroke-width', 3).attr('d', d3.line().x((d) => x(d.month)).y((d) => y(d['r_' + key])));
    svg.append('g').selectAll('circle').data(rows).join('circle').attr('cx', (d) => x(d.month)).attr('cy', (d) => y(d['r_' + key])).attr('r', 4)
      .attr('fill', (d) => d['p_' + key] ? '#FFFFFF' : BT.C.g).attr('stroke', BT.C.g).attr('stroke-width', 2);
    svg.append('g').selectAll('text').data(rows).join('text').attr('x', (d) => x(d.month)).attr('y', (d) => y(d['r_' + key]) - 10).attr('text-anchor', 'middle').style('fill', '#111827').style('font-size', '12px').text((d) => pct2(d['r_' + key]));
    const stepW = rows.length > 1 ? x(rows[1].month) - x(rows[0].month) : W;
    svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (d) => x(d.month) - stepW / 2).attr('width', stepW).attr('y', m.t).attr('height', H - m.t - m.b).attr('fill', 'transparent')
      .on('pointermove', (ev, d) => { const [px, py] = d3.pointer(ev, el); BT.showTip(el, tip, ['2027년 ' + BT.mlabel(d.month), FN.TR[key] + ' ' + pct2(d['r_' + key]), d['p_' + key] ? '관찰 기간 미충족(잠정치)' : '확정치'], px, py); })
      .on('pointerleave', () => { tip.hidden = true; });
  });

  dash.draw('fn_tbody', (tb) => {
    const st = dash.data('funnel_trend');
    tb.replaceChildren();
    if (st.status === 'error') { const td = tb.insertRow().insertCell(); td.colSpan = 9; td.textContent = '퍼널 추이 데이터 로드 실패'; td.style.color = '#DC2626'; return; }
    if (st.status !== 'ok' || !st.data) return;
    st.data.forEach((r) => {
      const tr = tb.insertRow(); tr.dataset.key = encodeURIComponent(r.month);
      tr.insertCell().textContent = '2027년 ' + BT.mlabel(r.month);
      ['s2', 's3', 's4', 's5', 's6', 's7', 's8', 's9'].forEach((k) => {
        const c = tr.insertCell(); c.className = 'r num';
        c.textContent = pct2(r['r_' + k]) + (r['p_' + k] ? '*' : '');
        if (r['p_' + k]) c.style.color = '#9CA3AF';
      });
    });
  });
})();
