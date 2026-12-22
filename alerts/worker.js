/*
  GRID CANARY ALERTS
  Every minute: read the live feeds, run the same eight checks as the web page,
  and push anything new to your phone. Also keeps a record of every NESO notice
  and every flag, so the triggers can be tuned later.
  Contains BMRS data (c) Elexon Limited copyright and database right.
*/
import { DurableObject } from "cloudflare:workers";
import { MIN, HOUR, DAY, hm, dm, ymd, iso, read, runChecks, LEVEL } from "./rules.js";

const API = "https://data.elexon.co.uk/bmrs/api/v1";
const PAGE = "https://padtrk.github.io/GridWatch/";
const NAME = "Grid Canary"; // a change here sends one "is on" message, which proves the new version can still reach your phone
const TEST = 1; // add 1 to send a test message to your phone, by the same route as a real alert
const QUIET = 30 * MIN; // a check must stay clear this long before it can ring again at the same level

// Cloudflare wakes this every minute, and hands the job to the one Watch below, which has the memory
const watch = env => env.WATCH.get(env.WATCH.idFromName("grid"));
export default {
  async scheduled(event, env) { await watch(env).look(event.scheduledTime || Date.now()); },
  async fetch(req, env) { const u = new URL(req.url); return u.pathname === "/test/neso" ? nesoProbe(u) : watch(env).fetch(req); }
};

export class Watch extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.env = { NTFY_TOPIC: env.NTFY_TOPIC, NTFY_TOKEN: env.NTFY_TOKEN, WAIT: env.WAIT, DB: store(ctx.storage) }; }
  async look(T) {
    if (this.busy && T - this.busy < 5 * MIN) return; // the last look is still running
    this.busy = T; try { await tick(this.env, T); } finally { this.busy = 0; }
  }
  async fetch(req) {
    const path = new URL(req.url).pathname, db = this.env.DB;
    if (path === "/") return status(this.env);
    if (path === "/notices.csv") return csv(db, "SELECT published, first_seen, type, text FROM notices ORDER BY published DESC LIMIT 20000", ["posted_utc", "first_seen_utc", "neso_label", "text"], "neso-notices");
    if (path === "/flags.csv") return csv(db, "SELECT at, name, level, head, say FROM flags ORDER BY at DESC LIMIT 20000", ["flagged_utc", "check", "level", "headline", "detail"], "grid-watch-flags");
    return new Response("Not found", { status: 404 });
  }
}

