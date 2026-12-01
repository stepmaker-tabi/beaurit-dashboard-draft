/* ---------- 탭별 인사이트: 현재 상황 > 원인 분석 > 다음 액션 ---------- */
window.INS = (function () {
  const e = (v) => BT.eok(v);
  const p1 = (v) => (v == null || isNaN(v) ? '—' : (+v).toFixed(1) + '%');
  const pp = (v) => (v == null || isNaN(v) ? '—' : (v >= 0 ? '+' : '') + (+v).toFixed(1) + '%p');
  const sg = (v) => (v == null || isNaN(v) ? '—' : (v >= 0 ? '+' : '') + (+v).toFixed(1) + '%');
  const se = (v) => (v == null || isNaN(v) ? '—' : (v < 0 ? '-' : '+') + BT.eok(Math.abs(v)));
  const won = (v) => BT.won(v);
  const out = () => { const a = []; const add = (part, text, tag) => { if (text) a.push({ part, text, tag: tag || '' }); }; return { a, add }; };
  const avg = (xs) => { const v = xs.filter((x) => x != null && !isNaN(x)); return v.length ? v.reduce((s, x) => s + (+x), 0) / v.length : null; };
  return { e, p1, pp, sg, se, won, out, avg };
})();

dash.calc('ins_overview', {
  title: '인사이트: 개요',
  description: '목표 진행 판정·연말 전망·격차 분해·엔진별 진단 결과를 현재 상황, 원인, 다음 액션 문장으로 요약. 매출유형 필터 반영',
  inputs: ['kpi', 'outlook', 'engine_diag'],
  fn: (kpi, outlook, diag) => {
    const { a, add } = INS.out();
    const k = kpi[0] || {}, o = outlook[0] || {};
    const through = o.through_month ? '2027년 1월~' + BT.mlabel(o.through_month) : '선택 기간';
    add('situation', through + ' 누적 매출 ' + INS.e(k.cum_rev) + ', 동기간 목표 대비 ' + INS.p1(k.attain_pct) + '. 진행 판정 ' + (o.status || '—') + '(목표 진도 대비 ' + INS.pp(o.gap_pp) + ').');
    add('situation', '최근 3개월 평균 유지 시 연말 예상 매출 ' + INS.e(o.forecast_year) + '(연간 목표 대비 ' + INS.p1(o.forecast_pct) + ', 추정).');
    if (o.need_per_month != null) add('situation', '연간 목표 도달에 필요한 잔여 월평균 매출 ' + INS.e(o.need_per_month) + '. 최근 3개월 평균 대비 ' + INS.sg(o.need_vs_recent_pct) + '.');
    if (o.product_gap != null && o.sub_gap != null) {
      const big = Math.abs(Math.min(0, o.product_gap)) >= Math.abs(Math.min(0, o.sub_gap)) ? '상품' : '구독';
      add('cause', '동기간 격차 ' + INS.se(o.ytd_gap) + ' 중 상품 ' + INS.se(o.product_gap) + ', 구독 ' + INS.se(o.sub_gap) + '. 미달 주원인은 ' + big + ' 매출' + (o.product_gap_share_pct != null ? '(미달분 중 상품 비중 ' + INS.p1(o.product_gap_share_pct) + ')' : '') + '.');
    }
    if (o.worst_month) add('cause', '최대 미달 월 ' + BT.mlabel(o.worst_month) + '(' + INS.se(o.worst_gap) + '). 해당 월 행사 일정·광고비 변동 확인 필요.');
    const weak = diag.filter((d) => d.status === '미흡' || d.status === '주의');
    weak.forEach((d) => add('cause', d.engine + ' ' + d.kpi + ' 기준 대비 ' + (d.ratio_pct == null ? '—' : Math.round(d.ratio_pct) + '%') + '(' + d.status + ').', d.engine.slice(0, 1)));
    if (!weak.length) add('cause', '엔진별 대표 지표 모두 기준값 이상. 목표 미달은 절대 규모(유입량·객단가) 부족 영향으로 판단.');
    weak.sort((x, y) => (x.ratio_pct || 0) - (y.ratio_pct || 0)).slice(0, 3).forEach((d) => add('action', d.action + '.', d.engine.slice(0, 1)));
    if (o.need_vs_recent_pct != null && o.need_vs_recent_pct > 30) add('action', '필요 월 매출이 최근 평균 대비 ' + INS.sg(o.need_vs_recent_pct) + '로 상시 엔진만으로 회복 어려움. 하반기 행사·공구 일정 조기 확정 및 행사 유입 고객의 상시 엔진 이전 시나리오 병행.', '④');
    add('action', '주간 미팅에서 목표 모니터링 탭의 구분별 미달 항목 우선 점검.', '공통');
    return a;
  }
});

