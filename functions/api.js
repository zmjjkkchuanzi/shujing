// Shujing API — Cloudflare Pages Function (Workers runtime)
// Data: Bilibili public API / YouTube public pages / Twitch public GQL. Niche = rule-based keyword classification.
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const cache = new Map();
function cached(key, ttl, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < ttl) return Promise.resolve(hit.v);
  return fn().then(v => { cache.set(key, { t: Date.now(), v }); return v; });
}
async function fetchRetry(url, opts = {}, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(20000) });
      if (r.status === 429 || r.status >= 500) { last = new Error("HTTP " + r.status); await sleep(800 * (i + 1)); continue; }
      return r;
    } catch (e) { last = e; await sleep(800 * (i + 1)); }
  }
  throw last || new Error("Request failed");
}
const stripTags = s => (s || "").replace(/<[^>]+>/g, "");
// Normalize avatar URLs; null -> frontend initial placeholder
const normAvatar = u => {
  if (!u) return null;
  u = String(u).trim();
  if (u.startsWith("//")) u = "https:" + u;
  if (u.startsWith("http://")) u = "https://" + u.slice(7);
  return u.startsWith("https://") ? u : null;
};
const parseCount = s => {
  if (s == null) return null;
  if (typeof s === "number") return s;
  s = String(s).replace(/,/g, "").trim();
  const m = s.match(/([\d.]+)\s*([万亿KMBkmb])?/);
  if (!m) return null;
  let mult = { "万": 1e4, "亿": 1e8, K: 1e3, k: 1e3, M: 1e6, m: 1e6, B: 1e9, b: 1e9 }[m[2]] || 1;
  if (/million/i.test(s)) mult = 1e6; else if (/billion/i.test(s)) mult = 1e9; else if (/thousand/i.test(s)) mult = 1e3;
  return Math.round(parseFloat(m[1]) * mult);
};

// ---------- Niche keyword rules ----------
const TRACKS = [
  ["Gaming · FPS", ["shooter","battle royale","tactical shooter","cs2", "csgo", "counter-strike", "valorant", "无畏契约", "apex", "pubg", "绝地求生", "使命召唤", "cod", "fortnite", "堡垒之夜", "fps", "狙击", "枪战"]],
  ["Gaming", ["gameplay","lets play","walkthrough","speedrun","esports","游戏", "game", "gaming", "实况", "攻略", "原神", "王者荣耀", "英雄联盟", "lol", "minecraft", "我的世界", "steam", "主机", "switch", "电竞"]],
  ["Tech Reviews", ["smartphone","laptop","camera","headphones","unboxing","手机", "测评", "数码", "iphone", "芯片", "电脑", "笔记本", "相机", "耳机", "科技", "tech", "review", "gadget", "diy", "装机"]],
  ["Education & Science", ["history","physics","documentary","explained","科普", "知识", "历史", "科学", "物理", "数学", "地理", "人文", "纪录片", "education", "science"]],
  ["Food", ["recipe","restaurant","street food","mukbang","baking","美食", "探店", "吃播", "做饭", "烹饪", "食谱", "food", "cooking", "餐厅"]],
  ["Film & TV", ["movie review","film review","tv show","recap","电影", "影视", "解说", "电视剧", "影评", "movie", "film", "番剧", "动漫", "anime"]],
  ["Comedy & Entertainment", ["prank","sketch","standup","搞笑", "整活", "挑战", "challenge", "funny", "comedy", "整蛊", "沙雕"]],
  ["Music & Dance", ["guitar","piano","singing","dj","音乐", "翻唱", "舞蹈", "唱歌", "music", "dance", "cover", "吉他", "钢琴"]],
  ["Finance & Business", ["investing","stocks","startup","marketing","crypto","财经", "股票", "投资", "商业", "创业", "finance", "business", "经济"]],
  ["Fitness & Sports", ["gym","running","yoga","football","basketball","健身", "运动", "篮球", "足球", "跑步", "fitness", "workout", "瑜伽"]],
  ["Beauty & Fashion", ["skincare","outfit","hairstyle","美妆", "化妆", "穿搭", "时尚", "beauty", "makeup", "fashion"]],
  ["Lifestyle & Vlog", ["daily vlog","travel vlog","routine","日常", "vlog", "生活", "旅行", "travel", "记录"]],
  ["Cars", ["ev","electric car","car review","Cars", "车评", "新能源车", "car", "auto"]],
  ["Learning & Tutorials", ["how to","course","study","language","考研", "英语", "学习", "课程", "教程", "tutorial", "learn"]],
];
function classifyTrack(name, sign, works) {
  const text = [name, sign, ...works.map(w => w.title + " " + (w.category || ""))].join(" ").toLowerCase();
  let best = null, bestScore = 0;
  for (const [track, kws] of TRACKS) {
    let score = 0; const hits = [];
    for (const k of kws) if (text.includes(k)) { score += k.length > 2 ? 2 : 1; hits.push(k); }
    if (score > bestScore) { bestScore = score; best = { track, keywords: hits.slice(0, 3) }; }
  }
  if (!best || bestScore === 0) return { track: "General", keywords: [name], evidenceScore: 0, lowEvidence: true };
  return { ...best, evidenceScore: bestScore, lowEvidence: works.length < 3 && bestScore < 3 };
}