/* ---------- Once a minute ---------- */
async function tick(env, T) {
  const db = env.DB, st = load(db), s = st.feeds ||= {}, got = st.got ||= {}, bad = st.bad ||= {}, work = [];
  s.freq ||= []; s.notices ||= [];

  // The two that matter most go every minute. The rest take turns, which keeps each run small.
  const due = ["freq", "notices", ...[["spare", "demand"], ["mix"], ["lost"], ["sent"], ["lost"]][Math.floor(T / MIN) % 5]];
  for (const name of due) {
    try { await FEEDS[name](s, T, st, db, work); got[name] = T; if (bad[name]) { if (bad[name].told) push(work, T, 2, "eyes", `Grid Canary can see ${LABEL[name]} again`, `It was out from ${hm(bad[name].since)} to ${hm(T)}. Check the page for anything missed.`); delete bad[name]; } }
    catch (e) {
      console.log(name, e.message); const b = bad[name] ||= { since: T };
      if (!b.told && T - b.since >= (name === "freq" || name === "notices" ? 10 * MIN : HOUR)) { b.told = 1; push(work, T, 4, "see_no_evil", `Grid Canary can't see ${LABEL[name]}`, `That feed has failed since ${hm(b.since)}. Silence doesn't mean all is well until it's back.`); }
    }
  }
  // Never judge on stale figures
  const fresh = k => got[k] && T - got[k] < HOUR;
  const view = { t: T, mode: "live", freq: s.freq, notices: s.notices, spare: fresh("spare") ? s.spare : null, demand: fresh("demand") ? s.demand : null, hist: fresh("mix") ? s.hist : null, lost: fresh("lost") ? s.lost : null, sent: fresh("sent") ? s.sent : null };

  const lit = st.lit ||= {};
  for (const c of runChecks(view)) {
    if (c.none) continue;
    const was = lit[c.id];
    if (!c.level) {
      if (was && !was.off) { was.off = T; if (was.level >= 3) push(work, T, 2, "white_check_mark", `Cleared: ${c.name}`, `Back to normal at ${hm(T)}. Now: ${c.value}.`); }
      if (was && T - was.off >= QUIET) delete lit[c.id];
      continue;
    }
    // Losses, stops and notices are separate events; the others are one continuing episode
    const key = c.id === "notices" ? c.head.replace(/[\d,]+MW/, "") + ymd(c.since) : "", event = ["lost", "stop", "emergency", "notices"].includes(c.id);
    const news = !was || c.level > was.level || (event && c.since > was.since && (key !== was.key || c.id !== "notices"));
    if (!news) { delete was.off; continue; }
    lit[c.id] = { level: c.level, key, since: c.since };
    push(work, T, [0, 3, 3, 4, 5][c.level], ["", "white_circle", "yellow_circle", "red_circle", "rotating_light"][c.level], `${LEVEL[c.level]} (${c.level} of 4): ${c.head}`, `${c.say}\n\nAsk NESO: ${c.ask}${c.find ? `\n\nCheck it: ${c.find}` : ""}${c.link ? "\n" + [].concat(c.link).map(u => "Raw data: " + u).join("\n") : ""}\n\nSeen ${hm(T)}. ${c.src[1]} The level is Grid Canary's own rating, not NESO's.`);
    work.push(["INSERT INTO flags (at, name, level, head, say) VALUES (?,?,?,?,?)", iso(T), c.name, LEVEL[c.level].toLowerCase(), c.head, c.say]);
  }
  if (st.name !== NAME) { st.name = NAME; st.started ||= T; push(work, T, 3, "white_check_mark", "Grid Canary is on", "Your phone will buzz if one of the eight checks lights up. All eight are running within five minutes."); }
  else if (st.test !== TEST) push(work, T, 5, "test_tube", "Test from Grid Canary", "This came from the Worker, the same way a real alert will. If your phone buzzed, it works.");
  st.test = TEST;
  st.last = T;
  work.push(["INSERT OR REPLACE INTO state (key, value) VALUES ('all', ?)", JSON.stringify(st)]);
  db.together(work); // all or nothing, so a flag is never marked as seen without its alert
  await send(env, T);
}

