/* ---------- 광고 성과 ---------- */
window.AD = {
  P: () => { const p = dash.params() || {}; return { month: p.ad_month || '', ch: p.ad_ch || '', appeal: p.ad_appeal || '', format: p.ad_format || '', metric: p.ad_metric || 'roas', sort: p.ad_sort || 'roas', dim: p.ad_dim || 'appeal' }; },
  keep: (r, f, skip) => {
    skip = skip || [];
    if (!skip.includes('month') && f.month && r.week.slice(0, 7) !== f.month) return false;
    if (!skip.includes('ch') && f.ch && r.channel !== f.ch) return false;
    if (!skip.includes('appeal') && f.appeal && r.appeal !== f.appeal) return false;
    if (!skip.includes('format') && f.format && r.format !== f.format) return false;
    return true;
  },
  sum: (rows) => {
    const s = { spend: 0, revenue: 0, impressions: 0, clicks: 0, purchases: 0, new_purchases: 0 };
    rows.forEach((r) => { Object.keys(s).forEach((k) => { s[k] += +r[k] || 0; }); });
    return s;
  },
  rate: (s) => ({
    roas_pct: s.spend ? s.revenue / s.spend * 100 : null,
    cpa: s.purchases ? s.spend / s.purchases : null,
    ncac: s.new_purchases ? s.spend / s.new_purchases : null,
    ctr_pct: s.impressions ? s.clicks / s.impressions * 100 : null,
    cvr_pct: s.clicks ? s.purchases / s.clicks * 100 : null,
    cpc: s.clicks ? s.spend / s.clicks : null
  })
};

dash.calc('ads_kpi', {
  title: '광고 효율 핵심 지표',
  description: '기간·채널·소구 포인트·포맷 필터 반영. ROAS = 광고 기여 매출 ÷ 광고비, CPA = 광고비 ÷ 구매 건수, 신규 고객 획득 비용 = 광고비 ÷ 신규 구매 건수, CTR = 클릭 ÷ 노출, CVR = 구매 ÷ 클릭. 기간 선택 시 전월 대비 증감 포함',
  inputs: ['ads'],
  fn: (ads) => {
    const f = AD.P();
    const cur = AD.sum(ads.filter((r) => AD.keep(r, f)));
    const o = Object.assign({}, cur, AD.rate(cur));
    if (f.month) {
      const months = [...new Set(ads.map((r) => r.week.slice(0, 7)))].sort();
      const pm = months[months.indexOf(f.month) - 1];
      if (pm) {
        const prev = Object.assign({}, AD.sum(ads.filter((r) => AD.keep(r, Object.assign({}, f, { month: pm })))));
        const pr = AD.rate(prev);
        o.d_spend_pct = prev.spend ? (cur.spend / prev.spend - 1) * 100 : null;
        o.d_roas_pp = o.roas_pct != null && pr.roas_pct != null ? o.roas_pct - pr.roas_pct : null;
        o.d_cpa_pct = o.cpa != null && pr.cpa ? (o.cpa / pr.cpa - 1) * 100 : null;
        o.d_ncac_pct = o.ncac != null && pr.ncac ? (o.ncac / pr.ncac - 1) * 100 : null;
        o.d_ctr_pp = o.ctr_pct != null && pr.ctr_pct != null ? o.ctr_pct - pr.ctr_pct : null;
        o.d_cvr_pp = o.cvr_pct != null && pr.cvr_pct != null ? o.cvr_pct - pr.cvr_pct : null;
      }
    }
    return [o];
  }
});

