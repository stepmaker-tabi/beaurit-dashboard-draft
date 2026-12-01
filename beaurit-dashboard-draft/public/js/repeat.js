/* ---------- 재구매·교차구매 ---------- */
window.RP = {
  B: [['0-14', 0, 14], ['15-30', 15, 30], ['31-45', 31, 45], ['46-60', 46, 60], ['61-90', 61, 90], ['91+', 91, 120]],
  PRODS: [['t2', '토핑2 세트'], ['bb', '베이직바 세트'], ['t1', '토핑1 세트'], ['hp', '홈필라테스 세트'], ['et', '기타·단품']],
  P: () => { const p = dash.params() || {}; return { month: p.rp_month || '', ch: p.rp_ch || '', prod: p.rp_prod || '' }; },
  keep: (r, f, skip) => {
    skip = skip || [];
    if (!skip.includes('month') && f.month && r.first_month !== f.month) return false;
    if (!skip.includes('ch') && f.ch && r.first_channel !== f.ch) return false;
    if (!skip.includes('prod') && f.prod && r.first_product !== f.prod) return false;
    return true;
  },
  within90: (b) => b && b !== '91+'
};

dash.calc('rep_kpi', {
  title: '재구매·교차구매 핵심 지표',
  description: '첫 구매 월·채널·상품군 필터 반영. 재구매율 = 첫 구매 후 90일 내 재구매 고객 ÷ 첫 구매 고객. 교차구매 = 첫 구매와 다른 상품군 재구매. 소요일 중앙값은 구간 분포 기준 선형 보간 추정치',
  inputs: ['repeat'],
  fn: (repeat) => {
    const f = RP.P();
    let base = 0, rep = 0, cross = 0, rev = 0, within30 = 0;
    const bc = {};
    repeat.forEach((r) => {
      if (!RP.keep(r, f)) return;
      const c = +r.customers;
      base += c;
      if (r.second_product === '미구매') return;
      if (r.days_bucket === '91+') return;
      rep += c; rev += +r.second_revenue;
      if (r.second_product !== r.first_product) cross += c;
      if (r.days_bucket === '0-14' || r.days_bucket === '15-30') within30 += c;
      bc[r.days_bucket] = (bc[r.days_bucket] || 0) + c;
    });
    let med = null, acc = 0;
    for (const [k, lo, hi] of RP.B) {
      const n = bc[k] || 0;
      if (rep && acc + n >= rep / 2 && n) { med = lo + (rep / 2 - acc) / n * (hi - lo); break; }
      acc += n;
    }
    return [{ base, repeaters: rep, repeat_pct: base ? rep / base * 100 : null, cross_pct: base ? cross / base * 100 : null, cross_share_pct: rep ? cross / rep * 100 : null, median_days: med, within30_share_pct: rep ? within30 / rep * 100 : null, repeat_revenue: rev, repeat_aov: rep ? rev / rep : null }];
  }
});

dash.calc('rep_cohort', {
  title: '첫 구매 월 코호트별 재구매율',
  description: '첫 구매 채널·상품군 필터 반영. 30·60·90일 내 누적 재구매율과 90일 내 교차구매율. 첫 구매 월 15일 기준 관찰일이 기간보다 짧으면 잠정치(p_ 열)',
  inputs: ['repeat', 'sales'],
  fn: (repeat, sales) => {
    const f = RP.P();
    const asof = sales.reduce((m, r) => (r.date > m ? r.date : m), '');
    const by = {};
    repeat.forEach((r) => {
      if (!RP.keep(r, f, ['month'])) return;
      const d = by[r.first_month] || (by[r.first_month] = { month: r.first_month, base: 0, d30: 0, d60: 0, d90: 0, x90: 0 });
      const c = +r.customers; d.base += c;
      if (r.second_product === '미구매') return;
      const b = r.days_bucket;
      if (b === '0-14' || b === '15-30') d.d30 += c;
      if (b === '0-14' || b === '15-30' || b === '31-45' || b === '46-60') d.d60 += c;
      if (RP.within90(b)) { d.d90 += c; if (r.second_product !== r.first_product) d.x90 += c; }
    });
    const obs = (m) => (new Date(asof + 'T00:00:00Z') - new Date(m + '-15T00:00:00Z')) / 864e5;
    return Object.values(by).sort((a, b) => (a.month < b.month ? -1 : 1)).map((d) => {
      const o = obs(d.month);
      return { month: d.month, base: d.base, d30_pct: d.base ? d.d30 / d.base * 100 : null, d60_pct: d.base ? d.d60 / d.base * 100 : null, d90_pct: d.base ? d.d90 / d.base * 100 : null, cross90_pct: d.base ? d.x90 / d.base * 100 : null, p30: o < 30, p60: o < 60, p90: o < 90 };
    });
  }
});