// ---------- Bilibili (secondary) ----------
let biliCookie = null, biliQueue = Promise.resolve();
async function biliHeaders() {
  if (!biliCookie) {
    const r = await fetchRetry("https://api.bilibili.com/x/frontend/finger/spi", { headers: { "User-Agent": UA, Referer: "https://www.bilibili.com/" } });
    const j = await r.json();
    biliCookie = `buvid3=${j.data.b_3}; buvid4=${j.data.b_4}`;
  }
  return { "User-Agent": UA, Referer: "https://www.bilibili.com/", Cookie: biliCookie };
}
function biliGet(url) {
  const run = async () => {
    await sleep(850);
    const r = await fetchRetry(url, { headers: await biliHeaders() });
    const t = await r.text();
    let j; try { j = JSON.parse(t); } catch { biliCookie = null; throw new Error("Bilibili is rate-limiting us. Please wait a few minutes and retry."); }
    if (j.code !== 0) { if (j.code === -352 || j.code === -412) biliCookie = null; throw new Error("Bilibili API error " + j.code + ": " + (j.message || "")); }
    return j.data;
  };
  biliQueue = biliQueue.then(run, run);
  return biliQueue;
}
const bili = {
  async search(q) {
    if (/^\d+$/.test(q)) { const a = await this.fetchAccount(q); return [{ id: a.id, name: a.name, followers: a.followers, avatar: a.avatar, sign: a.sign }]; }
    const d = await cached("bili-search:" + q, 5 * 60e3, () =>
      biliGet("https://api.bilibili.com/x/web-interface/search/type?search_type=bili_user&keyword=" + encodeURIComponent(q)));
    return (d.result || []).slice(0, 10).map(u => ({
      id: String(u.mid), name: stripTags(u.uname), followers: u.fans, avatar: normAvatar(u.upic),
      sign: u.usign || "", works: u.res ? [{ title: stripTags(u.res.title || ""), category: u.res.typename || "" }] : []
    }));
  },
  async fetchAccount(mid) {
    const d = await biliGet("https://api.bilibili.com/x/web-interface/card?mid=" + mid);
    const c = d.card;
    let works = [];
    const seen = new Set();
    for (let page = 1; page <= 3; page++) {
      try {
        const s = await biliGet("https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword=" + encodeURIComponent(c.name) + "&order=pubdate&page=" + page);
        for (const v of (s.result || [])) {
          if (String(v.mid) !== String(mid) || seen.has(v.bvid)) continue;
          seen.add(v.bvid);
          works.push({ title: stripTags(v.title), category: v.typename || "", views: v.play ?? null,
            likes: v.like ?? null, favorites: v.favorites ?? null, comments: v.review ?? null,
            danmaku: v.danmaku ?? v.video_review ?? null, tags: (v.tag || "").split(",").filter(Boolean),
            duration: v.duration || null,
            publishedAt: v.pubdate ? new Date(v.pubdate * 1000).toISOString() : null });
        }
      } catch { break; }
    }
    works.sort((a, b) => (b.publishedAt || "").localeCompare(a.publishedAt || ""));
    works = works.slice(0, 30);
    return { id: String(mid), name: c.name, followers: c.fans, avatar: normAvatar(c.face), sign: c.sign || "", works,
      worksCount: d.archive_count ?? null, totalViews: null, totalLikes: d.like_num ?? null,
      dataNote: "Recent Bilibili uploads come from the public search API (views/likes/favorites/comments). Historical follower curves are not public; they build up from local monitoring snapshots." };
  },
  async benchmark(keyword, selfId) {
    const d = await cached("bili-bench:" + keyword, 30 * 60e3, () =>
      biliGet("https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword=" + encodeURIComponent(keyword) + "&order=click"));
    const hotViews = (d.result || []).map(v => v.play).filter(x => x > 0).sort((a, b) => a - b);
    const medianViews = hotViews.length ? hotViews[Math.floor(hotViews.length / 2)] : null;
    const mids = [...new Set((d.result || []).map(v => String(v.mid)))].filter(m => m !== String(selfId)).slice(0, 10);
    const samples = [];
    for (const mid of mids) {
      try { const c = await biliGet("https://api.bilibili.com/x/web-interface/card?mid=" + mid); samples.push({ name: c.card.name, followers: c.card.fans }); } catch {}
    }
    samples.medianViews = medianViews;
    return samples;
  }
};