dash.calc('ads_trend', {
  title: '주간 광고 효율 추이 (채널별)',
  description: '채널·소구 포인트·포맷 필터 반영, 기간 필터 미반영. 주 시작일(월요일) × 채널별 광고비와 효율 지표',
  inputs: ['ads'],
  fn: (ads) => {
    const f = AD.P();
    const by = {};
    ads.forEach((r) => { if (!AD.keep(r, f, ['month'])) return; const k = r.week + '|' + r.channel; (by[k] = by[k] || { week: r.week, channel: r.channel, rows: [] }).rows.push(r); });
    return Object.values(by).map((d) => { const s = AD.sum(d.rows); return Object.assign({ week: d.week, channel: d.channel, spend: s.spend }, AD.rate(s)); }).sort((a, b) => (a.week < b.week ? -1 : a.week > b.week ? 1 : a.channel < b.channel ? -1 : 1));
  }
});

dash.calc('ads_channel', {
  title: '채널별 광고 효율',
  description: '기간·소구 포인트·포맷 필터 반영. 광고비 비중은 필터 범위 내 전체 광고비 대비',
  inputs: ['ads'],
  fn: (ads) => {
    const f = AD.P();
    const rows = ads.filter((r) => AD.keep(r, f, ['ch']));
    const tot = AD.sum(rows).spend;
    return ['Meta', 'Google'].map((ch) => { const s = AD.sum(rows.filter((r) => r.channel === ch)); return Object.assign({ channel: ch, spend: s.spend, spend_share_pct: tot ? s.spend / tot * 100 : null, revenue: s.revenue, purchases: s.purchases }, AD.rate(s)); });
  }
});

dash.calc('ads_creative', {
  title: '소재별 광고 효율 및 판정',
  description: '기간·채널·소구 포인트·포맷 필터 반영. 판정 기준: 같은 채널 평균 ROAS 대비 120% 이상 효율 상위, 80% 이하 효율 하위. 피로도는 전체 기간 주간 CTR 기준 최근 3주 평균이 최고 3주 평균의 70% 미만일 때 감지. 광고비 비중 2% 미만은 판정 보류',
  inputs: ['ads'],
  fn: (ads) => {
    const f = AD.P();
    const rows = ads.filter((r) => AD.keep(r, f));
    const totSpend = AD.sum(rows).spend;
    const chAvg = {};
    ['Meta', 'Google'].forEach((ch) => { chAvg[ch] = AD.rate(AD.sum(rows.filter((r) => r.channel === ch))).roas_pct; });
    const by = {};
    rows.forEach((r) => { (by[r.creative_id] = by[r.creative_id] || { meta: r, rows: [] }).rows.push(r); });
    return Object.values(by).map(({ meta, rows: rs }) => {
      const s = AD.sum(rs); const rt = AD.rate(s);
      const wk = ads.filter((r) => r.creative_id === meta.creative_id).sort((a, b) => (a.week < b.week ? -1 : 1)).map((r) => (+r.impressions ? +r.clicks / +r.impressions * 100 : 0));
      let fatigue = false, ctrDrop = null;
      if (wk.length >= 6) {
        let peak = 0; for (let i = 0; i + 3 <= wk.length; i++) peak = Math.max(peak, (wk[i] + wk[i + 1] + wk[i + 2]) / 3);
        const last = (wk[wk.length - 1] + wk[wk.length - 2] + wk[wk.length - 3]) / 3;
        ctrDrop = peak ? (last / peak - 1) * 100 : null; fatigue = peak ? last / peak < 0.7 : false;
      }
      const share = totSpend ? s.spend / totSpend * 100 : 0;
      const rel = chAvg[meta.channel] && rt.roas_pct != null ? rt.roas_pct / chAvg[meta.channel] * 100 : null;
      let verdict, level;
      if (share < 2) { verdict = '판정 보류(광고비 비중 2% 미만)'; level = 'none'; }
      else if (fatigue && rel != null && rel < 100) { verdict = '피로도·효율 하락: 소재 교체'; level = 'bad'; }
      else if (rel != null && rel >= 120) { verdict = '효율 상위: 예산 증액 검토'; level = 'ok'; }
      else if (rel != null && rel <= 80) { verdict = '효율 하위: 개선 또는 중단 검토'; level = 'bad'; }
      else if (fatigue) { verdict = '피로도 감지: 변형 소재 준비'; level = 'warn'; }
      else { verdict = '유지'; level = 'keep'; }
      return Object.assign({ creative_id: meta.creative_id, creative_name: meta.creative_name, channel: meta.channel, campaign: meta.campaign, adset: meta.adset, format: meta.format, appeal: meta.appeal, product: meta.product, spend: s.spend, spend_share_pct: share, revenue: s.revenue, purchases: s.purchases, vs_channel_roas_pct: rel, ctr_change_pct: ctrDrop, fatigue, verdict, level }, rt);
    });
  }
});

