/* ---------- 연간 목표 대비 누적 달성률 ---------- */
dash.calc('annual', {
  title: '연간 목표 대비 누적 달성률',
  description: '연초부터 기준월(기간 필터 선택 월, 미선택 시 최근 월)까지 누적 매출 ÷ 시트 연간 목표. 매출유형 필터 반영, 세부 필터 적용 시 산출 제외. 진도 기준선은 기준월까지 월 목표 합계 ÷ 연간 목표',
  inputs: ['sales', 'targets'],
  fn: (sales, targets) => {
    const p = BT.P();
    const months = [...new Set(sales.map((r) => r.date.slice(0, 7)))].sort();
    const through = p.f_month || months[months.length - 1] || '';
    const key = p.f_rev === '상품' ? 'product_target' : p.f_rev === '구독' ? 'sub_target' : 'total_target';
    let ytd = 0;
    sales.forEach((r) => { if (r.date.slice(0, 7) <= through && BT.pass(r, p, ['month'])) ytd += +r.revenue; });
    const year = targets.reduce((s, t) => s + (+t[key] || 0), 0);
    const done = targets.filter((t) => t.month <= through);
    const targetYtd = done.reduce((s, t) => s + (+t[key] || 0), 0);
    const left = targets.length - done.length;
    const ok = !BT.narrow(p) && year > 0;
    const remain = ok ? Math.max(0, year - ytd) : null;
    return [{
      through_month: through,
      ytd_rev: ytd,
      year_target: ok ? year : null,
      year_attain_pct: ok ? ytd / year * 100 : null,
      pace_pct: ok ? targetYtd / year * 100 : null,
      remain,
      months_left: left,
      need_per_month: ok && left > 0 ? remain / left : null
    }];
  }
});

(function () {
  const row = () => { const a = dash.data('annual'); return a.status === 'ok' && a.data && a.data[0] ? a.data[0] : null; };
  function aDraw(name, field, fmt, alt) {
    dash.draw(name, (el) => {
      const a = dash.data('annual'); BT.settle(el, a);
      if (a.status === 'error') { el.textContent = '데이터 로드 실패'; return; }
      const r = row();
      if (!r) { el.textContent = '—'; return; }
      el.textContent = r[field] == null ? (alt || '—') : fmt(r[field]);
    });
  }
  aDraw('a_pct', 'year_attain_pct', BT.pct, '산출 제외');
  aDraw('a_ytd', 'ytd_rev', BT.eok);
  aDraw('a_year', 'year_target', BT.eok);
  aDraw('a_remain', 'remain', BT.eok);
  aDraw('a_need', 'need_per_month', BT.eok);
  dash.draw('a_note', (el) => {
    const r = row();
    if (!r) { el.textContent = '—'; return; }
    if (r.year_attain_pct == null) { el.textContent = '세부 필터 적용 시 연간 목표 부재로 달성률 산출 제외.'; return; }
    const gap = r.year_attain_pct - r.pace_pct;
    el.textContent = '2027년 1월~' + BT.mlabel(r.through_month) + ' 누적 기준. 목표 진도 기준선 ' + BT.pct(r.pace_pct) + ' 대비 ' + (gap >= 0 ? '+' : '') + gap.toFixed(1) + '%p. 잔여 ' + r.months_left + '개월.';
  });
  dash.draw('a_bar', (el) => {
    const r = row();
    el.replaceChildren();
    if (!r || r.year_attain_pct == null) return;
    const track = document.createElement('div'); track.className = 'ann-track';
    const fill = document.createElement('div'); fill.className = 'ann-fill';
    fill.style.width = Math.min(100, r.year_attain_pct) + '%';
    fill.style.background = r.year_attain_pct >= r.pace_pct ? BT.C.g : BT.C.red;
    const mark = document.createElement('div'); mark.className = 'ann-mark';
    mark.style.left = Math.min(100, r.pace_pct) + '%';
    const lab = document.createElement('span'); lab.className = 'ann-mark-lab'; lab.textContent = '진도 기준 ' + BT.pct(r.pace_pct);
    mark.appendChild(lab);
    track.append(fill, mark);
    const ticks = document.createElement('div'); ticks.className = 'ann-ticks';
    ['0%', '25%', '50%', '75%', '100%'].forEach((t) => { const s = document.createElement('span'); s.textContent = t; ticks.appendChild(s); });
    el.append(track, ticks);
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', '연간 목표 대비 누적 달성률 ' + BT.pct(r.year_attain_pct) + ', 진도 기준 ' + BT.pct(r.pace_pct));
  });
  dash.onData(() => {
    const r = row();
    document.querySelectorAll('.bt [data-draw="a_pct"]').forEach((el) => { el.style.color = !r || r.year_attain_pct == null ? '' : (r.year_attain_pct >= r.pace_pct ? BT.C.g : BT.C.red); });
  });
})();