dash.calc('ins_monitor', {
  title: '인사이트: 목표 모니터링',
  description: '선택한 기간 단위·구분 기준의 최근(또는 선택) 기간 달성률, 최근 3개 기간 추세, 구분별 격차 기여를 문장으로 요약',
  inputs: ['mn_rows', 'mn_kpi'],
  fn: (rows, kpi) => {
    const { a, add } = INS.out();
    const p = MN.P(); const k = kpi[0];
    if (!k || !rows.length) return a;
    const segs = MN.SPLITS[p.split];
    const i = rows.findIndex((x) => x.period === k.period);
    const r = rows[i];
    add('situation', k.label + (k.partial ? '(진행 중)' : '') + ' 목표 ' + INS.e(k.target) + ' 대비 실적 ' + INS.e(k.actual) + ', 달성률 ' + INS.p1(k.pct) + '(' + INS.se(k.gap) + ').');
    const last3 = rows.slice(Math.max(0, i - 2), i + 1).map((x) => x.total_pct);
    if (last3.length === 3) {
      const dir = last3[2] > last3[0] + 2 ? '상승' : last3[2] < last3[0] - 2 ? '하락' : '정체';
      add('situation', '최근 3개 ' + MN.UNIT_LABEL[p.unit] + ' 기간 달성률 ' + last3.map((v) => INS.p1(v)).join(' → ') + '(' + dir + ').');
    }
    const ok = rows.filter((x) => x.total_pct != null && x.total_pct >= 100).length;
    add('situation', '전체 ' + rows.length + '개 기간 중 목표 달성 ' + ok + '개 기간.');
    const gaps = segs.filter((s) => r['t_' + s.k] != null).map((s) => ({ s, g: r['a_' + s.k] - r['t_' + s.k], pct: r['p_' + s.k] })).sort((x, y) => x.g - y.g);
    if (gaps.length && gaps[0].g < 0) {
      const tot = gaps.filter((x) => x.g < 0).reduce((s, x) => s + x.g, 0);
      gaps.filter((x) => x.g < 0).forEach((x) => add('cause', x.s.label + ' 격차 ' + INS.se(x.g) + '(달성률 ' + INS.p1(x.pct) + ', 미달분의 ' + Math.round(x.g / tot * 100) + '%).'));
    }
    if (p.split === 'product') {
      const ranked = segs.filter((s) => s.k !== 'sub').map((s) => ({ s, c: r['c_' + s.k] })).sort((x, y) => (y.c || 0) - (x.c || 0));
      add('cause', '상품 목표 대비 기여도 상위 ' + ranked.slice(0, 2).map((x) => x.s.label + ' ' + INS.p1(x.c)).join(', ') + ' · 하위 ' + ranked.slice(-1).map((x) => x.s.label + ' ' + INS.p1(x.c)).join('') + '.');
      add('cause', '상품 합계 달성률 ' + INS.p1(r.p_prod) + (r.t_t2 != null ? '. 상품군별 목표 대비 달성률은 표 참조.' : '. 상품군별 목표 미설정(시트 구성 탭)으로 상품군 단위 판정 불가.'));
    }
    if (p.split === 'period' && r.t_off != null) add('cause', '비행사기간 상품 목표는 ' + p.off + '% 가정 비중 기준(시트 상시 매출 비중 목표 미입력 시).');
    const ACT = {
      off: ['비행사기간 매출 저점 보강: 토핑2 첫 구매 상시 광고·상세페이지 개선안 우선 적용.', '①'],
      peak: ['행사기간 매출 미달: 다음 행사·공구의 사전 예열(알림 신청·리타겟팅) 일정 확정, 공구 건당 매출 기준 점검.', '④'],
      sub: ['구독 미달: 1→2회차 온보딩 메시지와 제품 + 구독권 결합 패키지 우선 적용.', '③'],
      prod: ['상품 매출 미달: 신규 유입(①)과 첫 구매 후 0~90일 CRM(②) 병행 점검.', '①②']
    };
    gaps.filter((x) => x.g < 0).slice(0, 2).forEach((x) => { const t = ACT[x.s.k]; if (t) add('action', t[0], t[1]); });
    if (p.split === 'product' && r.t_t2 == null) add('action', '#3에서 상품군별 목표 구성비 확정 후 시트 구성 탭 입력. 기여도 하위 상품군의 광고·행사 배정 재검토.', '#3');
    add('action', p.unit === 'week' ? '주간 달성률 2주 연속 90% 미만 시 이슈 미팅 소집 기준으로 운영.' : '월간 달성률 90% 미만 월은 다음 달 초 원인 리뷰 진행.', '공통');
    return a;
  }
});

