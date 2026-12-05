const FEEDS = [
  "https://www.ghanafa.org/feed/",
  "https://www.myjoyonline.com/feed/",
  "https://feeds.bbci.co.uk/sport/football/rss.xml",
  "https://www.skysports.com/rss/12040",
  "https://www.espn.com/espn/rss/soccer/news"
];

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === "/health") return json({ok:true, app:"NXD Football Publisher"});
    if (path === "/status") {
      const counts = await env.DB.prepare("SELECT COUNT(*) total, SUM(status='published') published, SUM(status='queued') queued, SUM(status='failed') failed FROM stories").first();
      const last = await env.DB.prepare("SELECT ran_at,outcome,details FROM runs ORDER BY id DESC LIMIT 1").first();
      return json({publishing_enabled:env.PUBLISHING_ENABLED==="true", counts, last_run:last});
    }
    if (path === "/") return json({app:"NXD Football Publisher",status:"running",health:"/health",status_page:"/status"});
    return json({error:"Not found"},404);
  },
  async scheduled(controller, env, ctx) { ctx.waitUntil(runPublisher(env)); }
};

async function runPublisher(env) {
  const now = new Date().toISOString();
  try {
    const found = await collectStories();
    let added = 0;
    for (const s of found) {
      const r = await env.DB.prepare("INSERT OR IGNORE INTO stories(url,title,source,published_at,summary,status,discovered_at) VALUES(?,?,?,?,?,'queued',?)")
        .bind(s.url,s.title,s.source,s.publishedAt,s.summary,now).run();
      added += r.meta?.changes || 0;
    }
    if (env.PUBLISHING_ENABLED !== "true") {
      await log(env.DB,now,"dry_run",`Found ${found.length}; added ${added}. Publishing remains disabled.`);
      return;
    }
    if (!env.FACEBOOK_PAGE_ID || !env.FACEBOOK_PAGE_ACCESS_TOKEN) throw new Error("Facebook Page ID or Page access token is missing.");
    const story = await env.DB.prepare("SELECT * FROM stories WHERE status='queued' ORDER BY discovered_at,id LIMIT 1").first();
    if (!story) { await log(env.DB,now,"no_story","No queued story."); return; }
    const message = `⚽ FOOTBALL UPDATE\n\n${story.title}${story.summary ? "\n\n"+story.summary : ""}\n\nSource: ${story.source}\nRead more: ${story.url}\n\nFollow Nxd Sports for more football updates.`;
    const resp = await fetch(`https://graph.facebook.com/v23.0/${env.FACEBOOK_PAGE_ID}/feed`, {
      method:"POST", headers:{"Content-Type":"application/x-www-form-urlencoded"},
      body:new URLSearchParams({message,link:story.url,access_token:env.FACEBOOK_PAGE_ACCESS_TOKEN})
    });
    const result = await resp.json();
    if (!resp.ok || result.error) {
      const reason=result.error?.message || `Facebook HTTP ${resp.status}`;
      await env.DB.prepare("UPDATE stories SET status='failed',error=? WHERE id=?").bind(reason,story.id).run();
      await log(env.DB,now,"failed",reason); return;
    }
    await env.DB.prepare("UPDATE stories SET status='published',facebook_post_id=?,published_at=? WHERE id=?")
      .bind(result.id || null,new Date().toISOString(),story.id).run();
    await log(env.DB,now,"published",`Published story ${story.id}.`);
  } catch(e) { await log(env.DB,now,"error",String(e.message || e)); console.error(e); }
}

async function collectStories() {
  const out=[];
  for (const feed of FEEDS) {
    try {
      const r=await fetch(feed,{headers:{"User-Agent":"NXD-Football-Publisher/1.0","Accept":"application/rss+xml, application/atom+xml, application/xml, text/xml"}});
      if (!r.ok) continue;
      const doc=new DOMParser().parseFromString(await r.text(),"text/xml");
      const items=[...doc.querySelectorAll("item"),...doc.querySelectorAll("entry")].slice(0,12);
      for (const item of items) {
        const title=clean(item.querySelector("title")?.textContent || "");
        const linkEl=item.querySelector("link");
        const link=linkEl?.getAttribute("href") || linkEl?.textContent || "";
        let u; try { u=new URL(link.trim()); } catch { continue; }
        if (!title || !["http:","https:"].includes(u.protocol)) continue;
        const summary=clean(item.querySelector("description")?.textContent || item.querySelector("summary")?.textContent || "").slice(0,240);
        out.push({title,url:u.toString(),source:u.hostname.replace(/^www\./,""),summary,publishedAt:item.querySelector("pubDate")?.textContent || item.querySelector("published")?.textContent || null});
      }
    } catch(e) { console.warn("Feed skipped",feed,String(e)); }
  }
  return out;
}
function clean(s) { return s.replace(/<[^>]*>/g," ").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g," ").trim(); }
async function log(db,at,outcome,details) { await db.prepare("INSERT INTO runs(ran_at,outcome,details) VALUES(?,?,?)").bind(at,outcome,details.slice(0,1000)).run(); }
function json(data,status=200) { return new Response(JSON.stringify(data,null,2),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}}); }
