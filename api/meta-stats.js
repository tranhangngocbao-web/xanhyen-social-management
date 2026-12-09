// Số liệu Facebook + Instagram của Xanh Yên từ Meta Graph API (Vercel Serverless Function).
// Token của System User "XanhYenSocialData" nằm trong biến META_ACCESS_TOKEN trên Vercel, không gửi xuống trình duyệt.
// Chỉ người đã đăng nhập bằng tài khoản PMS (Firebase Auth) mới gọi được.
//
// POST /api/meta-stats  body: { from: 'YYYY-MM-DD', to: 'YYYY-MM-DD' }  (tối đa 93 ngày)
// → { fb: { page, posts: [...] }, ig: { account, media: [...] }, errors: [...] }
//   Mỗi bài: { id, date, text, link, type, likes, comments, shares, views, reach, saved }
//   Chỉ số nào Meta không trả (đổi tên, bị bỏ) thì để null và ghi lý do vào errors, không làm hỏng các số khác.
//
// Biến môi trường:
//   META_ACCESS_TOKEN  (bắt buộc) token System User, quyền pages_show_list, pages_read_engagement, read_insights,
//                      instagram_basic, instagram_manage_insights, business_management
//   META_PAGE_ID       (tuỳ chọn) mặc định 111416765382366 (Xanh Yên Staycation)

// Dự án Firebase riêng của web Social (xanhyen-social)
const FIREBASE_API_KEY = process.env.SOCIAL_FIREBASE_API_KEY || 'AIzaSyCmBegqhUDEssHgMthKQA8aCsdEEsfBCqA';
const SOCIAL_PROJECT = 'xanhyen-social';
const OWNER = 'tranhangngocbao@gmail.com';
const GRAPH = 'https://graph.facebook.com/v25.0';
const PAGE_ID = process.env.META_PAGE_ID || '111416765382366';
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const cache = new Map(); // key -> { at, value }

async function verifyUser(req) {
  const h = req.headers.authorization || '';
  const idToken = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!idToken) return null;
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_API_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken }),
  });
  if (!r.ok) return null;
  const j = await r.json().catch(() => null);
  const u = j && Array.isArray(j.users) && j.users[0] ? j.users[0] : null;
  if (!u || !u.email) return null;
  const email = String(u.email).toLowerCase();
  if (email === OWNER) return u;
  // Chỉ thành viên đang mở trong social_access mới được xem (đọc bằng chính phiên của người dùng)
  const a = await fetch(`https://firestore.googleapis.com/v1/projects/${SOCIAL_PROJECT}/databases/(default)/documents/social_access/${encodeURIComponent(email)}`, { headers: { Authorization: `Bearer ${idToken}` } });
  if (!a.ok) return null;
  const d = await a.json().catch(() => ({}));
  return d.fields && d.fields.active && d.fields.active.booleanValue === true ? u : null;
}

async function graph(path, params, token) {
  const u = new URL(path.startsWith('http') ? path : `${GRAPH}/${path}`);
  if (params) for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  if (token && !u.searchParams.has('access_token')) u.searchParams.set('access_token', token);
  const r = await fetch(u);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) {
    const e = new Error((j.error && j.error.message) || `Meta từ chối (mã ${r.status})`);
    e.code = j.error && j.error.code;
    throw e;
  }
  return j;
}

// Lấy nhiều trang kết quả cho tới khi bài cũ hơn ngày bắt đầu
async function collect(first, stopBefore, getDate, max = 15) {
  const out = [];
  let j = first;
  for (let i = 0; i < max && j; i++) {
    const data = Array.isArray(j.data) ? j.data : [];
    let older = false;
    for (const x of data) { if (getDate(x) < stopBefore) older = true; else out.push(x); }
    if (older || !j.paging || !j.paging.next) break;
    j = await graph(j.paging.next).catch(() => null);
  }
  return out;
}

// Đọc chỉ số insights của 1 bài; thử cả nhóm, nếu lỗi thì thử từng chỉ số để biết chỉ số nào không còn
async function insights(id, metrics, token, errors, label) {
  const pick = (j) => {
    const o = {};
    for (const m of (j.data || [])) {
      const v = m.values && m.values[0] ? m.values[0].value : m.total_value ? m.total_value.value : null;
      o[m.name] = typeof v === 'number' ? v : (v && typeof v === 'object' ? Object.values(v).reduce((a, b) => a + (+b || 0), 0) : null);
    }
    return o;
  };
  try { return pick(await graph(`${id}/insights`, { metric: metrics.join(',') }, token)); }
  catch {
    const o = {};
    for (const m of metrics) {
      try { Object.assign(o, pick(await graph(`${id}/insights`, { metric: m }, token))); }
      catch (e) { if (!errors.some(x => x.metric === m && x.where === label)) errors.push({ where: label, metric: m, error: e.message }); }
    }
    return o;
  }
}

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}

