/* ---------- 상품별 상세 매출 ---------- */
dash.calc('product_detail', {
  title: '상품군별 상세 매출',
  description: '상품 매출을 상품군별로 집계. 합계·비중·주문·객단가·비행사기간 비중·신규 주문 비중은 기간·기간유형·고객유형·채널 필터 반영. 월별 매출과 전월 대비는 기간 필터 미반영',
  inputs: ['sales'],
  fn: (sales) => {
    const p = BT.P();
    const rows = sales.filter((r) => r.rev_type === '상품');
    const months = [...new Set(rows.map((r) => r.date.slice(0, 7)))].sort();
    const by = {};
    const get = (k) => by[k] || (by[k] = { product: k, revenue: 0, orders: 0, offpeak: 0, new_orders: 0, monthly: {} });
    const tot = get('합계');
    rows.forEach((r) => {
      const v = +r.revenue, o = +r.orders, m = r.date.slice(0, 7);
      const inMonthly = BT.pass(r, p, ['month', 'rev', 'product']);
      const inTotal = BT.pass(r, p, ['rev', 'product']);
      [get(r.product), tot].forEach((d) => {
        if (inMonthly) d.monthly[m] = (d.monthly[m] || 0) + v;
        if (inTotal) { d.revenue += v; d.orders += o; if (r.period === '비행사') d.offpeak += v; if (r.cust === '신규') d.new_orders += o; }
      });
    });
    const last = months[months.length - 1], prev = months[months.length - 2];
    return Object.values(by).map((d) => {
      const o = {
        product: d.product,
        revenue: d.revenue,
        share_pct: tot.revenue ? d.revenue / tot.revenue * 100 : null,
        orders: d.orders,
        aov: d.orders ? d.revenue / d.orders : null,
        offpeak_pct: d.revenue ? d.offpeak / d.revenue * 100 : null,
        new_order_pct: d.orders ? d.new_orders / d.orders * 100 : null,
        mom_pct: prev && d.monthly[prev] ? ((d.monthly[last] || 0) / d.monthly[prev] - 1) * 100 : null,
        is_total: d.product === '합계'
      };
      months.forEach((m) => { o['m_' + m.replace('-', '_')] = d.monthly[m] || 0; });
      return o;
    }).sort((a, b) => (a.is_total ? 1 : 0) - (b.is_total ? 1 : 0) || b.revenue - a.revenue);
  }
});

(function () {
  const fixed = [
    ['product', '상품군', false],
    ['revenue', '매출', true],
    ['share_pct', '비중', true],
    ['orders', '주문 수', true],
    ['aov', '객단가', true],
    ['offpeak_pct', '비행사기간 비중', true],
    ['new_order_pct', '신규 주문 비중', true]
  ];
  const fmt = { revenue: BT.eok, share_pct: BT.pct, orders: (v) => BT.n(v), aov: BT.won, offpeak_pct: BT.pct, new_order_pct: BT.pct };
  const monthCols = (rows) => rows.length ? Object.keys(rows[0]).filter((k) => /^m_\d{4}_\d{2}$/.test(k)).sort() : [];
  dash.draw('pd_head', (tr) => {
    const st = dash.data('product_detail');
    tr.replaceChildren();
    const rows = st.status === 'ok' && st.data ? st.data : [];
    const cols = fixed.concat(monthCols(rows).map((k) => [k, (+k.slice(7)) + '월 매출', true])).concat([['mom_pct', '전월 대비', true]]);
    cols.forEach(([f, label, r]) => { const th = document.createElement('th'); th.dataset.field = f; th.textContent = label; if (r) th.className = 'r'; tr.appendChild(th); });
  });
  dash.draw('pd_body', (tb) => {
    const st = dash.data('product_detail');
    tb.replaceChildren();
    if (st.status === 'error') { const td = tb.insertRow().insertCell(); td.colSpan = 12; td.textContent = '상품별 매출 데이터 로드 실패'; td.style.color = '#DC2626'; return; }
    if (st.status !== 'ok' || !st.data) return;
    const rows = st.data;
    if (rows.length <= 1) { const td = tb.insertRow().insertCell(); td.colSpan = 12; td.className = 'muted'; td.textContent = '선택 조건 해당 상품 매출 없음'; return; }
    const mcols = monthCols(rows);
    const sel = BT.P().f_product;
    rows.forEach((r) => {
      const tr = tb.insertRow(); tr.dataset.key = encodeURIComponent(r.product);
      if (r.is_total) tr.className = 'pd-total';
      else { tr.className = 'pd-row' + (sel === r.product ? ' is-sel' : ''); tr.tabIndex = 0; tr.addEventListener('click', () => dash.setParams({ f_product: sel === r.product ? null : r.product })); }
      const c0 = tr.insertCell(); c0.textContent = r.product;
      fixed.slice(1).forEach(([f]) => { const c = tr.insertCell(); c.className = 'r num'; c.textContent = fmt[f](r[f]); });
      mcols.forEach((k) => { const c = tr.insertCell(); c.className = 'r num'; c.textContent = BT.eok(r[k]); });
      const cm = tr.insertCell(); cm.className = 'r num';
      cm.textContent = r.mom_pct == null ? '—' : (r.mom_pct >= 0 ? '+' : '') + r.mom_pct.toFixed(1) + '%';
      if (r.mom_pct != null) cm.style.color = r.mom_pct >= 0 ? BT.C.g : BT.C.red;
    });
  });
})();
