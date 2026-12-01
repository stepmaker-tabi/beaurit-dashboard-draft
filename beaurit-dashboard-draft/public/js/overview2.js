/* ---------- 목표 진행 판정 · 격차 · 엔진 진단 ---------- */
window.OV = {
  // 2026년 기준값(클라이언트 제공 자료) 및 킥오프 합의 목표
  REF: {
    repeat90: { v: 8.3, label: '2026 기준 8.3%', src: '토핑2 신규 고객 추가 구매율, 2026-10-21 분석' },
    renew12: { v: 54, label: '2026 기준 54%', src: '코어클럽 첫 결제 후 재결제율, 2026-10-21 분석' },
    gonggu: { v: 150000000, label: '목표 1.5억', src: '공구 건당 매출 목표, 2026-11-24 킥오프' }
  },
  ACT: {
    e1: { ok: '성과 소재·랜딩 유지, 광고 예산 단계적 확대 검토', warn: '토핑2 광고용 상세페이지 전환율 점검, 진입가·옵션 구조 테스트 우선 적용', bad: '광고 소재·랜딩 전면 점검, 신규 고객용 패키지 재선정' },
    e2: { ok: '교차 제안 상품 확대, CRM 자동화 범위 확장', warn: '첫 구매 후 2~4주 차 CRM 메시지 배치, 최다 교차 경로 상품 제안', bad: '0~90일 CRM 시나리오 우선 가동, 첫 구매 상품별 교차 제안 상품 지정' },
    e3: { ok: '제품 + 구독권 결합 패키지 판매 확대', warn: '1→2회차 온보딩 메시지 보강', bad: '1→2회차 이탈 원인 점검, 결합 패키지 우선 적용' },
    e4: { ok: '공구 유입 고객 대상 회수 시나리오 적용 확대', warn: '공구 콘텐츠 상시 광고 재활용 적용', bad: '공구 인플루언서 선정 기준 재점검, 브랜디드 콘텐츠 집행 기준 적용' }
  },
  STATUS: (ratio) => (ratio == null ? null : ratio >= 1 ? '양호' : ratio >= 0.9 ? '주의' : '미흡')
};

dash.calc('outlook', {
  title: '목표 진행 판정 및 연말 전망',
  description: '매출유형 필터 반영. 진도 차이 = 연간 목표 대비 누적 달성률 - 기준월까지 월 목표 누적 비중. 판정: 0%p 이상 정상, -5%p 이상 주의, 그 미만 위험. 연말 예상 = 누적 매출 + 최근 3개월 월평균 × 잔여 개월(추정). 격차 분해는 필터와 무관하게 상품·구독 구분',
  inputs: ['sales', 'targets'],
  fn: (sales, targets) => {
    const p = BT.P();
    const key = p.f_rev === '상품' ? 'product_target' : p.f_rev === '구독' ? 'sub_target' : 'total_target';
    const months = [...new Set(sales.map((r) => r.date.slice(0, 7)))].sort();
    const through = p.f_month || months[months.length - 1] || '';
    const mo = {}, typ = { 상품: 0, 구독: 0 };
    sales.forEach((r) => {
      const m = r.date.slice(0, 7);
      if (m > through) return;
      typ[r.rev_type] = (typ[r.rev_type] || 0) + (+r.revenue);
      if (p.f_rev && r.rev_type !== p.f_rev) return;
      mo[m] = (mo[m] || 0) + (+r.revenue);
    });
    const done = months.filter((m) => m <= through);
    const ytd = done.reduce((s, m) => s + (mo[m] || 0), 0);
    const year = targets.reduce((s, t) => s + (+t[key] || 0), 0);
    const tDone = targets.filter((t) => t.month <= through);
    const tYtd = tDone.reduce((s, t) => s + (+t[key] || 0), 0);
    const left = targets.length - tDone.length;
    const recent = done.slice(-3);
    const recentAvg = recent.length ? recent.reduce((s, m) => s + (mo[m] || 0), 0) / recent.length : null;
    const forecast = recentAvg == null ? null : ytd + recentAvg * left;
    const need = left > 0 ? Math.max(0, year - ytd) / left : null;
    const attain = year ? ytd / year * 100 : null, pace = year ? tYtd / year * 100 : null;
    const gap = attain == null ? null : attain - pace;
    const pt = tDone.reduce((s, t) => s + (+t.product_target || 0), 0), st = tDone.reduce((s, t) => s + (+t.sub_target || 0), 0);
    const pg = typ['상품'] - pt, sg = typ['구독'] - st;
    let worst = null;
    done.forEach((m) => { const t = targets.find((x) => x.month === m); if (!t) return; const g = (mo[m] || 0) - (+t[key] || 0); if (!worst || g < worst.g) worst = { m, g }; });
    return [{
      through_month: through, status: gap == null ? null : gap >= 0 ? '정상' : gap >= -5 ? '주의' : '위험', gap_pp: gap,
      forecast_year: forecast, forecast_pct: forecast != null && year ? forecast / year * 100 : null, year_target: year,
      recent3_avg: recentAvg, need_per_month: need, need_vs_recent_pct: need != null && recentAvg ? (need / recentAvg - 1) * 100 : null,
      ytd_gap: ytd - tYtd, product_gap: pg, sub_gap: sg,
      product_gap_share_pct: (pg < 0 || sg < 0) ? Math.min(0, pg) / (Math.min(0, pg) + Math.min(0, sg) || 1) * 100 : null,
      worst_month: worst ? worst.m : null, worst_gap: worst ? worst.g : null
    }];
  }
});