async function facebook(token, from, to, errors) {
  // Token trang (insights của Trang cần token trang)
  let pageToken = token;
  try {
    const p = await graph(PAGE_ID, { fields: 'access_token' }, token);
    if (p.access_token) pageToken = p.access_token;
  } catch (e) { errors.push({ where: 'facebook', error: 'Không lấy được token Trang: ' + e.message }); }

  const page = await graph(PAGE_ID, { fields: 'id,name,fan_count,followers_count,link,instagram_business_account' }, pageToken);
  const since = Math.floor(new Date(`${from}T00:00:00+07:00`).getTime() / 1000);
  const until = Math.floor(new Date(`${to}T23:59:59+07:00`).getTime() / 1000);
  let raw = [];
  try {
    const first = await graph(`${PAGE_ID}/posts`, {
      fields: 'id,created_time,message,permalink_url,status_type,shares,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)',
      since: String(since), until: String(until), limit: '50',
    }, pageToken);
    raw = (await collect(first, from, x => vnDate(x.created_time))).filter(x => vnDate(x.created_time) <= to);
  } catch (e) { errors.push({ where: 'facebook bài', error: e.message }); }
  const posts = await pool(raw, 4, async (p) => {
    const isVid = /video/.test(p.status_type || '');
    const ins = await insights(p.id, isVid ? ['post_media_view', 'post_clicks', 'post_video_avg_time_watched'] : ['post_media_view', 'post_clicks'], pageToken, errors, 'facebook bài');
    return {
      id: p.id, date: vnDate(p.created_time), text: (p.message || '').slice(0, 140), link: p.permalink_url || '',
      type: p.status_type || '', likes: p.reactions?.summary?.total_count ?? null, comments: p.comments?.summary?.total_count ?? null,
      shares: p.shares?.count ?? 0, views: ins.post_media_view ?? null, reach: null, clicks: ins.post_clicks ?? null,
      avgWatch: ins.post_video_avg_time_watched != null ? Math.round(ins.post_video_avg_time_watched / 100) / 10 : null,
    };
  });
  return {
    page: { id: page.id, name: page.name, followers: page.followers_count ?? page.fan_count ?? null, link: page.link || '' },
    igId: page.instagram_business_account && page.instagram_business_account.id,
    pageToken, posts,
  };
}

async function instagram(igId, token, from, errors, to) {
  const acc = await graph(igId, { fields: 'id,username,followers_count,media_count' }, token);
  const first = await graph(`${igId}/media`, {
    fields: 'id,caption,media_type,media_product_type,timestamp,permalink,like_count,comments_count', limit: '50',
  }, token);
  const raw = (await collect(first, from, x => vnDate(x.timestamp))).filter(x => !to || vnDate(x.timestamp) <= to);
  const media = await pool(raw, 4, async (m) => {
    const isReel = (m.media_product_type || '') === 'REELS';
    const ins = await insights(m.id, isReel ? ['views', 'reach', 'saved', 'shares', 'ig_reels_avg_watch_time'] : ['views', 'reach', 'saved', 'shares'], token, errors, 'instagram bài');
    return {
      id: m.id, date: vnDate(m.timestamp), text: (m.caption || '').slice(0, 140), link: m.permalink || '',
      type: m.media_product_type || m.media_type || '', likes: m.like_count ?? null, comments: m.comments_count ?? null,
      shares: ins.shares ?? null, views: ins.views ?? null, reach: ins.reach ?? null, saved: ins.saved ?? null,
      avgWatch: ins.ig_reels_avg_watch_time != null ? Math.round(ins.ig_reels_avg_watch_time / 100) / 10 : null,
    };
  });
  return { account: { id: acc.id, username: acc.username, followers: acc.followers_count ?? null, mediaCount: acc.media_count ?? null }, media };
}

// Ngày theo giờ Việt Nam
const vnDate = (t) => new Date(new Date(t).getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10);

function cors(req, res) {
  const allowed = String(process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  const origin = req.headers.origin;
  if (origin && allowed.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  cors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Chỉ hỗ trợ POST' });
  const token = process.env.META_ACCESS_TOKEN;
  if (!token) return res.status(503).json({ error: 'Chưa cài META_ACCESS_TOKEN trên Vercel.', code: 'NOT_CONFIGURED' });
  const user = await verifyUser(req).catch(() => null);
  if (!user) return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ, hãy đăng nhập lại.' });

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const from = String(body.from || ''), to = String(body.to || '');
  if (!ISO.test(from) || !ISO.test(to) || from > to) return res.status(400).json({ error: 'Khoảng ngày không hợp lệ (YYYY-MM-DD).' });
  if ((new Date(to) - new Date(from)) / 864e5 > 93) return res.status(400).json({ error: 'Chỉ xem tối đa 93 ngày mỗi lần.' });

  const key = `${from}|${to}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 15 * 60 * 1000) return res.status(200).json(hit.value);

  const errors = [];
  const out = { fb: null, ig: null, errors };
  try {
    const fb = await facebook(token, from, to, errors);
    out.fb = { page: fb.page, posts: fb.posts };
    if (fb.igId) {
      try { out.ig = await instagram(fb.igId, fb.pageToken, from, errors, to); }
      catch (e) { errors.push({ where: 'instagram', error: e.message }); }
    } else errors.push({ where: 'instagram', error: 'Trang chưa liên kết tài khoản Instagram doanh nghiệp.' });
  } catch (e) {
    errors.push({ where: 'facebook', error: e.message });
  }
  if (out.fb || out.ig) cache.set(key, { at: Date.now(), value: out });
  return res.status(out.fb || out.ig ? 200 : 502).json(out);
}