dash.calc('ins_ads', {
  title: '인사이트: 광고 성과',
  description: '광고 효율 지표, 채널 비교, 소재 판정 결과를 문장으로 요약. 광고 탭 필터 반영',
  inputs: ['ads_kpi', 'ads_channel', 'ads_creative'],
  fn: (kpi, ch, cr) => {
    const { a, add } = INS.out();
    const k = kpi[0];
    if (!k) return a;
    add('situation', '광고비 ' + INS.e(k.spend) + ', 광고 기여 매출 ' + INS.e(k.revenue) + ', ROAS ' + Math.round(k.roas_pct || 0) + '%, CPA ' + INS.won(k.cpa) + ', 신규 고객 획득 비용 ' + INS.won(k.ncac) + '.');
    if (k.d_roas_pp != null) add('situation', '전월 대비 ROAS ' + INS.pp(k.d_roas_pp) + ', CPA ' + INS.sg(k.d_cpa_pct) + ', CTR ' + INS.pp(k.d_ctr_pp) + ', CVR ' + INS.pp(k.d_cvr_pp) + '.');
    const chs = ch.filter((c) => c.spend > 0);
    if (chs.length === 2) add('situation', chs.map((c) => c.channel + ' 광고비 비중 ' + INS.p1(c.spend_share_pct) + ' · ROAS ' + Math.round(c.roas_pct) + '%').join(' / ') + '.');
    const judged = cr.filter((c) => c.level !== 'none');
    const ok = judged.filter((c) => c.level === 'ok'), bad = judged.filter((c) => c.level === 'bad'), fat = cr.filter((c) => c.fatigue);
    const tot = cr.reduce((s, c) => s + c.spend, 0);
    const badSpend = bad.reduce((s, c) => s + c.spend, 0), okSpend = ok.reduce((s, c) => s + c.spend, 0);
    if (ok.length) add('cause', '효율 상위 소재 ' + ok.length + '개(' + ok.map((c) => c.creative_id).join(', ') + ')의 광고비 비중 ' + INS.p1(tot ? okSpend / tot * 100 : null) + '로 성과 대비 예산 배분 낮음.');
    if (bad.length) add('cause', '효율 하위·피로도 하락 소재 ' + bad.length + '개(' + bad.map((c) => c.creative_id).join(', ') + ')가 광고비의 ' + INS.p1(tot ? badSpend / tot * 100 : null) + ' 사용.');
    if (fat.length) add('cause', 'CTR 피로도 감지 소재 ' + fat.length + '개(' + fat.map((c) => c.creative_id + ' ' + Math.round(c.ctr_change_pct) + '%').join(', ') + ').');
    const byApp = {};
    cr.forEach((c) => { const d = byApp[c.appeal] || (byApp[c.appeal] = { s: 0, r: 0 }); d.s += c.spend; d.r += c.revenue; });
    const apps = Object.entries(byApp).filter(([, d]) => d.s > 0).map(([kk, d]) => ({ k: kk, roas: d.r / d.s * 100 })).sort((x, y) => y.roas - x.roas);
    if (apps.length > 1) add('cause', '소구 포인트별 ROAS 최고 ' + apps[0].k + ' ' + Math.round(apps[0].roas) + '%, 최저 ' + apps[apps.length - 1].k + ' ' + Math.round(apps[apps.length - 1].roas) + '%.');
    if (ok.length) add('action', '효율 상위 소재 ' + ok.map((c) => c.creative_id).join(', ') + ' 예산 단계적 증액 검토(주 20% 이내, 클라이언트 승인 후 반영).', '①');
    if (bad.length) add('action', '효율 하위 소재 ' + bad.map((c) => c.creative_id).join(', ') + ' 중단 또는 교체안 준비. 변경 전/후 기록 양식으로 효과 비교.', '①');
    if (fat.length) add('action', '피로도 감지 소재는 동일 소구의 변형 소재(첫 3초·썸네일 교체) 준비.', '①');
    if (apps.length > 1) add('action', apps[0].k + ' 소구의 신규 소재 2~3종 추가 제작을 다음 콘텐츠 기획 구조안에 반영.', '#4');
    return a;
  }
});