/* ---------- Reading the feeds ---------- */
const LABEL = { freq: "frequency", notices: "NESO's notices", spare: "the spare supply forecast", demand: "demand", mix: "power flows", lost: "outage reports", sent: "control room instructions" };
async function get(path) {
  const r = await fetch(API + path + "&format=json", { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw Error("Elexon answered " + r.status);
  const j = await r.json(), d = Array.isArray(j) ? j : j.data; if (!Array.isArray(d)) throw Error("no data list"); return d;
}
const FEEDS = {
  async freq(s, T) {
    const last = s.freq.at(-1)?.t || 0, rows = (await get(`/datasets/FREQ?measurementDateTimeFrom=${iso(Math.max(last, T - 30 * MIN))}&measurementDateTimeTo=${iso(T + MIN)}`)).map(r => ({ t: Date.parse(r.measurementTime), hz: +r.frequency })).filter(r => r.t > last && r.hz > 45 && r.hz < 55).sort((a, b) => a.t - b.t);
    s.freq = s.freq.concat(rows).filter(r => r.t > T - 40 * MIN); if (T - (s.freq.at(-1)?.t || 0) > 10 * MIN) throw Error("readings are old");
  },
  async notices(s, T, st, db, work) {
    const rows = await get(`/datasets/SYSWARN?publishDateTimeFrom=${iso(T - (st.caught ? 2 : 14) * DAY)}&publishDateTimeTo=${iso(T + HOUR)}`), seen = new Set(st.seen || []), all = rows.map(r => ({ r, id: r.publishTime + "|" + r.warningType + "|" + String(r.warningText || "").length })), fresh = all.filter(x => !seen.has(x.id)).slice(0, 200);
    for (const { r, id } of fresh) { work.push(["INSERT OR IGNORE INTO notices (id, published, first_seen, type, text) VALUES (?,?,?,?,?)", id, r.publishTime, iso(T), r.warningType || "", String(r.warningText || "").replace(/\\r|\\n|[\r\n]+/g, " ").replace(/\s+/g, " ").trim()]); seen.add(id); }
    st.seen = all.map(x => x.id).filter(id => seen.has(id)); if (fresh.length < 200) st.caught = 1;
    s.notices = rows.map(r => read(r.warningType, r.warningText, Date.parse(r.publishTime))).filter(n => n && n.t > T - 2 * DAY).map(n => ({ ...n, raw: "" }));
  },
  async spare(s, T) {
    const by = {}; for (const r of await get(`/forecast/system/loss-of-load?from=${iso(T)}&to=${iso(T + DAY)}`)) if (!by[r.startTime] || r.publishTime > by[r.startTime].publishTime) by[r.startTime] = r;
    const lo = Object.values(by).sort((a, b) => a.deratedMargin - b.deratedMargin)[0]; if (!lo) throw Error("empty"); s.spare = { t: Date.parse(lo.startTime), mw: +lo.deratedMargin, pub: Date.parse(lo.publishTime) };
  },
  async demand(s, T) {
    const last = (await get(`/demand/outturn?settlementDateFrom=${ymd(T - DAY)}&settlementDateTo=${ymd(T)}`)).filter(r => r.initialDemandOutturn > 0).sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime))[0]; if (!last) throw Error("empty");
    const t = Date.parse(last.startTime); if (s.demand?.t === t) return; // the forecast is a big file, so read it once per half hour
    const f = (await get(`/datasets/NDF?publishDateTimeFrom=${iso(t - 24.5 * HOUR)}&publishDateTimeTo=${iso(t - 23 * HOUR)}`)).filter(r => Date.parse(r.startTime) === t).sort((a, b) => a.publishTime < b.publishTime ? 1 : -1)[0];
    s.demand = f ? { t, actual: +last.initialDemandOutturn, forecast: +f.demand } : null;
  },
  async mix(s, T) {
    const by = {}; for (const r of await get(`/datasets/FUELINST?publishDateTimeFrom=${iso(T - 40 * MIN)}&publishDateTimeTo=${iso(T)}`)) if (r.fuelType === "NUCLEAR" || r.fuelType.startsWith("INT")) (by[r.publishTime] ||= {})[r.fuelType] = +r.generation;
    s.hist = Object.entries(by).map(([t, v]) => ({ t: Date.parse(t), v })).sort((a, b) => a.t - b.t); if (!s.hist.length) throw Error("empty");
  },
  async lost(s, T, st) {
    const R = st.reports ||= {}, ids = (await get(`/remit/list/by-publish?from=${iso(T - 3 * HOUR)}&to=${iso(T)}&latestRevisionOnly=true`)).map(r => r.id).filter(id => !R[id]).slice(0, 18);
    await Promise.all(ids.map(async id => { const m = (await get(`/remit?messageId=${id}`))[0]; R[id] = m ? { m: m.mrid, v: m.revisionNumber, u: m.unavailabilityType === "Unplanned" && m.eventStatus === "Active" ? { unit: m.affectedUnit || m.assetId || "A source", fuel: String(m.fuelType || m.eventType || "type not given").toLowerCase(), mw: +(m.unavailableCapacity ?? m.normalCapacity - m.availableCapacity), start: Date.parse(m.eventStartTime), cap: +m.normalCapacity || 0, why: String(m.cause || m.relatedInformation || "").slice(0, 200), back: Date.parse(m.eventEndTime) || 0, msg: id } : null, at: T } : { at: T }; }));
    for (const id in R) if (T - R[id].at > 6 * HOUR) delete R[id];
    const by = {}; for (const r of Object.values(R)) if (r.m && (!by[r.m] || r.v > by[r.m].v)) by[r.m] = r; s.lost = Object.values(by).filter(r => r.u).map(r => r.u);
  },
  async sent(s, T) {
    const ids = new Map(); for (const r of await get(`/datasets/BOALF?from=${iso(T - 100 * MIN)}&to=${iso(T)}`)) ids.set(r.acceptanceNumber + r.nationalGridBmUnit, Date.parse(r.acceptanceTime)); if (!ids.size) throw Error("empty");
    const all = [...ids.values()], n = (a, b) => all.filter(t => t > T - a * MIN && t <= T - b * MIN).length, newest = all.reduce((a, b) => Math.max(a, b), 0); s.sent = { t: T - 10 * MIN, now: n(40, 10), before: Math.round(n(100, 40) / 2), late: newest < T - 25 * MIN };
  }
};