dash.calc('rep_matrix', {
  title: '교차구매 경로 (첫 구매 상품군 → 재구매 상품군)',
  description: '첫 구매 월·채널 필터 반영, 90일 내 재구매 기준. 각 칸 = 해당 재구매 상품군 고객 ÷ 첫 구매 상품군의 재구매 고객. 대각선은 동일 상품군 재구매',
  inputs: ['repeat'],
  fn: (repeat) => {
    const f = RP.P();
    const by = {};
    RP.PRODS.forEach(([k, name]) => { by[name] = { first_product: name, base: 0, repeaters: 0, n: {} }; });
    repeat.forEach((r) => {
      if (!RP.keep(r, f, ['prod']) || !by[r.first_product]) return;
      const d = by[r.first_product]; const c = +r.customers;
      d.base += c;
      if (r.second_product === '미구매' || !RP.within90(r.days_bucket)) return;
      d.repeaters += c; d.n[r.second_product] = (d.n[r.second_product] || 0) + c;
    });
    return Object.values(by).map((d) => {
      const o = { first_product: d.first_product, base: d.base, repeaters: d.repeaters, repeat_pct: d.base ? d.repeaters / d.base * 100 : null };
      RP.PRODS.forEach(([k, name]) => { o['to_' + k] = d.repeaters ? (d.n[name] || 0) / d.repeaters * 100 : null; });
      return o;
    });
  }
});

dash.calc('rep_days', {
  title: '재구매 소요일 분포',
  description: '첫 구매 월·채널·상품군 필터 반영. 첫 구매 후 재구매까지 걸린 일수 구간별 재구매 고객 수와 비중, 누적 비중. 91일 이상은 관찰 기간이 충분한 코호트만 포함',
  inputs: ['repeat'],
  fn: (repeat) => {
    const f = RP.P();
    const by = {}; let tot = 0;
    repeat.forEach((r) => { if (!RP.keep(r, f) || r.second_product === '미구매') return; by[r.days_bucket] = (by[r.days_bucket] || 0) + (+r.customers); tot += +r.customers; });
    let acc = 0;
    return RP.B.map(([k]) => { const n = by[k] || 0; acc += n; return { bucket: k, customers: n, share_pct: tot ? n / tot * 100 : 0, cum_pct: tot ? acc / tot * 100 : 0 }; });
  }
});

dash.calc('rep_channel', {
  title: '첫 구매 채널별 재구매·교차구매율',
  description: '첫 구매 월·상품군 필터 반영, 90일 내 기준',
  inputs: ['repeat'],
  fn: (repeat) => {
    const f = RP.P();
    const by = {};
    repeat.forEach((r) => {
      if (!RP.keep(r, f, ['ch'])) return;
      const d = by[r.first_channel] || (by[r.first_channel] = { channel: r.first_channel, base: 0, rep: 0, cross: 0 });
      const c = +r.customers; d.base += c;
      if (r.second_product === '미구매' || !RP.within90(r.days_bucket)) return;
      d.rep += c; if (r.second_product !== r.first_product) d.cross += c;
    });
    return Object.values(by).map((d) => ({ channel: d.channel, base: d.base, repeat_pct: d.base ? d.rep / d.base * 100 : null, cross_pct: d.base ? d.cross / d.base * 100 : null })).sort((a, b) => (b.repeat_pct || 0) - (a.repeat_pct || 0));
  }
});