dash.calc('engine_diag', {
  title: '엔진별 핵심 지표 진단',
  description: '엔진별 대표 지표의 현재값과 기준값 비교. 기준값 대비 비율 100% 이상 양호, 90% 이상 주의, 그 미만 미흡. ① 비행사기간 일평균 상품 매출(최근 월 ÷ 첫 월), ② 관찰 기간 충족 최근 코호트 90일 재구매율, ③ 최근 월 코어클럽 1→2회 재결제율, ④ 공구 평균 기간 매출. 기준값 출처는 ref_source',
  inputs: ['sales', 'repeat', 'sub_metrics', 'events_rev'],
  fn: (sales, repeat, sub_metrics, events_rev) => {
    const days = {}, off = {};
    sales.forEach((r) => { if (r.rev_type !== '상품') return; const m = r.date.slice(0, 7); days[m] = days[m] || new Set(); if (r.period === '비행사') { off[m] = (off[m] || 0) + (+r.revenue); days[m].add(r.date); } });
    const ms = Object.keys(off).sort();
    const per = (m) => (days[m] && days[m].size ? off[m] / days[m].size : null);
    const e1cur = ms.length ? per(ms[ms.length - 1]) : null, e1ref = ms.length ? per(ms[0]) : null;
    const asof = sales.reduce((m, r) => (r.date > m ? r.date : m), '');
    const coh = {};
    repeat.forEach((r) => { const d = coh[r.first_month] || (coh[r.first_month] = { b: 0, r: 0 }); d.b += +r.customers; if (r.second_product !== '미구매' && r.days_bucket && r.days_bucket !== '91+') d.r += +r.customers; });
    const mature = Object.keys(coh).sort().filter((m) => (new Date(asof + 'T00:00:00Z') - new Date(m + '-15T00:00:00Z')) / 864e5 >= 90);
    const lm = mature[mature.length - 1];
    const e2cur = lm && coh[lm].b ? coh[lm].r / coh[lm].b * 100 : null;
    const core = sub_metrics.filter((r) => r.product === '코어클럽' && r.renew_1to2_pct !== '' && r.renew_1to2_pct != null).sort((a, b) => (a.month < b.month ? -1 : 1));
    const e3cur = core.length ? +core[core.length - 1].renew_1to2_pct : null;
    const gg = events_rev.filter((e) => e.type === '공구');
    const e4cur = gg.length ? gg.reduce((s, e) => s + e.revenue, 0) / gg.length : null;
    const row = (engine, kpi, cur, ref, refLabel, refSrc, unit, act, owner, tab, basis) => {
      const ratio = cur != null && ref ? cur / ref : null; const st = OV.STATUS(ratio);
      return { engine, kpi, current: cur, unit, reference: ref, ref_label: refLabel, ref_source: refSrc, ratio_pct: ratio == null ? null : ratio * 100, status: st, action: st === '양호' ? OV.ACT[act].ok : st === '주의' ? OV.ACT[act].warn : st === '미흡' ? OV.ACT[act].bad : '데이터 확보 후 판정', owner, tab, basis };
    };
    return [
      row('① 상시 유입', '비행사기간 일평균 상품 매출', e1cur, e1ref, (ms[0] ? BT.mlabel(ms[0]) : '') + ' 기준 ' + BT.eok(e1ref), '데이터 첫 월 실적', 'won', 'e1', 'MOB 타비·캐시 / 뷰릿', 'product', ms.length ? BT.mlabel(ms[ms.length - 1]) + ' 기준' : ''),
      row('② 재구매·교차', '90일 내 재구매율', e2cur, OV.REF.repeat90.v, OV.REF.repeat90.label, OV.REF.repeat90.src, 'pct', 'e2', 'MOB / 뷰릿', 'repeat', lm ? BT.mlabel(lm) + ' 첫 구매 코호트' : '관찰 기간 충족 코호트 없음'),
      row('③ 구독', '코어클럽 1→2회 재결제율', e3cur, OV.REF.renew12.v, OV.REF.renew12.label, OV.REF.renew12.src, 'pct', 'e3', 'MOB / 뷰릿', 'subscription', core.length ? BT.mlabel(core[core.length - 1].month) + ' 기준' : ''),
      row('④ 행사·공구', '공구 평균 기간 매출', e4cur, OV.REF.gonggu.v, OV.REF.gonggu.label, OV.REF.gonggu.src, 'won', 'e4', '뷰릿 / MOB', 'product', gg.length + '건 평균')
    ];
  }
});