/* ---------- Sending ---------- */
const push = (work, T, priority, tag, title, body) => work.push(["INSERT INTO outbox (at, priority, tag, title, body) VALUES (?,?,?,?,?)", T, priority, tag, title, body]);
// ntfy counts requests per internet address, and Cloudflare's addresses are shared with strangers. So "too busy" answers
// are normal: try with the token, then without, then again a few times before leaving it for the next minute.
async function send(env, T) {
  const db = env.DB, topic = env.NTFY_TOPIC?.trim(), token = env.NTFY_TOKEN?.trim(), get = k => db.run("SELECT value FROM state WHERE key = ?", k)[0]?.value, set = (k, v) => db.run("INSERT OR REPLACE INTO state (key, value) VALUES (?, ?)", k, v);
  const queue = db.run("SELECT * FROM outbox WHERE sent = 0 ORDER BY priority DESC, id LIMIT 6");
  if (!queue.length || !topic) return;
  let tries = 0, why = "", refused = token && get("refused") === token.slice(-6); // a refused token is not used again until it is changed
  for (const a of queue) {
    const late = Math.round((T - a.at) / MIN), body = JSON.stringify({ topic, title: late >= 5 ? `[${late} min late] ${a.title}` : a.title, message: a.body, priority: a.priority, tags: [a.tag], click: PAGE, actions: [...a.body.matchAll(/^Raw data: (\S+)$/gm)].slice(0, 2).map((m, i, x) => ({ action: "view", label: x.length > 1 ? `Raw data ${i + 1}` : "Raw data", url: m[1] })) });
    const post = async auth => {
      tries++; const r = await fetch("https://ntfy.sh/", { method: "POST", signal: AbortSignal.timeout(8000), headers: { "Content-Type": "application/json", ...(auth && { Authorization: `Bearer ${token}` }) }, body }).catch(e => ({ ok: false, status: 0, text: async () => e.message }));
      if (r.ok) return true;
      let t = await r.text().catch(() => ""); try { const q = JSON.parse(t); t = `${q.code} ${q.error}`; } catch {}
      why = `${r.status} ${auth ? "with" : "without"} the token (${t.slice(0, 90)})`; console.log("Alert not sent:", why);
      if (auth && (r.status === 401 || r.status === 403)) { refused = true; set("refused", token.slice(-6)); }
      return false;
    };
    let ok = false;
    while (!ok && tries < 12) { ok = (token && !refused && await post(true)) || await post(false); if (!ok && tries < 12) await new Promise(r => setTimeout(r, env.WAIT ?? 7000)); }
    set("ntfy", ok ? "ok" : `${hm(T)}: ntfy answered ${why}`);
    if (!ok) return; // stays in the queue and is tried again next minute
    db.run("UPDATE outbox SET sent = ? WHERE id = ?", Date.now(), a.id);
  }
}