dash.calc('ins_funnel', {
  title: '인사이트: 퍼널',
  description: '선택 월·채널 기준 퍼널 단계별 전환율, 전월 대비 변화, 기준값 비교를 문장으로 요약',
  inputs: ['funnel_view'],
  fn: (v) => {
    const { a, add } = INS.out();
    const g = (s) => v.find((x) => x.stage === s) || {};
    if (!v.length) return a;
    const s5 = g('s5'), s6 = g('s6'), s7 = g('s7'), s9 = g('s9');
    add('situation', (s5.month ? '2027년 ' + BT.mlabel(s5.month) : '선택 월') + ' 첫 구매 고객 ' + BT.n(s5.count) + '명, 유입 세션 대비 전환율 ' + (s5.from_base_pct == null ? '—' : (+s5.from_base_pct).toFixed(2) + '%') + '.');
    add('situation', '첫 구매 고객 중 90일 내 재구매 ' + INS.p1(s6.step_pct) + (s6.provisional ? '(잠정)' : '') + ', 구독 전환 ' + INS.p1(s7.step_pct) + (s7.provisional ? '(잠정)' : '') + ', 4회차 도달 ' + INS.p1(s9.from_base_pct) + '.');
    const acq = ['s2', 's3', 's4', 's5'].map(g).filter((x) => x.delta_pp != null).sort((x, y) => x.delta_pp - y.delta_pp);
    if (acq.length && acq[0].delta_pp < 0) add('cause', '획득 퍼널 중 전월 대비 하락 폭 최대 구간: ' + FN.TR[acq[0].stage] + '(' + INS.pp(acq[0].delta_pp) + ').');
    const low = ['s2', 's3', 's4', 's5'].map(g).filter((x) => x.step_pct != null).sort((x, y) => x.step_pct - y.step_pct)[0];
    if (low) add('cause', '획득 퍼널 최저 전환 구간: ' + FN.TR[low.stage] + '(' + INS.p1(low.step_pct) + ').');
    if (s6.step_pct != null && s6.provisional) add('cause', '90일 재구매율은 관찰 기간 미충족 잠정치로 기준(8.3%) 비교 보류. 관찰 기간이 충족된 이전 월 선택 시 판정 가능.');
    else if (s6.step_pct != null) add('cause', '90일 재구매율 ' + INS.p1(s6.step_pct) + ', 2026 기준 8.3% 대비 ' + (s6.step_pct >= 8.3 ? '상회' : '하회') + '(토핑2 신규 고객 추가 구매율, 2026-10-21 분석).');
    const ACT = {
      s2: ['유입 → 상세 조회 개선: 광고 소재와 랜딩 첫 화면 메시지 일치 여부 점검.', '①'],
      s3: ['상세 조회 → 장바구니 개선: 토핑2 광고용 상세페이지의 가격 근거·구성 비교 영역 보강.', '#4'],
      s4: ['장바구니 → 결제 개선: 장바구니 이탈 리타겟팅·알림톡 시나리오 적용.', '②'],
      s5: ['결제 → 첫 구매 개선: 결제 단계 오류·결제 수단·쿠폰 적용 흐름 GA4 이벤트로 점검.', '①']
    };
    const target = (acq.length && acq[0].delta_pp < 0) ? acq[0] : low;
    if (target && ACT[target.stage]) add('action', ACT[target.stage][0], ACT[target.stage][1]);
    if (s6.step_pct != null && !s6.provisional && s6.step_pct < 10) add('action', '첫 구매 후 2~4주 차 교차 제안 CRM 메시지 배치(재구매 중간값 34일 이전).', '②');
    if (s7.step_pct != null) add('action', '첫 구매 고객 구독 전환을 위해 제품 + 구독권 결합 패키지와 무료 마사지클럽 → 유료 전환 동선 설계.', '③');
    return a;
  }
});

