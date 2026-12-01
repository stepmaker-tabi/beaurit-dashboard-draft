// 전체 경로 Basic Auth. 환경변수 DASH_USER / DASH_PASSWORD 필수.
// 미설정 시 503으로 잠금(실수로 공개 배포되는 것 방지).
export const config = { matcher: '/:path*' };

export default function middleware(request) {
  const user = process.env.DASH_USER;
  const pass = process.env.DASH_PASSWORD;
  if (!user || !pass) {
    return new Response('Dashboard locked: set DASH_USER and DASH_PASSWORD.', { status: 503 });
  }
  const auth = request.headers.get('authorization') || '';
  const [scheme, encoded] = auth.split(' ');
  if (scheme === 'Basic' && encoded) {
    let decoded = '';
    try { decoded = atob(encoded); } catch (e) { decoded = ''; }
    const i = decoded.indexOf(':');
    if (i > -1 && decoded.slice(0, i) === user && decoded.slice(i + 1) === pass) return;
  }
  return new Response('Authentication required', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="Beaurit Dashboard", charset="UTF-8"' }
  });
}