/* ---------- Its own small web page ---------- */
const esc = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
async function status(env) {
  const db = env.DB, st = load(db), T = Date.now(), ntfy = db.run("SELECT value FROM state WHERE key = 'ntfy'")[0]?.value, results = db.run("SELECT * FROM flags ORDER BY at DESC LIMIT 25"), ago = st.last ? Math.round((T - st.last) / MIN) : null, bad = [];
  if (ago == null) bad.push("It hasn't looked at the grid yet. Give it two minutes."); else if (ago > 5) bad.push(`It last looked ${ago} minutes ago. It should look every minute.`);
  if (!env.NTFY_TOPIC) bad.push("NTFY_TOPIC is missing, so it can't reach your phone."); if (!env.NTFY_TOKEN) bad.push("NTFY_TOKEN is missing. Alerts may be refused without it."); if (env.NTFY_TOKEN && db.run("SELECT value FROM state WHERE key = 'refused'")[0]?.value === env.NTFY_TOKEN.trim().slice(-6)) bad.push("ntfy refuses the token, so alerts go without it and may be delayed. Make a new one and replace NTFY_TOKEN.");
  if (ntfy && ntfy !== "ok") bad.push(`The last alert didn't send. ${ntfy}.`);
  if (env.NTFY_TOPIC && !/^[\w-]{1,64}$/.test(env.NTFY_TOPIC.trim())) bad.push("NTFY_TOPIC isn't a valid channel name. It should be the name alone, with no web address or spaces.");
  const waiting = db.run("SELECT COUNT(*) AS n FROM outbox WHERE sent = 0")[0].n, lastSent = db.run("SELECT MAX(sent) AS t FROM outbox")[0].t;
  for (const [k, b] of Object.entries(st.bad || {})) bad.push(`It can't read ${LABEL[k]} (since ${hm(b.since)}).`);
  return new Response(`<!DOCTYPE html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="60"><title>Grid Canary alerts</title><style>body{font:17px/1.5 system-ui,sans-serif;max-width:40rem;margin:0 auto;padding:28px 18px 60px;background:#15181a;color:#f1ece0}a{color:#ecd091}h1{margin:0 0 6px;color:#ecd091;font-size:1.6rem}h2{font-size:1.15rem;margin:32px 0 6px}.ok{color:#9fe0a9}.bad{color:#ff9c8a}ul{list-style:none;padding:0;margin:0}li{border-top:1px solid #4d4027;padding:12px 0}small{color:#b9b6ac}</style><h1>Grid Canary alerts</h1>${bad.length ? bad.map(b => `<p class="bad">${esc(b)}</p>`).join("") : `<p class="ok">Working. Last looked ${ago ? ago + " min" : "under a minute"} ago.</p>`}<p>${lastSent ? `Last message sent ${dm(lastSent)}, ${hm(lastSent)}` : "No message sent yet"}${env.NTFY_TOPIC ? `, to the channel ending "${esc(env.NTFY_TOPIC.trim().slice(-2))}"` : ""}. ${waiting} waiting.</p><p><a href="${PAGE}">Open the control room</a></p><h2>What it has flagged</h2><ul>${results.map(f => `<li><strong>${esc(f.head)}</strong><br><small>${dm(Date.parse(f.at))}, ${hm(Date.parse(f.at))}. ${esc(f.name)}, ${esc(f.level)}.</small></li>`).join("") || "<li>Nothing yet.</li>"}</ul><h2>The record</h2><p><a href="/flags.csv">Every flag</a> · <a href="/notices.csv">Every NESO notice</a></p><small>Contains BMRS data © Elexon Limited copyright and database right.</small>`, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
async function csv(db, sql, head, name) {
  const results = db.run(sql), cell = v => { const t = String(v ?? ""); return `"${(/^[=+\-@]/.test(t) ? "'" + t : t).replace(/"/g, '""')}"`; };
  return new Response("\ufeff" + [head, ...results.map(Object.values)].map(r => r.map(cell).join(",")).join("\r\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"` } });
}

/* ---------- Storage (built into the Worker, nothing to set up) ---------- */
const load = db => JSON.parse(db.run("SELECT value FROM state WHERE key = 'all'")[0]?.value || "{}");
function store(storage) {
  const run = (q, ...values) => storage.sql.exec(q, ...values).toArray();
  ["state (key TEXT PRIMARY KEY, value TEXT)", "notices (id TEXT PRIMARY KEY, published TEXT, first_seen TEXT, type TEXT, text TEXT)", "flags (id INTEGER PRIMARY KEY, at TEXT, name TEXT, level TEXT, head TEXT, say TEXT)", "outbox (id INTEGER PRIMARY KEY, at INTEGER, priority INTEGER, tag TEXT, title TEXT, body TEXT, sent INTEGER DEFAULT 0)"].forEach(t => run("CREATE TABLE IF NOT EXISTS " + t));
  run("CREATE INDEX IF NOT EXISTS unsent ON outbox (sent)");
  return { run, together: steps => storage.transactionSync(() => steps.forEach(s => run(...s))) };
}

/* ---------- Temporary test: a read-only window on NESO's data portal ----------
   For checking whether "fast backup bought" can be compared with "fast backup needed".
   Three fixed questions, read-only, only from api.neso.energy. Remove once the test is done. */
const NESO = "https://api.neso.energy/api/3/action";
const NESO_T = { cur: "1cf68f59-8eb8-4f1d-bccf-11b5a47b24e5", fy2025: "270a5e1d-ea44-43a0-82b1-703fdaa354ac", fy2024: "c6f09570-58f9-4e04-81c3-2c99af2fded0", req: "d5c3b48a-a0a9-4d57-a02a-ac0af09a6298" };
async function nesoProbe(u) {
  const say = t => new Response(t, { headers: { "Content-Type": "text/plain; charset=utf-8" } }), q = u.searchParams;
  const p = q.get("p") || "DCL", d = q.get("d") || "", tbl = NESO_T[q.get("t") || "cur"];
  if (!/^(DC|DM|DR)[LH]$|^[PN][QS]R$/.test(p) || (d && !/^\d{4}-\d\d-\d\d$/.test(d)) || !tbl) return say("ERROR: bad p, d or t");
  const blocks = `SELECT "deliveryStart" AS block, SUM("quantity"::numeric) AS asked, SUM("executedQuantity"::numeric) AS bought FROM "${tbl}" WHERE "auctionProduct"='${p}' GROUP BY "deliveryStart"`;
  const prev = d && new Date(Date.parse(d) - 864e5).toISOString().slice(0, 10);
  const sqls = {
    gaps: [`SELECT COUNT(*) AS blocks, SUM(CASE WHEN bought < asked THEN 1 ELSE 0 END) AS short_blocks, SUM(CASE WHEN bought < asked * 0.9 THEN 1 ELSE 0 END) AS short_by_over_10pc, MIN(bought - asked) AS worst_gap, MIN(block) AS first_block, MAX(block) AS last_block FROM (${blocks}) t`,
           `SELECT substring(block::text, 1, 7) AS month, COUNT(*) AS blocks, SUM(CASE WHEN bought < asked THEN 1 ELSE 0 END) AS short_blocks, ROUND(AVG(asked)) AS avg_asked, ROUND(AVG(bought)) AS avg_bought FROM (${blocks}) t GROUP BY 1 ORDER BY 1`,
           `SELECT block, asked, bought, bought - asked AS gap FROM (${blocks}) t WHERE bought < asked ORDER BY bought - asked LIMIT 25`],
    day: [`SELECT "deliveryStart" AS block, "orderID", "quantity", "price", "status", "executedQuantity", "clearingPrice", "reasonRejected" FROM "${tbl}" WHERE "auctionProduct"='${p}' AND "deliveryStart"::timestamp >= '${prev} 21:00' AND "deliveryStart"::timestamp < '${d} 23:00' ORDER BY "deliveryStart", "price"`],
    req: [`SELECT * FROM "${NESO_T.req}" WHERE "Forecast_Target_Date"::text = '${d}' ORDER BY "Forecast_Created"`]
  }[q.get("q")];
  if (!sqls || (q.get("q") !== "gaps" && !d)) return say("ERROR: q must be gaps, day (with d) or req (with d)");
  const out = [];
  for (const sql of sqls) {
    const r = await fetch(`${NESO}/datastore_search_sql?sql=${encodeURIComponent(sql)}`, { headers: { "User-Agent": "Grid Canary test (personal project)" } }), t = await r.text();
    if (!r.ok) { out.push(`ERROR: NESO answered ${r.status}: ${t.slice(0, 400)}`); continue; }
    const res = JSON.parse(t).result, cols = res.fields.map(f => f.id).filter(c => c !== "_full_text" && c !== "_id");
    out.push([cols.join(","), ...res.records.slice(0, 400).map(rec => cols.map(c => rec[c] ?? "").join(","))].join("\n") + `\n# ${res.records.length} rows`);
  }
  return say(out.join("\n\n"));
}