(function () {
  const one = (id) => { const d = dash.data(id); return d.status === 'ok' && d.data && d.data[0] ? d.data[0] : null; };
  const sgn = (v, f) => (v == null ? '—' : (v >= 0 ? '+' : '') + f(v));
  const eokS = (v) => (v == null ? '—' : (v < 0 ? '-' : '+') + BT.eok(Math.abs(v)));
  const badgeCls = { 정상: 'ok', 양호: 'ok', 주의: 'warn', 위험: 'bad', 미흡: 'bad' };

  dash.draw('ov_status', (el) => {
    const r = one('outlook'); BT.settle(el, dash.data('outlook'));
    el.className = 'ov-badge'; el.textContent = r && r.status ? r.status : '—';
    if (r && r.status) el.classList.add('is-' + badgeCls[r.status]);
  });
  dash.draw('ov_gap', (el) => { const r = one('outlook'); el.textContent = r ? sgn(r.gap_pp, (v) => v.toFixed(1) + '%p') : '—'; });
  dash.draw('ov_fc', (el) => { const r = one('outlook'); BT.settle(el, dash.data('outlook')); el.textContent = r ? BT.eok(r.forecast_year) : '—'; });
  dash.draw('ov_fc_pct', (el) => { const r = one('outlook'); el.textContent = r ? BT.pct(r.forecast_pct) : '—'; if (r && r.forecast_pct != null) el.style.color = r.forecast_pct >= 100 ? BT.C.g : BT.C.red; });
  dash.draw('ov_need', (el) => { const r = one('outlook'); BT.settle(el, dash.data('outlook')); el.textContent = r ? BT.eok(r.need_per_month) : '—'; });
  dash.draw('ov_recent', (el) => { const r = one('outlook'); el.textContent = r ? BT.eok(r.recent3_avg) : '—'; });
  dash.draw('ov_need_up', (el) => { const r = one('outlook'); el.textContent = r ? sgn(r.need_vs_recent_pct, (v) => v.toFixed(1) + '%') : '—'; if (r && r.need_vs_recent_pct != null) el.style.color = r.need_vs_recent_pct > 0 ? BT.C.red : BT.C.g; });
  dash.draw('ov_gap_total', (el) => { const r = one('outlook'); BT.settle(el, dash.data('outlook')); el.textContent = r ? eokS(r.ytd_gap) : '—'; if (r) el.style.color = r.ytd_gap >= 0 ? BT.C.g : BT.C.red; });
  dash.draw('ov_gap_prod', (el) => { const r = one('outlook'); el.textContent = r ? eokS(r.product_gap) : '—'; });
  dash.draw('ov_gap_sub', (el) => { const r = one('outlook'); el.textContent = r ? eokS(r.sub_gap) : '—'; });
  dash.draw('ov_gap_share', (el) => { const r = one('outlook'); el.textContent = r && r.product_gap_share_pct != null ? BT.pct(r.product_gap_share_pct) : '—'; });
  dash.draw('ov_worst', (el) => { const r = one('outlook'); el.textContent = r && r.worst_month ? BT.mlabel(r.worst_month) + ' ' + eokS(r.worst_gap) : '—'; });
  dash.draw('ov_through', (el) => { const r = one('outlook'); el.textContent = r && r.through_month ? '2027년 1월~' + BT.mlabel(r.through_month) + ' 누적 기준' : '—'; });

  dash.draw('diag_body', (tb) => {
    const st = dash.data('engine_diag');
    tb.replaceChildren();
    if (st.status === 'error') { const td = tb.insertRow().insertCell(); td.colSpan = 7; td.textContent = '엔진 진단 데이터 로드 실패'; td.style.color = '#DC2626'; return; }
    if (st.status !== 'ok' || !st.data) return;
    st.data.forEach((r) => {
      const tr = tb.insertRow(); tr.dataset.key = encodeURIComponent(r.engine);
      const c0 = tr.insertCell(); const b0 = document.createElement('b'); b0.textContent = r.engine; const s0 = document.createElement('small'); s0.textContent = r.kpi; c0.className = 'dg-eng'; c0.append(b0, s0);
      const c1 = tr.insertCell(); c1.className = 'r num'; c1.textContent = r.unit === 'pct' ? BT.pct(r.current) : BT.eok(r.current);
      const sb = document.createElement('small'); sb.className = 'dg-basis'; sb.textContent = r.basis; c1.appendChild(sb);
      const c2 = tr.insertCell(); c2.className = 'r'; c2.textContent = r.ref_label; c2.title = r.ref_source;
      const c3 = tr.insertCell(); const bd = document.createElement('span'); bd.className = 'ov-badge sm' + (r.status ? ' is-' + badgeCls[r.status] : ''); bd.textContent = r.status || '판정 보류'; c3.appendChild(bd);
      const pr = document.createElement('small'); pr.className = 'dg-basis'; pr.textContent = r.ratio_pct == null ? '' : '기준 대비 ' + r.ratio_pct.toFixed(0) + '%'; c3.appendChild(pr);
      const c4 = tr.insertCell(); c4.className = 'dg-act'; c4.textContent = r.action;
      const c5 = tr.insertCell(); c5.textContent = r.owner;
      const c6 = tr.insertCell();
      if (r.engine.slice(0, 1) === '①') {
        const ga = document.createElement('button'); ga.type = 'button'; ga.className = 'dg-link';
        ga.textContent = '광고 성과';
        ga.addEventListener('click', () => { const t = document.querySelector('.bt .tab[data-tab="ads"]'); if (t) t.click(); });
        c6.appendChild(ga);
      }
      const go2 = document.createElement('button'); go2.type = 'button'; go2.className = 'dg-link';
      go2.textContent = '상세 지표';
      go2.addEventListener('click', () => { const t = document.querySelector('.bt .tab[data-tab="' + r.tab + '"]'); if (t) t.click(); });
      c6.appendChild(go2);
    });
  });
})();
