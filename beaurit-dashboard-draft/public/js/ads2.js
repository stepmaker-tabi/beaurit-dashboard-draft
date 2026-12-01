/* ---------- 광고 성과: 계층 트리 · 성과 좋은 소재 ---------- */
dash.calc('ads_tree', {
  title: '매체 > 캠페인 > 세트 > 소재 성과',
  description: '기간·채널·소구 포인트·포맷 필터 반영. 매체(채널) > 캠페인 > 광고 세트(Google은 광고그룹·애셋 그룹) > 소재 단계별 광고비·매출·ROAS·CPA·신규 고객 획득 비용·CTR·CVR. 소재 단계에는 소재별 판정 포함',
  inputs: ['ads', 'ads_creative'],
  fn: (ads, cr) => {
    const f = AD.P();
    const verdict = {};
    cr.forEach((c) => { verdict[c.creative_id] = c; });
    const nodes = {};
    let tot = 0;
    ads.forEach((r) => {
      if (!AD.keep(r, f)) return;
      tot += +r.spend || 0;
      const parts = [r.channel, r.campaign, r.adset, r.creative_id];
      for (let i = 1; i <= 4; i++) {
        const path = parts.slice(0, i).join(' > ');
        const nd = nodes[path] || (nodes[path] = { path, level: i - 1, label: i === 4 ? r.creative_name : parts[i - 1], rows: [], leaf: i === 4, creative_id: i === 4 ? r.creative_id : '', format: i === 4 ? r.format : '', appeal: i === 4 ? r.appeal : '' });
        nd.rows.push(r);
      }
    });
    return Object.values(nodes).map((n) => {
      const s = AD.sum(n.rows);
      const v = n.leaf ? verdict[n.creative_id] : null;
      return Object.assign({ path: n.path, level: n.level, label: n.label, leaf: n.leaf, creative_id: n.creative_id, format: n.format, appeal: n.appeal, spend: s.spend, spend_share_pct: tot ? s.spend / tot * 100 : null, revenue: s.revenue, purchases: s.purchases, verdict: v ? v.verdict : '', level_tag: v ? v.level : '' }, AD.rate(s));
    });
  }
});

dash.calc('ads_best', {
  title: '성과 좋은 소재',
  description: '기간·채널·소구 포인트·포맷 필터 반영. 같은 채널 평균 ROAS 대비 120% 이상(효율 상위) 소재를 우선 표시하고, 4개 미만이면 판정 보류·효율 하위를 제외한 소재 중 고른 기준 상위 순으로 보충. 최대 6개',
  inputs: ['ads_creative'],
  fn: (cr) => {
    const p = dash.params() || {};
    const by = ['roas', 'cpa', 'ncac'].includes(p.ad_best) ? p.ad_best : 'roas';
    const key = { roas: 'roas_pct', cpa: 'cpa', ncac: 'ncac' }[by];
    const asc = by !== 'roas';
    const cmp = (a, b) => { const x = a[key], y = b[key]; if (x == null) return 1; if (y == null) return -1; return asc ? x - y : y - x; };
    const top = cr.filter((c) => c.level === 'ok').sort(cmp);
    const rest = cr.filter((c) => c.level === 'keep' || c.level === 'warn').sort(cmp);
    const pick = top.concat(top.length < 4 ? rest.slice(0, 4 - top.length) : []).slice(0, 6);
    return pick.map((c, i) => Object.assign({}, c, { rank: i + 1, pick: c.level === 'ok' ? '효율 상위' : '순위 보충' }));
  }
});