dash.calc('ins_repeat', {
  title: '인사이트: 재구매·교차구매',
  description: '재구매·교차구매율, 재구매 소요일, 채널별 차이, 최다 교차 경로를 문장으로 요약. 재구매 탭 필터 반영',
  inputs: ['rep_kpi', 'rep_channel', 'rep_matrix'],
  fn: (kpi, ch, mx) => {
    const { a, add } = INS.out();
    const k = kpi[0];
    if (!k) return a;
    add('situation', '첫 구매 고객 ' + BT.n(k.base) + '명 중 90일 내 재구매 ' + INS.p1(k.repeat_pct) + ', 교차구매 ' + INS.p1(k.cross_pct) + '(재구매 중 교차 비중 ' + INS.p1(k.cross_share_pct) + ').');
    add('situation', '재구매 소요일 중앙값 ' + (k.median_days == null ? '—' : Math.round(k.median_days) + '일') + ', 30일 내 재구매 비중 ' + INS.p1(k.within30_share_pct) + ', 재구매 객단가 ' + INS.won(k.repeat_aov) + '.');
    add('cause', '2026 기준(재구매 8.3%, 중간값 34일) 대비 재구매율 ' + (k.repeat_pct >= 8.3 ? '상회' : '하회') + ', 소요일 ' + (k.median_days == null ? '—' : k.median_days <= 34 ? '단축' : '지연') + '.');
    const cs = ch.filter((c) => c.base >= 20 && c.repeat_pct != null);
    if (cs.length > 1) add('cause', '첫 구매 채널별 재구매율 최고 ' + cs[0].channel + ' ' + INS.p1(cs[0].repeat_pct) + ', 최저 ' + cs[cs.length - 1].channel + ' ' + INS.p1(cs[cs.length - 1].repeat_pct) + '.');
    let best = null;
    mx.forEach((r) => {
      RP.PRODS.forEach(([kk, name]) => { if (name === r.first_product) return; const v = r['to_' + kk]; if (v != null && r.repeaters >= 10 && (!best || v > best.v)) best = { from: r.first_product, to: name, v }; });
    });
    if (best) add('cause', '최다 교차 경로 ' + best.from + ' → ' + best.to + '(해당 상품군 재구매 고객의 ' + INS.p1(best.v) + ').');
    const day = k.median_days != null ? Math.max(7, Math.round(k.median_days) - 7) : 27;
    add('action', '첫 구매 후 ' + day + '일 차 전후 교차 제안 메시지 발송(재구매 중간값 7일 전).', '②');
    if (best) add('action', best.from + ' 구매 고객 대상 ' + best.to + ' 교차 제안을 CRM 첫 시나리오로 우선 적용.', '②');
    if (cs.length > 1) add('action', cs[cs.length - 1].channel + ' 유입 고객 대상 별도 회수 시나리오(공구 유입 고객 포함) 설계.', '②④');
    return a;
  }
});