(function () {
  const p1 = (v) => (v == null ? '—' : (+v).toFixed(1) + '%');
  const one = (id) => { const d = dash.data(id); return d.status === 'ok' && d.data && d.data[0] ? d.data[0] : null; };

  dash.draw('rp_month', (sel) => {
    const s = dash.data('repeat');
    const months = s.status === 'ok' ? [...new Set(s.data.map((r) => r.first_month))].sort() : [];
    sel.replaceChildren(new Option('전체', ''), ...months.map((m) => new Option('2027년 ' + BT.mlabel(m), m)));
    sel.value = RP.P().month;
    sel.onchange = () => dash.setParams({ rp_month: sel.value || null });
  });
  document.querySelectorAll('.bt select[data-rp]').forEach((s) => s.addEventListener('change', () => { const o = {}; o[s.dataset.rp] = s.value || null; dash.setParams(o); }));
  dash.onData(() => {
    const p = dash.params() || {};
    document.querySelectorAll('.bt select[data-rp]').forEach((s) => { if (document.activeElement !== s) s.value = p[s.dataset.rp] || ''; });
  });

  function k(name, field, fmt) {
    dash.draw(name, (el) => {
      const d = dash.data('rep_kpi'); BT.settle(el, d);
      if (d.status === 'error') { el.textContent = '데이터 로드 실패'; return; }
      const r = one('rep_kpi');
      el.textContent = r ? fmt(r[field]) : '—';
    });
  }
  k('rp_t_rate', 'repeat_pct', p1);
  k('rp_t_cross', 'cross_pct', p1);
  k('rp_t_xshare', 'cross_share_pct', p1);
  k('rp_t_med', 'median_days', (v) => (v == null ? '—' : Math.round(v) + '일'));
  k('rp_t_rev', 'repeat_revenue', BT.eok);
  k('rp_t_base', 'base', (v) => BT.n(v) + '명');
  k('rp_t_reps', 'repeaters', (v) => BT.n(v) + '명');
  k('rp_t_aov', 'repeat_aov', BT.won);

  dash.draw('rp_note', (el) => {
    const r = one('rep_kpi');
    if (!r || !r.repeaters) { el.textContent = '선택 조건 해당 재구매 고객 없음.'; return; }
    el.textContent = '90일 내 재구매의 ' + p1(r.within30_share_pct) + '가 첫 구매 후 30일 이내 발생, 소요일 중앙값 약 ' + Math.round(r.median_days) + '일. 재구매 고객 중 교차구매 비중 ' + p1(r.cross_share_pct) + '.';
  });

  dash.draw('ch_rp_days', (el) => {
    const st = dash.data('rep_days');
    if (st.status === 'error') { BT.failBox(el, '소요일 분포 데이터 로드 실패'); return; }
    if (st.status !== 'ok' || !st.data) { el.replaceChildren(); return; }
    const rows = st.data;
    if (!d3.sum(rows, (d) => d.customers)) { BT.emptyMsg(el, '선택 조건 해당 재구매 고객 없음'); return; }
    const kr = one('rep_kpi'); const med = kr ? kr.median_days : null;
    const medB = med == null ? null : (RP.B.find(([, lo, hi]) => med >= lo && med <= hi) || [null])[0];
    const W = el.clientWidth || 600, H = 240, m = { t: 24, r: 12, b: 40, l: 44 };
    el.replaceChildren(); const tip = BT.tipBox(el);
    const svg = d3.select(el).insert('svg', ':first-child').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', '재구매 소요일 구간별 비중');
    const x = d3.scaleBand().domain(rows.map((d) => d.bucket)).range([m.l, W - m.r]).padding(0.3);
    const y = d3.scaleLinear().domain([0, (d3.max(rows, (d) => d.share_pct) || 1) * 1.2]).nice(4).range([H - m.b, m.t]);
    svg.append('g').selectAll('line').data(y.ticks(4)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', (d) => y(d)).attr('y2', (d) => y(d)).attr('stroke', BT.C.g7);
    svg.append('g').selectAll('text').data(y.ticks(4)).join('text').attr('x', m.l - 8).attr('y', (d) => y(d) + 4).attr('text-anchor', 'end').text((d) => d + '%');
    svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (d) => x(d.bucket)).attr('width', x.bandwidth()).attr('y', (d) => y(d.share_pct)).attr('height', (d) => y(0) - y(d.share_pct)).attr('fill', (d) => (d.bucket === medB ? BT.C.g : '#93C5FD'));
    svg.append('g').selectAll('text').data(rows).join('text').attr('x', (d) => x(d.bucket) + x.bandwidth() / 2).attr('y', (d) => y(d.share_pct) - 6).attr('text-anchor', 'middle').style('fill', '#111827').style('font-size', '12px').text((d) => p1(d.share_pct));
    svg.append('g').selectAll('text').data(rows).join('text').attr('x', (d) => x(d.bucket) + x.bandwidth() / 2).attr('y', H - 22).attr('text-anchor', 'middle').text((d) => d.bucket + '일');
    svg.append('g').selectAll('text').data(rows).join('text').attr('x', (d) => x(d.bucket) + x.bandwidth() / 2).attr('y', H - 6).attr('text-anchor', 'middle').style('fill', '#9CA3AF').text((d) => '누적 ' + p1(d.cum_pct));
    svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (d) => x(d.bucket) - x.step() * 0.15).attr('width', x.step()).attr('y', m.t).attr('height', H - m.t - m.b).attr('fill', 'transparent')
      .on('pointermove', (ev, d) => { const [px, py] = d3.pointer(ev, el); BT.showTip(el, tip, ['첫 구매 후 ' + d.bucket + '일', '재구매 고객 ' + BT.n(d.customers) + '명', '비중 ' + p1(d.share_pct) + ' · 누적 ' + p1(d.cum_pct)], px, py); })
      .on('pointerleave', () => { tip.hidden = true; });
  });

  dash.draw('rp_cohort_body', (tb) => {
    const st = dash.data('rep_cohort');
    tb.replaceChildren();
    if (st.status === 'error') { const td = tb.insertRow().insertCell(); td.colSpan = 6; td.textContent = '코호트 데이터 로드 실패'; td.style.color = '#DC2626'; return; }
    if (st.status !== 'ok' || !st.data) return;
    const sel = RP.P().month;
    st.data.forEach((r) => {
      const tr = tb.insertRow(); tr.dataset.key = encodeURIComponent(r.month);
      if (sel === r.month) tr.className = 'is-sel';
      tr.insertCell().textContent = '2027년 ' + BT.mlabel(r.month);
      const b = tr.insertCell(); b.className = 'r num'; b.textContent = BT.n(r.base) + '명';
      [['d30_pct', 'p30'], ['d60_pct', 'p60'], ['d90_pct', 'p90'], ['cross90_pct', 'p90']].forEach(([f, pf]) => {
        const c = tr.insertCell(); c.className = 'r num';
        c.textContent = p1(r[f]) + (r[pf] ? '*' : '');
        if (r[pf]) c.style.color = '#9CA3AF';
        else if (r[f] != null) c.style.background = 'rgba(37, 99, 235,' + Math.min(0.28, r[f] / 40) + ')';
      });
    });
  });

  dash.draw('rp_matrix_body', (tb) => {
    const st = dash.data('rep_matrix');
    tb.replaceChildren();
    if (st.status === 'error') { const td = tb.insertRow().insertCell(); td.colSpan = 8; td.textContent = '교차구매 경로 데이터 로드 실패'; td.style.color = '#DC2626'; return; }
    if (st.status !== 'ok' || !st.data) return;
    const sel = RP.P().prod;
    st.data.forEach((r) => {
      const tr = tb.insertRow(); tr.dataset.key = encodeURIComponent(r.first_product);
      tr.className = 'rp-mrow' + (sel === r.first_product ? ' is-sel' : '');
      tr.tabIndex = 0;
      tr.addEventListener('click', () => dash.setParams({ rp_prod: sel === r.first_product ? null : r.first_product }));
      const c0 = tr.insertCell(); c0.textContent = r.first_product;
      const c1 = tr.insertCell(); c1.className = 'r num'; c1.textContent = BT.n(r.repeaters) + '명';
      const c2 = tr.insertCell(); c2.className = 'r num'; c2.textContent = p1(r.repeat_pct);
      let best = null;
      RP.PRODS.forEach(([key, name]) => { if (name !== r.first_product && r['to_' + key] != null && (!best || r['to_' + key] > r['to_' + best])) best = key; });
      RP.PRODS.forEach(([key, name]) => {
        const c = tr.insertCell(); c.className = 'r num';
        const v = r['to_' + key];
        c.textContent = p1(v);
        if (v != null) c.style.background = 'rgba(37, 99, 235,' + Math.min(0.45, v / 100) + ')';
        if (name === r.first_product) c.classList.add('rp-diag');
        if (key === best) c.classList.add('rp-best');
      });
    });
  });

  dash.draw('rp_ch_body', (tb) => {
    const st = dash.data('rep_channel');
    tb.replaceChildren();
    if (st.status === 'error') { const td = tb.insertRow().insertCell(); td.colSpan = 4; td.textContent = '채널별 데이터 로드 실패'; td.style.color = '#DC2626'; return; }
    if (st.status !== 'ok' || !st.data) return;
    const max = d3.max(st.data, (d) => d.repeat_pct) || 1;
    st.data.forEach((r) => {
      const tr = tb.insertRow(); tr.dataset.key = encodeURIComponent(r.channel);
      tr.insertCell().textContent = r.channel;
      const b = tr.insertCell(); b.className = 'r num'; b.textContent = BT.n(r.base) + '명';
      const c = tr.insertCell(); c.className = 'r num';
      const bar = document.createElement('span'); bar.className = 'bar-in'; bar.style.width = Math.max(2, Math.round((r.repeat_pct || 0) / max * 80)) + 'px'; bar.style.background = BT.C.g;
      const t = document.createElement('span'); t.textContent = p1(r.repeat_pct);
      c.append(bar, t);
      const x = tr.insertCell(); x.className = 'r num'; x.textContent = p1(r.cross_pct);
    });
  });
})();
