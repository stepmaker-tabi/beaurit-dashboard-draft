// 목표·전략 시트(목표 탭) CSV 프록시
// - TARGETS_CSV_URL: 구글 시트 [파일 > 공유 > 웹에 게시 > '목표' 시트 · CSV] 링크
// - 미설정 또는 실패 시 404 → 화면은 배포에 포함된 스냅샷(public/data/targets.csv)으로 대체
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const url = process.env.TARGETS_CSV_URL;
  if (!url) { res.status(404).send('TARGETS_CSV_URL not set'); return; }
  try {
    const r = await fetch(url, { redirect: 'follow' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const text = await r.text();
    if (!/(^|\n)﻿?월,/.test(text)) throw new Error('목표 탭 CSV 형식 아님(첫 행 머리글 "월" 필요)');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('x-targets-source', 'live');
    res.status(200).send(text);
  } catch (e) {
    console.error('[targets]', e.message);
    res.status(502).send('targets fetch failed: ' + e.message);
  }
};
