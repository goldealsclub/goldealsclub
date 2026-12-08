const { ZERNIO_API_KEY } = process.env;
const z = async (p) => { const r = await fetch(`https://zernio.com/api/v1${p}`, { headers: { Authorization: `Bearer ${ZERNIO_API_KEY}` } }); return { status: r.status, body: await r.json().catch(() => r.statusText) }; };
const yt = "6b12d8f11e5818d1d1b45171";
for (const p of [`/analytics?platform=youtube&limit=3`, `/analytics?accountId=${yt}&limit=3`, `/external-posts?accountId=${yt}&limit=3`, `/posts?platform=youtube&limit=3`]) {
  const r = await z(p);
  const posts = r.body.posts || r.body.data || r.body.externalPosts || [];
  console.log(`\n### ${p} (${r.status}) total=${JSON.stringify(r.body.pagination || r.body.overview || {})}`);
  console.log(JSON.stringify((Array.isArray(posts) ? posts : []).slice(0, 2).map((x) => ({ id: x._id, platform: x.platform, platformPostId: x.platformPostId, url: x.platformPostUrl, publishedAt: x.publishedAt, analytics: x.analytics && { views: x.analytics.views, likes: x.analytics.likes, comments: x.analytics.comments }, platforms: (x.platforms || []).map((y) => ({ p: y.platform, id: y.platformPostId, url: y.platformPostUrl, views: y.analytics?.views })) }))).slice(0, 1500));
  if (!Array.isArray(posts)) console.log(JSON.stringify(r.body).slice(0, 500));
}
