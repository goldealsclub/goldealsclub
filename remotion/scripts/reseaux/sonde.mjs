// Sonde : quelles statistiques chaque réseau renvoie-t-il ? (affiche des extraits)
const G = "https://graph.facebook.com/v23.0";
const { FB_PAGE_ID, FB_PAGE_TOKEN, ZERNIO_API_KEY, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID } = process.env;
const show = (t, x) => console.log(`\n### ${t}\n${JSON.stringify(x).slice(0, 1500)}`);
const g = async (p, q = {}) => { const u = new URL(`${G}/${p}`); u.searchParams.set("access_token", FB_PAGE_TOKEN); for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v); const r = await fetch(u); return r.json(); };
const z = async (p) => { const r = await fetch(`https://zernio.com/api/v1${p}`, { headers: { Authorization: `Bearer ${ZERNIO_API_KEY}` } }); return { status: r.status, body: await r.json().catch(() => r.statusText) }; };

show("FB page", await g(FB_PAGE_ID, { fields: "name,followers_count,fan_count,instagram_business_account" }));
show("FB token", await g("debug_token", { input_token: FB_PAGE_TOKEN }));
const reels = await g(`${FB_PAGE_ID}/video_reels`, { fields: "id,created_time,description,permalink_url,length", limit: "3" });
show("FB reels", reels);
const r0 = reels.data?.[0]?.id;
if (r0) {
  show("FB reel insights", await g(`${r0}/video_insights`));
  show("FB reel champs", await g(r0, { fields: "likes.summary(true).limit(0),comments.summary(true).limit(0),views,post_id" }));
}
show("FB page insights", await g(`${FB_PAGE_ID}/insights`, { metric: "page_follows,page_impressions_unique,page_video_views,page_post_engagements", period: "day", date_preset: "last_7d" }));
const ig = (await g(FB_PAGE_ID, { fields: "instagram_business_account" })).instagram_business_account?.id;
show("IG compte", await g(ig, { fields: "username,followers_count,media_count" }));
const media = await g(`${ig}/media`, { fields: "id,timestamp,like_count,comments_count,permalink,media_product_type", limit: "3" });
show("IG media", media);
const m0 = media.data?.[0]?.id;
if (m0) for (const metric of ["views,reach,saved,shares,total_interactions", "plays", "ig_reels_avg_watch_time,ig_reels_video_view_total_time"]) show(`IG insights ${metric}`, await g(`${m0}/insights`, { metric }));
show("IG compte insights", await g(`${ig}/insights`, { metric: "reach,follower_count", period: "day" }));
show("Zernio accounts", await z("/accounts"));
const posts = await z("/posts?limit=3");
show("Zernio posts", posts);
const p0 = (posts.body.posts || posts.body.data || [])[0]?._id;
for (const p of [`/posts/${p0}`, `/analytics?postId=${p0}`, `/analytics/posts/${p0}`, `/analytics`]) show(`Zernio ${p}`, await z(p));
const tg = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/getChatMemberCount?chat_id=${TELEGRAM_CHAT_ID}`).then((r) => r.json());
show("Telegram membres", tg);
const page = await fetch("https://t.me/s/goldealsclub").then((r) => r.text());
show("Telegram vues", [...page.matchAll(/data-post="goldealsclub\/(\d+)"[\s\S]*?tgme_widget_message_views">([^<]+)</g)].map((m) => [m[1], m[2]]));