// ---------- YouTube ----------
async function ytPage(url) {
  const r = await fetchRetry(url, { headers: { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9" } });
  const html = await r.text();
  const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/s);
  if (!m) throw new Error("YouTube page structure changed or rate-limited. Please wait a few minutes and retry.");
  return JSON.parse(m[1]);
}
function findAll(obj, key, out = []) {
  if (!obj || typeof obj !== "object") return out;
  if (obj[key]) out.push(obj[key]);
  for (const v of Object.values(obj)) findAll(v, key, out);
  return out;
}
const ytText = t => t?.simpleText || (t?.runs || []).map(r => r.text).join("") || "";
const youtube = {
  async search(q) {
    const data = await cached("yt-search:" + q, 5 * 60e3, () =>
      ytPage("https://www.youtube.com/results?search_query=" + encodeURIComponent(q) + "&sp=EgIQAg%3D%3D"));
    return findAll(data, "channelRenderer").slice(0, 10).map(c => ({
      id: c.channelId, name: ytText(c.title),
      followers: parseCount(ytText(c.videoCountText)) ?? parseCount(ytText(c.subscriberCountText)),
      avatar: normAvatar(c.thumbnail?.thumbnails?.at(-1)?.url),
      sign: ytText(c.descriptionSnippet), handle: ytText(c.subscriberCountText)
    }));
  },
  async fetchAccount(id, nameHint) {
    let works = [], sign = "", followers = null, name = nameHint || id, avatar = null, worksCount = null;
    const url = id.startsWith("UC") ? `https://www.youtube.com/channel/${id}/videos` : `https://www.youtube.com/@${id.replace(/^@/, "")}/videos`;
    const data = await ytPage(url);
    const header = findAll(data, "pageHeaderRenderer")[0] || findAll(data, "c4TabbedHeaderRenderer")[0];
    const meta = findAll(data, "channelMetadataRenderer")[0];
    if (meta) { name = meta.title || name; sign = meta.description || ""; avatar = normAvatar(meta.avatar?.thumbnails?.at(-1)?.url); }
    const headerText = JSON.stringify(header || {});
    const subM = headerText.match(/([\d.]+\s*(?:[KMB]|million|billion|thousand)?)\s*subscribers/i);
    if (subM) followers = parseCount(subM[1]);
    const vidM = headerText.match(/([\d,.]+[KMB]?)\s*videos/i);
    if (vidM) worksCount = parseCount(vidM[1]);
    works = findAll(data, "lockupViewModel").slice(0, 30).map(v => {
      const md = v.metadata?.lockupMetadataViewModel;
      const parts = (md?.metadata?.contentMetadataViewModel?.metadataRows || []).flatMap(r => r.metadataParts || []);
      const viewPart = parts.find(x => /views/i.test(x.accessibilityLabel || ""));
      const datePart = parts.find(x => /ago/i.test(x.accessibilityLabel || ""));
      let publishedAt = null;
      const dm = (datePart?.accessibilityLabel || "").match(/(\d+)\s*(hour|day|week|month|year)/i);
      if (dm) { const mult = { hour: 36e5, day: 864e5, week: 7 * 864e5, month: 30 * 864e5, year: 365 * 864e5 }[dm[2].toLowerCase()];
        publishedAt = new Date(Date.now() - (+dm[1]) * mult).toISOString(); }
      return { title: md?.title?.content || "", category: "",
        views: viewPart ? parseCount(viewPart.accessibilityLabel) : null,
        likes: null, favorites: null, comments: null, danmaku: null, tags: [], publishedAt, dateApprox: true };
    }).filter(w => w.title);
    if (!works.length) works = findAll(data, "videoRenderer").slice(0, 10).map(v => ({ title: ytText(v.title), category: "" })).filter(w => w.title);
    if (!avatar) { // New channel header avatar
      const dec = findAll(data, "decoratedAvatarViewModel")[0];
      avatar = normAvatar(dec?.avatar?.avatarViewModel?.image?.sources?.at(-1)?.url);
    }
    if ((followers == null || !avatar) && nameHint) {
      try {
        const cands = await this.search(nameHint);
        const hit = cands.find(c => c.id === id); // exact ID only, avoid wrong avatar
        if (hit) { if (followers == null) followers = hit.followers; avatar = avatar || hit.avatar; }
      } catch {}
    }
    return { id, name, followers, avatar, sign, works, worksCount, totalViews: null,
      dataNote: "Recent YouTube uploads include view counts (platform-rounded) and relative publish times (approximate). Likes/comments are not on the public channel page, so engagement rate is unavailable. Subscriber history builds up from local snapshots." };
  },
  async benchmark(keyword) {
    const data = await cached("yt-bench:" + keyword, 30 * 60e3, () =>
      ytPage("https://www.youtube.com/results?search_query=" + encodeURIComponent(keyword) + "&sp=CAMSAhAB"));
    const owners = new Map();
    for (const v of findAll(data, "videoRenderer")) {
      const owner = ytText(v.ownerText); const views = parseCount(ytText(v.viewCountText));
      if (owner && !owners.has(owner)) owners.set(owner, views);
    }
    const samples = [];
    for (const owner of [...owners.keys()].slice(0, 8)) {
      try { const c = await this.search(owner); if (c[0]?.followers) samples.push({ name: c[0].name, followers: c[0].followers }); } catch {}
      await sleep(600);
    }
    const hv = [...owners.values()].filter(x => x > 0).sort((a, b) => a - b);
    samples.medianViews = hv.length ? hv[Math.floor(hv.length / 2)] : null;
    return samples;
  }
};

// ---------- Twitch ----------
async function twGql(query) {
  const r = await fetchRetry("https://gql.twitch.tv/gql", {
    method: "POST",
    headers: { "Client-Id": "kimne78kx3ncx6brgo4mv6wki5h1ko", "Content-Type": "application/json", "User-Agent": UA },
    body: JSON.stringify({ query })
  });
  const j = await r.json();
  if (j.errors) throw new Error("Twitch API error");
  return j.data;
}
const twitch = {
  async search(q) {
    const d = await twGql(`query{searchUsers(userQuery:${JSON.stringify(q)},first:10){edges{node{login displayName followers{totalCount} profileImageURL(width:150) description}}}}`);
    return (d.searchUsers?.edges || []).map(e => ({ id: e.node.login, name: e.node.displayName, followers: e.node.followers?.totalCount, avatar: normAvatar(e.node.profileImageURL), sign: e.node.description || "" }));
  },
  async fetchAccount(login) {
    const d = await twGql(`query{user(login:${JSON.stringify(login.toLowerCase())}){login displayName description followers{totalCount} profileImageURL(width:150) stream{game{displayName}} videos(first:30,sort:TIME){edges{node{title publishedAt viewCount game{displayName}}}}}}`);
    if (!d.user) throw new Error("Twitch channel not found");
    const u = d.user;
    return {
      id: u.login, name: u.displayName, followers: u.followers?.totalCount, avatar: normAvatar(u.profileImageURL), sign: u.description || "",
      works: (u.videos?.edges || []).map(e => ({ title: e.node.title, category: e.node.game?.displayName || "", views: e.node.viewCount, publishedAt: e.node.publishedAt })),
      worksCount: null, totalViews: null, liveGame: u.stream?.game?.displayName || null,
      dataNote: "Recent Twitch VODs include view counts and game categories. Likes/comments are not available via public endpoints, so engagement rate is unavailable. Follower history builds up from local snapshots."
    };
  },
  async benchmark(keyword) {
    const d = await twGql(`query{game(name:${JSON.stringify(keyword)}){streams(first:20){edges{node{broadcaster{login displayName followers{totalCount}}}}}}}`);
    const edges = d.game?.streams?.edges || [];
    if (edges.length) return edges.map(e => ({ name: e.node.broadcaster.displayName, followers: e.node.broadcaster.followers?.totalCount })).filter(s => s.followers);
    const cands = await this.search(keyword);
    return cands.map(c => ({ name: c.name, followers: c.followers })).filter(s => s.followers);
  }
};

const ADAPTERS = { bilibili: bili, youtube, twitch };
const THRESHOLDS = { bilibili: [300e4, 10e4], youtube: [100e4, 10e4], twitch: [100e4, 5e4] };
function tierOf(platform, followers, works) {
  const [head, mid] = THRESHOLDS[platform];
  const last = works.map(w => w.publishedAt).filter(Boolean).sort().at(-1);
  const days = last ? (Date.now() - new Date(last)) / 864e5 : null;
  if (days !== null && days > 180) return { tier: "Dormant", reason: `No uploads for ${Math.round(days)} days` };
  if (followers >= head) return { tier: "Head", reason: `Followers >= ${(head/1e6)}M` };
  if (followers >= mid) return { tier: "Mid-tier", reason: `Followers >= ${(mid/1e3)}K` };
  return { tier: "Tail", reason: `Followers < ${(mid/1e3)}K` };
}
function benchmarkStats(samples, followers) {
  const medianViews = samples.medianViews ?? null;
  const valid = samples.filter(s => s.followers >= 1000).sort((a, b) => a.followers - b.followers);
  const filtered = samples.length - valid.length;
  if (valid.length < 3) return { samples: valid, filtered, median: null, percentile: null, medianViews, confidence: "Low (small sample)" };
  const median = valid[Math.floor(valid.length / 2)].followers;
  const below = valid.filter(s => s.followers < followers).length;
  return {
    samples: valid, filtered, median, medianViews,
    percentile: Math.round(below / valid.length * 100),
    confidence: valid.length >= 8 ? "High" : "Medium"
  };
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const action = url.searchParams.get("action");
  const platform = url.searchParams.get("platform");
  const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
  try {
    if (action === "avatar") { // image proxy: bypass hotlink protection (hdslb returns 403 with foreign Referer)
      const target = url.searchParams.get("url") || "";
      let host; try { host = new URL(target).hostname; } catch { return json({ error: "Invalid avatar URL" }, 400); }
      const ALLOW = /(^|\.)hdslb\.com$|(^|\.)googleusercontent\.com$|(^|\.)ggpht\.com$|(^|\.)jtvnw\.net$/;
      if (!ALLOW.test(host)) return json({ error: "Avatar host not allowed" }, 400);
      const referer = host.endsWith("hdslb.com") ? "https://www.bilibili.com/" : "https://www.youtube.com/";
      const r = await fetchRetry(target, { headers: { "User-Agent": UA, Referer: referer } });
      if (!r.ok) return json({ error: "Avatar fetch failed" }, 502);
      return new Response(await r.arrayBuffer(), { status: 200,
        headers: { "Content-Type": r.headers.get("content-type") || "image/jpeg",
          "Cache-Control": "public, max-age=86400" } });
    }
    if (action === "waitlist") {
      // TODO(launch): persist to Cloudflare D1/KV and notify. For now validate + ack;
      // the client also keeps a local copy so no signup is silently lost in preview.
      const email = (url.searchParams.get("email") || "").trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Enter a valid email" }, 400);
      return json({ ok: true, stored: "pending-backend" });
    }
    if (!ADAPTERS[platform]) return json({ error: "Platform not yet supported" }, 400);
    const adapter = ADAPTERS[platform];
    if (action === "search") {
      const q = url.searchParams.get("q") || "";
      if (!q.trim()) return json({ error: "Enter a channel ID or name" }, 400);
      return json({ candidates: await adapter.search(q.trim()) });
    }
    if (action === "evaluate") {
      const id = url.searchParams.get("id") || "";
      const nameHint = url.searchParams.get("name") || "";
      const manualTrack = url.searchParams.get("track") || "";
      const manualKw = url.searchParams.get("keyword") || "";
      const trackSource = manualTrack ? (url.searchParams.get("source") || "manual-lock") : "auto";
      const account = await adapter.fetchAccount(id, nameHint);
      if (account.followers == null) throw new Error("Could not fetch follower data. Please retry shortly.");
      const classified = manualTrack
        ? { track: manualTrack, keywords: [manualKw || manualTrack], lowEvidence: false, manual: true }
        : classifyTrack(account.name, account.sign, account.works);
      let bench = { samples: [], filtered: 0, median: null, percentile: null, confidence: "Low (sampling failed)" };
      try {
        const kw = manualTrack ? classified.keywords[0] : (platform === "twitch" && account.works[0]?.category ? account.works[0].category : classified.keywords[0]);
        bench = benchmarkStats(await adapter.benchmark(kw, account.id), account.followers);
        bench.keyword = kw;
      } catch (e) { bench.error = e.message; }
      return json({
        platform, account, track: classified.track, keywords: classified.keywords,
        lowEvidence: !!classified.lowEvidence, manualTrack: !!classified.manual, trackSource,
        evidence: { sign: account.sign, works: account.works.slice(0, 30) },
        tier: tierOf(platform, account.followers, account.works),
        benchmark: bench, evaluatedAt: new Date().toISOString()
      });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: e.message || "Request failed" }, 500);
  }
};