dash.calc('ins_product', {
  title: '인사이트: 상품 매출',
  description: '월별 비행사기간 일평균 상품 매출 추이, 행사기간 비중, 행사별 매출, 상품군 구성을 문장으로 요약. 전역 필터 중 고객유형·채널·상품군 반영',
  inputs: ['sales', 'events_rev'],
  fn: (sales, ev) => {
    const { a, add } = INS.out();
    const p = BT.P();
    const m = {}, prod = {};
    sales.forEach((r) => {
      if (r.rev_type !== '상품' || !BT.pass(r, p, ['month', 'rev', 'period'])) return;
      const k = r.date.slice(0, 7); const d = m[k] || (m[k] = { off: 0, peak: 0, offDays: new Set() });
      if (r.period === '행사') d.peak += +r.revenue; else { d.off += +r.revenue; d.offDays.add(r.date); }
      if (r.period !== '행사') prod[r.product] = (prod[r.product] || 0) + (+r.revenue);
    });
    const ms = Object.keys(m).sort();
    if (!ms.length) return a;
    const dly = (k) => (m[k].offDays.size ? m[k].off / m[k].offDays.size : null);
    const f = ms[0], l = ms[ms.length - 1];
    const totOff = ms.reduce((s, k) => s + m[k].off, 0), totPeak = ms.reduce((s, k) => s + m[k].peak, 0);
    add('situation', '비행사기간 일평균 상품 매출 ' + BT.mlabel(f) + ' ' + INS.e(dly(f)) + ' → ' + BT.mlabel(l) + ' ' + INS.e(dly(l)) + '(' + INS.sg(dly(f) ? (dly(l) / dly(f) - 1) * 100 : null) + ').');
    add('situation', '상품 매출 중 행사기간 비중 ' + INS.p1(totOff + totPeak ? totPeak / (totOff + totPeak) * 100 : null) + '(비행사 ' + INS.e(totOff) + ' · 행사 ' + INS.e(totPeak) + ').');
    const evs = ev.filter((x) => x.revenue > 0).sort((x, y) => y.revenue - x.revenue);
    if (evs.length) add('situation', '행사·공구 ' + evs.length + '건 중 최대 매출 ' + evs[0].name + ' ' + INS.e(evs[0].revenue) + ', 최저 ' + evs[evs.length - 1].name + ' ' + INS.e(evs[evs.length - 1].revenue) + '.');
    const pr = Object.entries(prod).sort((x, y) => y[1] - x[1]);
    if (pr.length) add('cause', '비행사기간 상품 매출 1위 ' + pr[0][0] + '(' + INS.p1(pr[0][1] / totOff * 100) + '). 상시 매출의 단일 상품 의존도 확인 필요.');
    const rising = dly(f) && dly(l) / dly(f) > 1.05;
    add('cause', rising ? '비행사기간 매출 저점 상승: 상시 유입(①)·재구매(②) 개선 효과 반영 여부를 광고·퍼널 탭에서 교차 확인.' : '비행사기간 매출 저점 정체·하락: 행사 종료 후 유입이 상시 엔진으로 이어지지 않는 구조.');
    const gg = ev.filter((x) => x.type === '공구');
    if (gg.length) add('cause', '공구 평균 기간 매출 ' + INS.e(gg.reduce((s, x) => s + x.revenue, 0) / gg.length) + '(목표 1.5억 기준, 2026-11-24 킥오프).');
    add('action', '행사 종료 후 2주를 회수 구간으로 지정해 행사 유입 고객 대상 재구매·구독 전환 메시지 적용.', '④②');
    add('action', '비행사기간 주력 상품의 광고용 상세페이지·진입가 구조 우선 개선.', '①');
    if (pr.length > 2) add('action', pr[pr.length - 1][0] + ' 등 비중 하위 상품군의 상시 판매 역할(교차구매용·단독 판매용) 정의.', '②');
    return a;
  }
});