(function () {
  const roas = (v) => (v == null ? '—' : Math.round(v).toLocaleString('ko-KR') + '%');
  const pct = (v) => (v == null ? '—' : (+v).toFixed(1) + '%');
  const media = () => { const d = dash.data('creatives'); const m = {}; if (d.status === 'ok') d.data.forEach((c) => { m[c.creative_id] = c; }); return m; };

  // 소재 미리보기 요소 생성(이미지·영상·캐러셀·텍스트)
  function preview(c, opt) {
    opt = opt || {};
    const box = document.createElement('div');
    box.className = 'cr-media' + (c ? ' ar-' + String(c.aspect || '1:1').replace(':', 'x') : ' ar-1x1');
    if (!c) { box.classList.add('cr-empty'); box.textContent = '소재 파일 없음'; return box; }
    if (c.media_type === 'video') {
      const v = document.createElement('video');
      v.src = c.media_url; if (c.poster_url) v.poster = c.poster_url;
      v.muted = true; v.loop = true; v.playsInline = true; v.preload = opt.hover ? 'none' : 'metadata';
      if (opt.controls) v.controls = true;
      v.setAttribute('aria-label', '소재 영상');
      box.appendChild(v);
    } else if (c.media_type === 'carousel') {
      box.classList.add('cr-car');
      const urls = String(c.media_url).split('|');
      urls.forEach((u, i) => { const im = document.createElement('img'); im.src = u; im.alt = '캐러셀 카드 ' + (i + 1); im.loading = 'lazy'; box.appendChild(im); });
      const n = document.createElement('span'); n.className = 'cr-tag'; n.textContent = '캐러셀 ' + urls.length + '장'; box.appendChild(n);
    } else if (c.media_type === 'image') {
      const im = document.createElement('img'); im.src = c.media_url; im.alt = '소재 이미지'; im.loading = 'lazy'; box.appendChild(im);
    } else {
      box.classList.add('cr-text');
      const t = document.createElement('div'); t.className = 'cr-ad';
      const s = document.createElement('small'); s.textContent = '광고 · beaurit.net';
      const h = document.createElement('b'); h.textContent = c.headline || '';
      const d = document.createElement('p'); d.textContent = c.description || '';
      t.append(s, h, d); box.appendChild(t);
    }
    return box;
  }
  window.AD.preview = preview;

  // 계층 트리
  const open = new Set(['Meta', 'Google']);
  dash.draw('ad_tree_body', (tb) => {
    const st = dash.data('ads_tree');
    tb.replaceChildren();
    if (st.status === 'error') { const td = tb.insertRow().insertCell(); td.colSpan = 9; td.textContent = '광고 계층 데이터 로드 실패'; td.style.color = '#DC2626'; return; }
    if (st.status !== 'ok' || !st.data) return;
    if (!st.data.length) { const td = tb.insertRow().insertCell(); td.colSpan = 9; td.className = 'muted'; td.textContent = '선택 조건 해당 광고 없음'; return; }
    const M = media();
    const kids = {};
    st.data.forEach((r) => { const par = r.path.split(' > ').slice(0, -1).join(' > '); (kids[par] = kids[par] || []).push(r); });
    Object.values(kids).forEach((a) => a.sort((x, y) => y.spend - x.spend));
    const LV = ['매체', '캠페인', '세트', '소재'];
    const walk = (par) => (kids[par] || []).forEach((r) => {
      const tr = tb.insertRow(); tr.className = 'adt lv' + r.level; tr.dataset.key = encodeURIComponent(r.path);
      const c0 = tr.insertCell(); c0.className = 'adt-name'; c0.style.paddingLeft = (12 + r.level * 22) + 'px';
      if (!r.leaf) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'tree-btn'; b.setAttribute('aria-expanded', open.has(r.path) ? 'true' : 'false');
        const car = document.createElement('span'); car.className = 'car'; car.textContent = open.has(r.path) ? '−' : '+';
        const lb = document.createElement('span'); lb.textContent = r.label;
        const lv = document.createElement('small'); lv.className = 'adt-lv'; lv.textContent = LV[r.level];
        b.append(car, lb, lv);
        b.addEventListener('click', () => { if (open.has(r.path)) open.delete(r.path); else open.add(r.path); dash.draw('ad_tree_body'); });
        c0.appendChild(b);
      } else {
        const c = M[r.creative_id];
        const w = document.createElement('div'); w.className = 'adt-leaf'; w.tabIndex = 0;
        const th = document.createElement('span'); th.className = 'adt-thumb';
        if (c && (c.poster_url || c.media_type === 'image' || c.media_type === 'carousel')) { const im = document.createElement('img'); im.src = c.poster_url || String(c.media_url).split('|')[0]; im.alt = ''; im.loading = 'lazy'; th.appendChild(im); }
        else th.textContent = c && c.media_type === 'text' ? 'Aa' : '—';
        if (c && c.media_type === 'video') { const pl = document.createElement('i'); pl.className = 'adt-play'; pl.textContent = '▶'; th.appendChild(pl); }
        const tx = document.createElement('span'); tx.className = 'adt-txt';
        const nm = document.createElement('b'); nm.textContent = r.label;
        const mt = document.createElement('small'); mt.textContent = r.creative_id + ' · ' + r.format + ' · ' + r.appeal;
        tx.append(nm, mt);
        w.append(th, tx);
        const cid = r.creative_id;
        const show = () => {
          const host = document.querySelector('.bt .cr-pop-host');
          const pop = host && host.querySelector('.cr-pop[data-cid="' + cid + '"]');
          if (!pop) return;
          host.querySelectorAll('.cr-pop').forEach((x) => { if (x !== pop) x.hidden = true; });
          pop.hidden = false;
          const base = host.parentElement.getBoundingClientRect();
          const rc = w.getBoundingClientRect();
          const pw = pop.offsetWidth || 360, ph = pop.offsetHeight || 480;
          const vw = document.documentElement.clientWidth || window.innerWidth, vh = window.innerHeight;
          let left = rc.right + 16; if (left + pw > vw - 12) left = Math.max(12, rc.left - pw - 16);
          let top = rc.top + rc.height / 2 - ph / 2; top = Math.max(12, Math.min(vh - ph - 12, top));
          pop.style.left = (left - base.left) + 'px'; pop.style.top = (top - base.top) + 'px';
          const v = pop.querySelector('video'); if (v) { try { v.currentTime = 0; } catch (err) {} const pr = v.play(); if (pr && pr.catch) pr.catch(() => {}); }
        };
        const hide = () => {
          const host = document.querySelector('.bt .cr-pop-host');
          const pop = host && host.querySelector('.cr-pop[data-cid="' + cid + '"]');
          if (!pop) return;
          pop.hidden = true; const v = pop.querySelector('video'); if (v) v.pause();
        };
        w.addEventListener('mouseenter', show); w.addEventListener('mouseleave', hide);
        w.addEventListener('focus', show); w.addEventListener('blur', hide);
        c0.appendChild(w);
      }
      [[r.spend, BT.eok], [r.revenue, BT.eok], [r.roas_pct, roas], [r.cpa, BT.won], [r.ncac, BT.won], [r.ctr_pct, pct], [r.cvr_pct, pct]].forEach(([v, fm]) => { const c = tr.insertCell(); c.className = 'r num'; c.textContent = fm(v); });
      const cj = tr.insertCell();
      if (r.leaf && r.verdict) { const bd = document.createElement('span'); bd.className = 'ov-badge sm is-' + (r.level_tag || 'none'); bd.textContent = r.verdict; cj.appendChild(bd); }
      else { cj.className = 'muted'; cj.textContent = r.spend_share_pct == null ? '' : '광고비 비중 ' + pct(r.spend_share_pct); }
      if (!r.leaf && open.has(r.path)) walk(r.path);
    });
    walk('');
  });

  // 소재 확대 미리보기(마우스 오버용, 소재별 1개씩 미리 생성)
  dash.draw('ad_pop', (el) => {
    el.replaceChildren();
    const d = dash.data('creatives'); const c = dash.data('ads_creative');
    if (d.status !== 'ok' || !d.data) return;
    const perf = {}; if (c.status === 'ok' && c.data) c.data.forEach((x) => { perf[x.creative_id] = x; });
    d.data.forEach((m) => {
      const pop = document.createElement('div'); pop.className = 'cr-pop'; pop.hidden = true; pop.dataset.cid = m.creative_id; pop.setAttribute('role', 'tooltip');
      const x = perf[m.creative_id];
      const hd = document.createElement('div'); hd.className = 'cr-pop-head';
      const nm = document.createElement('b'); nm.textContent = x ? x.creative_name : m.creative_id;
      const id = document.createElement('small'); id.textContent = m.creative_id + (x ? ' · ' + x.channel + ' > ' + x.campaign + ' > ' + (x.adset || '') : '');
      hd.append(nm, id);
      pop.append(hd, preview(m, { hover: true }));
      if (x) {
        const st = document.createElement('p'); st.className = 'cr-pop-cap';
        st.textContent = 'ROAS ' + roas(x.roas_pct) + ' · CPA ' + BT.won(x.cpa) + ' · CTR ' + pct(x.ctr_pct) + ' · ' + x.verdict;
        pop.appendChild(st);
      }
      el.appendChild(pop);
    });
  });

  // 성과 좋은 소재 갤러리
  dash.draw('ad_best', (el) => {
    const st = dash.data('ads_best');
    if (st.status === 'error') { BT.failBox(el, '소재 성과 데이터 로드 실패'); return; }
    if (st.status !== 'ok' || !st.data) { el.replaceChildren(); return; }
    if (!st.data.length) { BT.emptyMsg(el, '선택 조건 해당 소재 없음'); return; }
    const M = media();
    el.replaceChildren();
    st.data.forEach((r) => {
      const card = document.createElement('article'); card.className = 'cr-card'; card.dataset.key = encodeURIComponent(r.creative_id);
      const head = document.createElement('div'); head.className = 'cr-head';
      const rk = document.createElement('span'); rk.className = 'cr-rank'; rk.textContent = r.rank;
      const bd = document.createElement('span'); bd.className = 'ov-badge sm is-' + r.level; bd.textContent = r.pick === '효율 상위' ? '효율 상위' : '순위 보충';
      head.append(rk, bd);
      card.appendChild(head);
      card.appendChild(preview(M[r.creative_id], { controls: true }));
      const nm = document.createElement('h4'); nm.textContent = r.creative_name; card.appendChild(nm);
      const path = document.createElement('p'); path.className = 'cr-path'; path.textContent = r.channel + ' > ' + r.campaign + ' > ' + (r.adset || '—'); card.appendChild(path);
      const dl = document.createElement('dl'); dl.className = 'cr-stats';
      [['ROAS', roas(r.roas_pct), true], ['CPA', BT.won(r.cpa)], ['신규 고객 획득 비용', BT.won(r.ncac)], ['광고비', BT.eok(r.spend)], ['CTR', pct(r.ctr_pct)], ['CVR', pct(r.cvr_pct)]].forEach(([k, v, hl]) => {
        const d = document.createElement('div'); const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v; if (hl) dd.className = 'hl'; d.append(dt, dd); dl.appendChild(d);
      });
      card.appendChild(dl);
      const ft = document.createElement('p'); ft.className = 'cr-foot';
      ft.textContent = '채널 평균 ROAS 대비 ' + (r.vs_channel_roas_pct == null ? '—' : Math.round(r.vs_channel_roas_pct) + '%') + ' · ' + r.format + ' · ' + r.appeal + (r.fatigue ? ' · 피로도 감지' : '');
      card.appendChild(ft);
      el.appendChild(card);
    });
  });
  // 시트 목표 대비(광고비 예산·목표 ROAS·CPA·신규 고객 획득 비용)
  const adTg = () => {
    const t = dash.data('targets'), a = dash.data('ads');
    if (t.status !== 'ok' || a.status !== 'ok' || !t.data || !a.data) return null;
    const f = AD.P();
    const months = f.month ? [f.month] : [...new Set(a.data.map((r) => r.week.slice(0, 7)))];
    const rows = t.data.filter((x) => months.includes(x.month));
    const avg = (k) => { const v = rows.map((x) => x[k]).filter((x) => x != null && x !== '' && !isNaN(x)); return v.length ? v.reduce((s, x) => s + (+x), 0) / v.length : null; };
    const bud = rows.map((x) => x.ad_budget).filter((x) => x != null && x !== '' && !isNaN(x));
    return { budget: bud.length === rows.length && bud.length ? bud.reduce((s, x) => s + (+x), 0) : null, roas: avg('roas_target_pct'), cpa: avg('cpa_target'), ncac: avg('ncac_target'), channelFiltered: !!(f.ch || f.appeal || f.format) };
  };
  const kpi = () => { const d = dash.data('ads_kpi'); return d.status === 'ok' && d.data && d.data[0] ? d.data[0] : null; };
  function tg(name, fn) {
    dash.draw(name, (el) => {
      const t = adTg(), k = kpi();
      el.style.color = '';
      if (!t || !k) { el.textContent = '—'; return; }
      fn(el, t, k);
    });
  }
  tg('ad_tg_spend', (el, t, k) => {
    if (t.budget == null) { el.textContent = '예산 미입력(시트 가정 탭)'; return; }
    if (t.channelFiltered) { el.textContent = '예산 ' + BT.eok(t.budget) + ' · 필터 적용 시 집행률 미산출'; return; }
    const r = k.spend / t.budget * 100;
    el.textContent = '예산 ' + BT.eok(t.budget) + ' 대비 집행률 ' + r.toFixed(1) + '%';
    el.style.color = r > 105 ? BT.C.red : '';
  });
  tg('ad_tg_roas', (el, t, k) => {
    if (t.roas == null) { el.textContent = '목표 미입력(시트 가정 탭)'; return; }
    el.textContent = '목표 ' + Math.round(t.roas) + '% 대비 ' + (k.roas_pct == null ? '—' : Math.round(k.roas_pct / t.roas * 100) + '%');
    el.style.color = k.roas_pct >= t.roas ? BT.C.g : BT.C.red;
  });
  tg('ad_tg_cpa', (el, t, k) => {
    if (t.cpa == null) { el.textContent = '목표 미입력(시트 가정 탭)'; return; }
    el.textContent = '목표 ' + BT.won(t.cpa) + (k.cpa == null ? '' : k.cpa <= t.cpa ? ' · 달성' : ' · 초과');
    el.style.color = k.cpa != null && k.cpa <= t.cpa ? BT.C.g : BT.C.red;
  });
  tg('ad_tg_ncac', (el, t, k) => {
    if (t.ncac == null) { el.textContent = '목표 미입력(시트 선행지표 탭)'; return; }
    el.textContent = '목표 ' + BT.won(t.ncac) + (k.ncac == null ? '' : k.ncac <= t.ncac ? ' · 달성' : ' · 초과');
    el.style.color = k.ncac != null && k.ncac <= t.ncac ? BT.C.g : BT.C.red;
  });
})();
