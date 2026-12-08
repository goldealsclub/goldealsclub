// Sonde Zernio : structure des statistiques (clés et extraits)
const { ZERNIO_API_KEY } = process.env;
const z = async (p) => { const r = await fetch(`https://zernio.com/api/v1${p}`, { headers: { Authorization: `Bearer ${ZERNIO_API_KEY}` } }); return { status: r.status, body: await r.json().catch(() => r.statusText) }; };
const squelette = (x, d = 0) => d > 3 ? typeof x : Array.isArray(x) ? [x.length, squelette(x[0], d + 1)] : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).slice(0, 40).map(([k, v]) => [k, squelette(v, d + 1)])) : x;
const show = (t, x) => console.log(`\n### ${t}\n${JSON.stringify(x).slice(0, 2500)}`);
const acc = await z("/accounts");
show("accounts (sans tokens)", (acc.body.accounts || []).map(({ platform, username, followersCount, followers, metadata, stats, _id, isActive }) => ({ _id, platform, username, isActive, followersCount, followers, stats, meta: metadata && Object.keys(metadata) })));
const a = await z("/analytics?limit=3");
show("analytics squelette", squelette(a.body));
show("analytics post 0 plateformes", (a.body.posts || [])[0] && { platforms: a.body.posts[0].platforms, platform: a.body.posts[0].platform, platformPostUrl: a.body.posts[0].platformPostUrl, analytics: a.body.posts[0].analytics });
for (const p of ["/analytics/daily-metrics", "/analytics/dashboard", "/metrics/catalog", "/analytics/posting-frequency"]) { const r = await z(p); show(`${p} (${r.status})`, squelette(r.body)); }
for (const acc1 of (acc.body.accounts || [])) {
  for (const p of [`/accounts/${acc1._id}/followers`, `/analytics/daily-metrics?accountId=${acc1._id}`, `/accounts/${acc1._id}/stats`]) { const r = await z(p); show(`${acc1.platform} ${p} (${r.status})`, r.status === 200 ? r.body : r.body?.error); }
}