dash.calc('ads_dim', {
  title: '소구 포인트·포맷별 광고 효율',
  description: '기간·채널 필터 반영. 고른 기준(소구 포인트 또는 포맷)별 광고비, ROAS, CPA',
  inputs: ['ads'],
  fn: (ads) => {
    const f = AD.P();
    const rows = ads.filter((r) => AD.keep(r, f, ['appeal', 'format']));
    const by = {};
    rows.forEach((r) => { const k = r[f.dim]; (by[k] = by[k] || []).push(r); });
    return Object.entries(by).map(([key, rs]) => { const s = AD.sum(rs); return Object.assign({ key, spend: s.spend }, AD.rate(s)); }).sort((a, b) => (b.roas_pct || 0) - (a.roas_pct || 0));
  }
});

(function () {
  const one = (id) => { const d = dash.data(id); return d.status === 'ok' && d.data && d.data[0] ? d.data[0] : null; };
  const pct = (v) => (v == null ? '—' : (+v).toFixed(1) + '%');
  const roas = (v) => (v == null ? '—' : Math.round(v).toLocaleString('ko-KR') + '%');
  const dlt = (v, unit, goodUp) => {
    if (v == null) return { t: '', c: '' };
    const t = (v >= 0 ? '+' : '') + v.toFixed(1) + unit;
    return { t: '전월 대비 ' + t, c: (v >= 0) === goodUp ? BT.C.g : BT.C.red };
  };
  const MET = { roas: ['ROAS', roas], cpa: ['CPA', BT.won], ncac: ['신규 고객 획득 비용', BT.won], ctr_pct: ['CTR', pct], cvr_pct: ['CVR', pct], spend: ['광고비', BT.eok] };

  dash.draw('ad_month', (sel) => {
    const s = dash.data('ads');
    const months = s.status === 'ok' ? [...new Set(s.data.map((r) => r.week.slice(0, 7)))].sort() : [];
    sel.replaceChildren(new Option('전체', ''), ...months.map((m) => new Option('2027년 ' + BT.mlabel(m), m)));
    sel.value = AD.P().month;
    sel.onchange = () => dash.setParams({ ad_month: sel.value || null });
  });
  document.querySelectorAll('.bt select[data-ad]').forEach((s) => s.addEventListener('change', () => { const o = {}; o[s.dataset.ad] = s.value || null; dash.setParams(o); }));
  dash.onData(() => {
    const p = dash.params() || {};
    document.querySelectorAll('.bt select[data-ad]').forEach((s) => { if (document.activeElement !== s) s.value = p[s.dataset.ad] || s.options[0].value; });
  });

  function t(name, field, fmt) {
    dash.draw(name, (el) => {
      const d = dash.data('ads_kpi'); BT.settle(el, d);
      if (d.status === 'error') { el.textContent = '데이터 로드 실패'; return; }
      const r = one('ads_kpi'); el.textContent = r ? fmt(r[field]) : '—';
    });
  }
  t('ad_t_spend', 'spend', BT.eok); t('ad_t_roas', 'roas_pct', roas); t('ad_t_cpa', 'cpa', BT.won);
  t('ad_t_ncac', 'ncac', BT.won); t('ad_t_ctr', 'ctr_pct', pct); t('ad_t_cvr', 'cvr_pct', pct);
  t('ad_t_rev', 'revenue', BT.eok); t('ad_t_pur', 'purchases', (v) => BT.n(v) + '건');
  function dd(name, field, unit, goodUp) {
    dash.draw(name, (el) => {
      const r = one('ads_kpi');
      if (!r || r[field] == null) { el.textContent = AD.P().month ? '전월 데이터 없음' : '기간 선택 시 전월 대비 표시'; el.style.color = ''; return; }
      const x = dlt(r[field], unit, goodUp); el.textContent = x.t; el.style.color = x.c;
    });
  }
  dd('ad_d_spend', 'd_spend_pct', '%', true); dd('ad_d_roas', 'd_roas_pp', '%p', true); dd('ad_d_cpa', 'd_cpa_pct', '%', false);
  dd('ad_d_ncac', 'd_ncac_pct', '%', false); dd('ad_d_ctr', 'd_ctr_pp', '%p', true); dd('ad_d_cvr', 'd_cvr_pp', '%p', true);

  dash.draw('ad_note', (el) => {
    const c = dash.data('ads_creative');
    if (c.status !== 'ok' || !c.data) { el.textContent = '—'; return; }
    const ranked = c.data.filter((r) => r.level !== 'none' && r.roas_pct != null).sort((a, b) => b.roas_pct - a.roas_pct);
    if (!ranked.length) { el.textContent = '선택 조건 해당 소재 없음.'; return; }
    const best = ranked[0];
    const bad = c.data.filter((r) => r.level === 'bad').length, fat = c.data.filter((r) => r.fatigue).length;
    el.textContent = '효율 최상위 소재: ' + best.creative_name + '(' + best.channel + ', ROAS ' + roas(best.roas_pct) + ', CPA ' + BT.won(best.cpa) + '). 개선·교체 대상 ' + bad + '개, 피로도 감지 ' + fat + '개.';
  });

  dash.draw('ch_ad_trend', (el) => {
    const st = dash.data('ads_trend');
    if (st.status === 'error') { BT.failBox(el, '광고 추이 데이터 로드 실패'); return; }
    if (st.status !== 'ok' || !st.data) { el.replaceChildren(); return; }
    const mk = AD.P().metric === 'roas' ? 'roas_pct' : AD.P().metric;
    const [label, fmt] = MET[AD.P().metric] || MET.roas;
    const rows = st.data.filter((d) => d[mk] != null);
    if (!rows.length) { BT.emptyMsg(el, '선택 조건 해당 데이터 없음'); return; }
    const weeks = [...new Set(rows.map((d) => d.week))].sort();
    const chs = [...new Set(rows.map((d) => d.channel))];
    const col = { Meta: BT.C.g, Google: BT.C.red };
    const W = el.clientWidth || 600, H = 260, m = { t: 16, r: 16, b: 28, l: 64 };
    el.replaceChildren(); const tip = BT.tipBox(el);
    const svg = d3.select(el).insert('svg', ':first-child').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', '주간 채널별 ' + label + ' 추이');
    const x = d3.scalePoint().domain(weeks).range([m.l + 6, W - m.r - 6]);
    const y = d3.scaleLinear().domain([0, (d3.max(rows, (d) => d[mk]) || 1) * 1.15]).nice(5).range([H - m.b, m.t]);
    svg.append('g').selectAll('line').data(y.ticks(5)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', (d) => y(d)).attr('y2', (d) => y(d)).attr('stroke', BT.C.g7);
    svg.append('g').selectAll('text').data(y.ticks(5)).join('text').attr('x', m.l - 8).attr('y', (d) => y(d) + 4).attr('text-anchor', 'end').text((d) => fmt(d));
    const every = Math.max(1, Math.ceil(weeks.length / Math.max(2, Math.floor((W - m.l) / 70))));
    svg.append('g').selectAll('text').data(weeks.filter((d, i) => i % every === 0)).join('text').attr('x', (d) => x(d)).attr('y', H - 8).attr('text-anchor', 'middle').text((d) => (+d.slice(5, 7)) + '/' + (+d.slice(8)));
    chs.forEach((ch) => {
      const s = rows.filter((d) => d.channel === ch);
      svg.append('path').datum(s).attr('fill', 'none').attr('stroke', col[ch] || BT.C.g5).attr('stroke-width', 2.5).attr('d', d3.line().x((d) => x(d.week)).y((d) => y(d[mk])));
      svg.append('g').selectAll('circle').data(s).join('circle').attr('cx', (d) => x(d.week)).attr('cy', (d) => y(d[mk])).attr('r', 3).attr('fill', col[ch] || BT.C.g5);
    });
    const stepW = weeks.length > 1 ? x(weeks[1]) - x(weeks[0]) : W;
    svg.append('g').selectAll('rect').data(weeks).join('rect').attr('x', (d) => x(d) - stepW / 2).attr('width', stepW).attr('y', m.t).attr('height', H - m.t - m.b).attr('fill', 'transparent')
      .on('pointermove', (ev, w) => { const [px, py] = d3.pointer(ev, el); BT.showTip(el, tip, [w + ' 주 ' + label].concat(chs.map((ch) => { const r = rows.find((d) => d.week === w && d.channel === ch); return ch + ' ' + (r ? fmt(r[mk]) : '—') + (r ? ' · 광고비 ' + BT.eok(r.spend) : ''); })), px, py); })
      .on('pointerleave', () => { tip.hidden = true; });
  });

  dash.draw('ad_ch_body', (tb) => {
    const st = dash.data('ads_channel'); tb.replaceChildren();
    if (st.status === 'error') { const td = tb.insertRow().insertCell(); td.colSpan = 9; td.textContent = '채널별 데이터 로드 실패'; td.style.color = '#DC2626'; return; }
    if (st.status !== 'ok' || !st.data) return;
    st.data.forEach((r) => {
      const tr = tb.insertRow(); tr.dataset.key = encodeURIComponent(r.channel);
      tr.insertCell().textContent = r.channel;
      [[r.spend, BT.eok], [r.spend_share_pct, pct], [r.revenue, BT.eok], [r.roas_pct, roas], [r.cpa, BT.won], [r.ncac, BT.won], [r.ctr_pct, pct], [r.cvr_pct, pct]].forEach(([v, f]) => { const c = tr.insertCell(); c.className = 'r num'; c.textContent = f(v); });
    });
  });

  dash.draw('ad_cr_body', (tb) => {
    const st = dash.data('ads_creative'); tb.replaceChildren();
    if (st.status === 'error') { const td = tb.insertRow().insertCell(); td.colSpan = 11; td.textContent = '소재별 데이터 로드 실패'; td.style.color = '#DC2626'; return; }
    if (st.status !== 'ok' || !st.data) return;
    if (!st.data.length) { const td = tb.insertRow().insertCell(); td.colSpan = 11; td.className = 'muted'; td.textContent = '선택 조건 해당 소재 없음'; return; }
    const sk = AD.P().sort;
    const key = { roas: 'roas_pct', cpa: 'cpa', spend: 'spend', ctr: 'ctr_pct', ncac: 'ncac' }[sk] || 'roas_pct';
    const asc = key === 'cpa' || key === 'ncac';
    const rows = st.data.slice().sort((a, b) => { const x = a[key], y = b[key]; if (x == null) return 1; if (y == null) return -1; return asc ? x - y : y - x; });
    rows.forEach((r, i) => {
      const tr = tb.insertRow(); tr.dataset.key = encodeURIComponent(r.creative_id);
      const c0 = tr.insertCell(); c0.className = 'ad-cr';
      const nm = document.createElement('b'); nm.textContent = r.creative_name;
      const meta = document.createElement('small'); meta.textContent = r.creative_id + ' · ' + r.channel + ' · ' + r.campaign + ' · ' + r.format + ' · ' + r.appeal;
      c0.append(nm, meta);
      [[r.spend, BT.eok], [r.revenue, BT.eok], [r.roas_pct, roas], [r.cpa, BT.won], [r.ncac, BT.won], [r.ctr_pct, pct], [r.cvr_pct, pct]].forEach(([v, f]) => { const c = tr.insertCell(); c.className = 'r num'; c.textContent = f(v); });
      const cr = tr.lastChild.previousSibling; // CTR cell
      const cv = tr.insertCell(); cv.className = 'r num';
      cv.textContent = r.vs_channel_roas_pct == null ? '—' : Math.round(r.vs_channel_roas_pct) + '%';
      if (r.vs_channel_roas_pct != null) cv.style.color = r.vs_channel_roas_pct >= 100 ? BT.C.g : BT.C.red;
      const cf = tr.insertCell(); cf.className = 'r num';
      cf.textContent = r.ctr_change_pct == null ? '—' : (r.ctr_change_pct >= 0 ? '+' : '') + r.ctr_change_pct.toFixed(0) + '%';
      if (r.fatigue) cf.style.color = BT.C.red;
      const cj = tr.insertCell();
      const b = document.createElement('span'); b.className = 'ov-badge sm is-' + ({ ok: 'ok', bad: 'bad', warn: 'warn', keep: 'keep', none: 'none' }[r.level]); b.textContent = r.verdict;
      cj.appendChild(b);
      if (cr) cr.title = '최고 3주 대비 최근 3주 CTR 변화 ' + (r.ctr_change_pct == null ? '—' : r.ctr_change_pct.toFixed(0) + '%');
    });
  });

  dash.draw('ch_ad_dim', (el) => {
    const st = dash.data('ads_dim');
    if (st.status === 'error') { BT.failBox(el, '소구 포인트별 데이터 로드 실패'); return; }
    if (st.status !== 'ok' || !st.data) { el.replaceChildren(); return; }
    const rows = st.data.filter((d) => d.roas_pct != null);
    if (!rows.length) { BT.emptyMsg(el, '선택 조건 해당 데이터 없음'); return; }
    el.replaceChildren(); const tip = BT.tipBox(el);
    const W = el.clientWidth || 600, rh = 36, m = { t: 4, r: 150, b: 4, l: 96 };
    const H = m.t + m.b + rows.length * rh;
    const svg = d3.select(el).insert('svg', ':first-child').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', '기준별 ROAS 막대');
    const x = d3.scaleLinear().domain([0, d3.max(rows, (d) => d.roas_pct) || 1]).range([m.l, W - m.r]);
    const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (d, i) => 'translate(0,' + (m.t + i * rh) + ')');
    g.append('text').attr('x', m.l - 10).attr('y', rh / 2 + 4).attr('text-anchor', 'end').style('fill', '#374151').style('font-size', '13px').text((d) => d.key);
    g.append('rect').attr('x', m.l).attr('y', 8).attr('height', rh - 16).attr('rx', 3).attr('width', (d) => Math.max(1, x(d.roas_pct) - m.l)).attr('fill', (d, i) => (i === 0 ? BT.C.g : '#93C5FD'));
    g.append('text').attr('x', (d) => x(d.roas_pct) + 8).attr('y', rh / 2 + 4).style('fill', '#111827').style('font-size', '12px').text((d) => 'ROAS ' + roas(d.roas_pct) + ' · CPA ' + BT.won(d.cpa));
    g.on('pointermove', (ev, d) => { const [px, py] = d3.pointer(ev, el); BT.showTip(el, tip, [d.key, '광고비 ' + BT.eok(d.spend), 'ROAS ' + roas(d.roas_pct) + ' · CPA ' + BT.won(d.cpa), 'CTR ' + pct(d.ctr_pct) + ' · CVR ' + pct(d.cvr_pct)], px, py); })
      .on('pointerleave', () => { tip.hidden = true; });
  });
})();