dash.calc('ins_sub', {
  title: '인사이트: 구독',
  description: '최근 월 구독 매출·목표 달성률, 구성, 재결제율·4회차 도달률을 문장으로 요약',
  inputs: ['sub_monthly', 'sub_kpi', 'sub_metrics'],
  fn: (mon, kpi, met) => {
    const { a, add } = INS.out();
    const k = kpi[0];
    if (!k) return a;
    const last = mon[mon.length - 1], first = mon[0];
    add('situation', '2027년 ' + BT.mlabel(k.month) + ' 구독 매출 ' + INS.e(k.sub_rev) + ', 월 목표 대비 ' + INS.p1(k.attain_pct) + ', 유료 이용자 ' + BT.n(k.users_total) + '명(목표 약 1,400명).');
    if (last && last.total) add('situation', '구성: 코어클럽 ' + INS.p1(last.core / last.total * 100) + ' · 유료 마사지클럽 ' + INS.p1(last.massage / last.total * 100) + '. 1월 대비 구독 매출 ' + INS.sg(first && first.total ? (last.total / first.total - 1) * 100 : null) + '.');
    const core = met.filter((r) => r.product === '코어클럽' && r.renew_1to2_pct !== '' && r.renew_1to2_pct != null).sort((x, y) => (x.month < y.month ? -1 : 1));
    const lc = core[core.length - 1];
    if (lc) {
      add('cause', '코어클럽 1→2회 재결제율 ' + INS.p1(+lc.renew_1to2_pct) + '(2026 기준 54%), 4회차 도달률 ' + (lc.reach4_pct === '' ? '—' : INS.p1(+lc.reach4_pct)) + '(2026 상시제 신규 12.5%).');
    }
    const gapUsers = 1400 - (k.users_total || 0);
    if (gapUsers > 0) add('cause', '목표 대비 유료 이용자 약 ' + BT.n(gapUsers) + '명 부족. 신규 유입 증가에 따라오는 후행 지표 특성상 ①의 첫 구매 고객 수가 선행 조건.');
    add('action', '첫 결제 고객 대상 1→2회차 온보딩 메시지(결제 후 7·21일 차) 적용.', '③');
    add('action', '제품 + 구독권 결합 패키지로 4회차까지 유지 구조 설계(#9 코어클럽 개선안).', '③');
    add('action', '유료 마사지클럽 런칭 시 무료 참여자 대상 전환 시퀀스와 토핑2·마사지 풀세트 번들 연결(#5·#6).', '③');
    return a;
  }
});

dash.calc('ins_leading', {
  title: '인사이트: 선행 지표',
  description: '최근 4주와 직전 4주의 신규 주문 수·신규 고객 획득 비용·옵션 추가 구매자 비율·첫 구매 전환율 비교',
  inputs: ['leading_calc'],
  fn: (rows) => {
    const { a, add } = INS.out();
    if (rows.length < 8) return a;
    const r4 = rows.slice(-4), p4 = rows.slice(-8, -4);
    const m = (xs, key) => INS.avg(xs.map((x) => x[key]));
    const ch = (key) => { const x = m(r4, key), y = m(p4, key); return { x, y, d: y ? (x / y - 1) * 100 : null }; };
    const chp = (key) => { const x = m(r4, key), y = m(p4, key); return { x, y, d: x != null && y != null ? x - y : null }; };
    const no = ch('new_orders'), cac = ch('cac'), opt = chp('option_attach_pct'), cvr = chp('lp_cvr_pct');
    add('situation', '최근 4주 평균 주간 신규 주문 ' + BT.n(no.x) + '건(직전 4주 대비 ' + INS.sg(no.d) + '), 신규 고객 획득 비용 ' + INS.won(cac.x) + '(' + INS.sg(cac.d) + ').');
    add('situation', '옵션 추가 구매자 비율 ' + INS.p1(opt.x) + '(' + INS.pp(opt.d) + '), 광고 유입 대비 첫 구매 전환율 ' + (cvr.x == null ? '—' : cvr.x.toFixed(2) + '%') + '(' + (cvr.d == null ? '—' : (cvr.d >= 0 ? '+' : '') + cvr.d.toFixed(2) + '%p') + ').');
    if (cac.d != null && cac.d > 0 && cvr.d != null && cvr.d < 0) add('cause', '획득 비용 상승과 전환율 하락 동시 발생: 랜딩·상세페이지 전환력 저하가 주원인으로 추정.');
    else if (cac.d != null && cac.d > 0) add('cause', '전환율 유지 속 획득 비용 상승: 광고 단가(CPM·CPC) 상승 또는 소재 피로도 영향으로 추정. 광고 성과 탭 소재 판정 확인.');
    else add('cause', '획득 비용 안정 또는 하락: 현재 광고·랜딩 구조 유지 시 예산 확대 여지.');
    if (opt.x != null && opt.x < 30) add('cause', '옵션 추가 구매자 비율 30% 미만으로 진입가 + 옵션 구조의 객단가 상승 효과 제한적.');
    add('action', '선행 지표 4종의 목표값을 #3에서 확정하고 주간 리포트 고정 항목으로 운영.', '#1·#3');
    if (cac.d != null && cac.d > 0) add('action', '신규 고객 획득 비용 상승 구간의 소재·세트를 광고 성과 탭에서 확인 후 교체안 준비.', '①');
    add('action', '옵션 추가 영역(상세페이지 하단·장바구니) A/B 안 설계로 옵션 추가 비율 개선 검증.', '#4');
    return a;
  }
});

dash.calc('ins_defs', {
  title: '인사이트: 데이터 정의',
  description: '데이터 정의 확정을 위해 남은 결정 사항 요약',
  inputs: ['targets'],
  fn: (targets) => {
    const { a, add } = INS.out();
    const hasBase = targets.some((t) => t.base_share_target_pct != null && t.base_share_target_pct !== '' && !isNaN(t.base_share_target_pct));
    add('situation', '매출 구분 태그(매출유형·기간유형·고객유형·채널·상품군) 초안 적용 상태. 상시 매출 정의는 #2 승인 전 가정치.');
    add('situation', '구글 시트 목표 ' + targets.length + '개월 반영, 상시 매출 비중 목표 ' + (hasBase ? '입력 완료' : '미입력') + '.');
    add('cause', '행사·공구 일정표와 상품 정보 시트 미수령 시 기간유형·상품군 태그 정확도 저하.');
    add('cause', 'GA4 주문번호 미매칭 주문은 채널 구분에서 오가닉·기타로 분류되어 광고 기여 과소 집계 가능.');
    add('action', '#2 상시 매출 정의 승인 및 태그 규칙 확정.', '#2');
    add('action', '행사·공구 일정표, 상품 라인업·정가 시트 수령 후 태그 재산출.', '공통');
    if (!hasBase) add('action', '시트 목표 탭에 상시 매출 비중 목표 입력(행사·비행사 구분 목표 산출 기준).', '#3');
    return a;
  }
});

dash.draw('insight', (el) => {
  const id = el.dataset.ins;
  const st = dash.data(id);
  BT.settle(el, st);
  el.replaceChildren();
  if (st.status === 'loading') return;
  if (st.status === 'error' || !st.data) { const p = document.createElement('p'); p.className = 'ins-err'; p.textContent = '인사이트 산출 실패. 원본 데이터 로드 상태 확인 필요.'; el.appendChild(p); return; }
  const head = document.createElement('div'); head.className = 'ins-head';
  const h = document.createElement('b'); h.textContent = '인사이트';
  const s = document.createElement('span'); s.textContent = '현재 데이터 기준 자동 산출 · 필터 반영';
  head.append(h, s); el.appendChild(head);
  const grid = document.createElement('div'); grid.className = 'ins-grid';
  [['situation', '현재 상황'], ['cause', '원인 분석'], ['action', '다음 액션 제안']].forEach(([k, t], i) => {
    const col = document.createElement('div'); col.className = 'ins-col ins-' + k;
    const ht = document.createElement('h4'); const n = document.createElement('span'); n.textContent = String(i + 1); ht.append(n, document.createTextNode(t)); col.appendChild(ht);
    const ul = document.createElement('ul');
    const items = st.data.filter((x) => x.part === k);
    if (!items.length) { const li = document.createElement('li'); li.className = 'muted'; li.textContent = '해당 항목 없음'; ul.appendChild(li); }
    items.forEach((x) => {
      const li = document.createElement('li');
      if (x.tag) { const tg = document.createElement('em'); tg.textContent = x.tag; li.appendChild(tg); }
      li.appendChild(document.createTextNode(x.text)); ul.appendChild(li);
    });
    col.appendChild(ul); grid.appendChild(col);
  });
  el.appendChild(grid);
});
