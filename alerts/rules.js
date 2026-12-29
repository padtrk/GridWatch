// GENERATED from index.html, so your phone and the page always agree.
// Change a trigger in the page first, then ask Claude to bring this file into line.
const MIN = 6e4, HOUR = 36e5, DAY = 864e5;
const MAP = { cables: { INTFR: { c: "France" }, INTELEC: { c: "France" }, INTIFA2: { c: "France" }, INTNED: { c: "Netherlands" }, INTNEM: { c: "Belgium" }, INTNSL: { c: "Norway" }, INTVKL: { c: "Denmark" }, INTIRL: { c: "Ireland" }, INTEW: { c: "Ireland" }, INTGRNL: { c: "Ireland" } } };
const API = "https://data.elexon.co.uk/bmrs/api/v1";
const fmt = o => { const f = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hourCycle: "h23", ...o }); return t => f.format(t); };
const hm = fmt({ hour: "2-digit", minute: "2-digit" }), hms = fmt({ hour: "2-digit", minute: "2-digit", second: "2-digit" }), dm = fmt({ day: "numeric", month: "short" });
const ymd = t => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(t);
const iso = t => new Date(t).toISOString().slice(0, 19) + "Z";
const gw = mw => Math.abs(mw) >= 950 ? (Math.abs(mw) / 1000).toFixed(1) + "GW" : Math.round(Math.abs(mw)) + "MW";
// NESO's labels are unreliable, so this goes by the wording.
function london(d, m, y, h, mi) { const u = Date.UTC(y, m - 1, d, h, mi), p = hm(u).split(":"); let off = (p[0] * 60 + +p[1]) - (h * 60 + +mi); if (off < -720) off += 1440; return u - off * MIN; }
const day = fmt({ weekday: "long", day: "numeric", month: "long" });
// 1,000MW is roughly one large power station
const size = mw => mw < 700 ? "less than one large power station" : mw < 1500 ? "about one large power station" : `about ${Math.round(mw / 1000)} large power stations`;
function read(type, raw, t) {
  const text = String(raw || "").replace(/\\r|\\n|[\r\n]+/g, " ").replace(/\s+/g, " ").trim(), T = String(type || "").toUpperCase();
  const off = /notification cancellation|(has|have|was|is|been) cancelled/i.test(text);
  let from = 0, until = 0, q;
  if (q = text.match(/from (\d\d):(\d\d) ?hrs to (\d\d):(\d\d) ?hrs on \w+ (\d\d)\/(\d\d)\/(\d{4})/i)) { from = london(q[5], q[6], q[7], q[1], q[2]); until = london(q[5], q[6], q[7], q[3], q[4]); if (until <= from) until += DAY; }
  else if (q = text.match(/\bto (\d\d):(\d\d) (\d\d)\/(\d\d)\/(\d{4})/i)) until = london(q[3], q[4], q[5], q[1], q[2]);
  const n = (kind, tag, title, plain, more) => ({ t, kind, tag, title, plain, off, from, until, raw: text, ...more });
  if (T.includes("SO-SO")) return null;
  if (T.includes("MARGIN NOTICE")) { const m = text.match(/shortfall[^0-9]{0,40}([\d,]+)\s*MW/i), mw = m ? +m[1].replace(/,/g, "") : 0; return n("margin", off ? "over" : "tight", off ? "Margin notice cancelled" : "Margin notice" + (mw ? `: ${mw.toLocaleString("en-GB")}MW short` : ""), "", { mw }); }
  if (/DEMAND|DISCONNECT|HIGH RISK|SYSTEM DISTURBANCE|BLACK START|RESTORATION/.test(T)) return n("demand", "serious", (off ? "Cancelled: " : "") + type, "Rare. It can mean some power may be cut. Read NESO's words.");
  if (/emergency instruction/i.test(text)) { const who = /BRITNED/i.test(text) ? "the BritNed cable to the Netherlands" : "a cable or power station"; return off ? n("order", "over", "Emergency order cancelled", `NESO has lifted its order to ${who}.`) : n("order", "serious", "Emergency order issued", `NESO ordered ${who} to change what it was doing, to protect the grid.`); }
  if (/emergency assistance/i.test(text)) return /requesting party (was|is) (NESO|National Energy)/i.test(text) ? n("help", "serious", "Britain asked a neighbour for emergency power", "NESO called for help over an undersea cable. It doesn't say which country.") : n("neighbour", "note", "A neighbour asked Britain for emergency help", "Another country's grid needed help over an undersea cable. The strain was at their end.");
  if (/discontinue|emergency return to service/i.test(text)) return n("recall", "note", "Network equipment called back early", "Something was switched off, and NESO wants it back on fast. It doesn't say where or why.");
  if (T.includes("IT SYSTEMS")) return !/\bun-?planned\b/i.test(text) && /\bplanned\b|completed|cancelled/i.test(text) ? null : n("it", "note", "Computer problem at NESO", "This doesn't look like planned work.");
  const body = text.replace(/^.*?Nature of Notification:?\s*/i, "").replace(/^From ?:.*?(Control Centre|System Operator)\s*/i, "").trim() || text;
  if (/portal|website|web ?page|\bAPI\b/i.test(body)) return n("web", "web", "NESO notice about a website", "NESO said a website or data page had a problem. That's not Grid Canary, and not the power supply.");
  return n("other", "note", "Unfamiliar notice", `Grid Canary doesn't recognise this one. It starts: ${body.slice(0, 150)}${body.length > 150 ? "…" : ""}`);
}
// A margin notice is over once its hours pass, or when a later message cancels those hours
const stoodDown = (n, all, T) => all.some(c => c.kind === "margin" && c.off && c.t > n.t && c.t <= T && (!c.until || !n.until || (c.from < n.until && n.from < c.until)));
const marginLive = (all, T) => all.filter(n => n.kind === "margin" && !n.off && n.t <= T && (n.until || n.t + DAY) > T && !stoodDown(n, all, T)).sort((a, b) => b.t - a.t)[0];

const LEVEL = ["Clear", "Probably routine", "Worth a look", "Serious", "Critical"];
const LINKS = { INTFR: "IFA cable to France", INTIFA2: "IFA2 cable to France", INTELEC: "ElecLink cable to France", INTNED: "BritNed cable to the Netherlands", INTNEM: "Nemo Link cable to Belgium", INTNSL: "North Sea Link cable to Norway", INTVKL: "Viking Link cable to Denmark", INTIRL: "Moyle cable to Northern Ireland", INTEW: "East West cable to Ireland", INTGRNL: "Greenlink cable to Ireland" };
const TRIP = { low: 49.7, high: 50.3, legalLow: 49.5, legalHigh: 50.5, spareLook: 6000, spareNow: 5000, lossLook: 500, lossNow: 1000, stop: 400, demand: 2000, sentShare: .3 };
function runChecks(s) {
  const T = s.t, out = [], none = v => v == null ? { value: s.mode === "replay" ? "Not in the replay" : "Not loaded yet", none: true } : {};
  const add = (id, name, rule, src, res) => out.push({ id, name, rule, src, level: 0, ...res });
  // How to check a flag: the exact text to search for in the raw data, and a link to just the rows behind it
  const raw = (path, q) => `${API}${path}?${q}&format=json`, gmt = t => hm(t) === iso(t).slice(11, 16) ? "" : " Times in the raw data are GMT, an hour behind UK clocks.";
  const thin = s.spare && s.spare.mw < TRIP.spareLook ? 1 : 0, cushion = " The spare supply forecast is already thin, so this counts for more.";
  const note = n => ({ find: `Search for "${iso(n.t)}" to read NESO's notice word for word.${gmt(n.t)}`, link: raw("/datasets/SYSWARN", `publishDateTimeFrom=${iso(n.t - MIN)}&publishDateTimeTo=${iso(n.t + MIN)}`) });
  // A cancellation clears earlier notices of the same kind
  const live = (kind, hours) => { const a = s.notices.filter(n => n.kind === kind && n.t <= T).sort((p, q) => q.t - p.t)[0]; return a && !a.off && T < (a.until || a.t + hours * HOUR) ? a : null; };

  // 1. Frequency: any reading outside the band, and louder if it lasts a minute
  const runs = []; let was = false;
  for (const p of s.freq) { const o = p.hz < TRIP.low || p.hz > TRIP.high; if (o) { const q = runs.at(-1); if (was) { q.to = p.t; if (Math.abs(p.hz - 50) > Math.abs(q.worst - 50)) { q.worst = p.hz; q.wt = p.t; } } else runs.push({ from: p.t, to: p.t, worst: p.hz, wt: p.t }); } was = o; }
  const near = runs.filter(q => q.to > T - 30 * MIN), hot = q => q.to - q.from >= MIN || q.worst < TRIP.legalLow || q.worst > TRIP.legalHigh, bad = near.findLast(hot) || near.at(-1), cur = s.freq.at(-1);
  add("freq", "Frequency", `Lights below ${TRIP.low} or above ${TRIP.high}. Serious if it lasts a minute. Critical beyond the legal limits of ${TRIP.legalLow} and ${TRIP.legalHigh}.`, ["freq", "Measured by NESO, through Elexon."], cur ? { value: `${cur.hz.toFixed(2)}Hz`, ...(bad && { level: bad.worst < TRIP.legalLow || bad.worst > TRIP.legalHigh ? 4 : hot(bad) ? 3 : 2, since: bad.from,
    head: `Frequency ${bad.worst < 50 ? "fell to" : "rose to"} ${((bad.worst < 50 ? Math.floor : Math.ceil)(+(bad.worst * 100).toFixed(1)) / 100).toFixed(2)}Hz`, say: (bad.worst < TRIP.legalLow || bad.worst > TRIP.legalHigh ? "That's beyond the legal limit. " : "") + (bad.worst < 50 ? "Demand got ahead of supply. A big power station or cable may have dropped out." : "Supply got ahead of demand. A big user or an export cable may have dropped out."), ask: "What dropped out, and what backup was used?", find: `Search for "${iso(bad.wt)}". The "frequency" beside it is ${bad.worst}.${gmt(bad.wt)}`, link: raw("/datasets/FREQ", `measurementDateTimeFrom=${iso(bad.from - MIN)}&measurementDateTimeTo=${iso(bad.to + MIN)}`) }) } : none());

  // 2. Emergency notices
  const ems = [live("demand", 6), live("order", 3), live("help", 3)].filter(Boolean).sort((a, b) => b.t - a.t), em = ems[0]; // newest first
  add("emergency", "Emergency notices", "Lights when NESO posts an emergency order (serious), or a call for help or a warning that power may be cut (critical).", ["notices", "Published by NESO, through Elexon."], { value: em ? `${ems.length} live` : "None live", ...(em && { level: Math.max(...ems.map(n => n.kind === "order" ? 3 : 4)), since: em.t, head: em.title, say: ems.length > 1 ? "Also live: " + ems.filter(n => n !== em).map(n => n.title.toLowerCase()).join(", ") + "." : em.plain, ask: "What was ordered, why, and are any customers at risk?", ...note(em) }) });

  // 3. Spare supply forecast
  const sp = s.spare;
  add("spare", "Spare supply forecast", `Lights under ${TRIP.spareLook / 1000}GW at any point in the next 24 hours. Serious under ${TRIP.spareNow / 1000}GW.`, ["spare", "Forecast by NESO, through Elexon."], sp ? { value: `${gw(sp.mw)} at ${hm(sp.t)}`, ...(sp.mw < TRIP.spareLook && { level: sp.mw < TRIP.spareNow ? 3 : 2, since: sp.pub, head: `Spare supply forecast down to ${gw(sp.mw)} at ${hm(sp.t)}`, say: "NESO's own forecast shows a thin cushion." + (s.mode === "replay" ? "" : " On 23 June 2026 this showed up well before any public notice."), ask: "What is it doing to raise the margin, and does it expect to issue a notice?", find: `The first row is NESO's latest forecast for ${hm(sp.t)}. Its "deratedMargin" is the spare supply, in MW.${gmt(sp.t)}`, link: raw("/forecast/system/loss-of-load", `from=${iso(sp.t)}&to=${iso(sp.t + 29 * MIN)}`) }) } : none(sp));

  // 4. Unplanned losses reported by the companies themselves
  const L = s.lost && s.lost.filter(q => q.mw >= TRIP.lossLook && q.start > T - 3 * HOUR && q.start <= T + 5 * MIN).sort((a, b) => b.start - a.start), sum = L ? L.reduce((a, q) => a + q.mw, 0) : 0;
  const pair = L && L.some((q, i) => L[i + 1] && q.start - L[i + 1].start < 30 * MIN);
  add("lost", "Unplanned losses", `Lights when a source of ${TRIP.lossLook}MW or more fails. Serious when losses in three hours add up to ${TRIP.lossNow.toLocaleString("en-GB")}MW. A level higher if the spare supply forecast is under ${TRIP.spareLook / 1000}GW.`, ["lost", "Reported by the owners, through Elexon."], L ? { value: L.length ? `${gw(sum)} lost` : "None that big", ...(L.length && { level: Math.min(4, (sum >= TRIP.lossNow ? 3 : 2) + thin), since: L[0].start, head: L.length > 1 ? `${L.length} sources lost, ${gw(sum)}` : `${station(L[0])} lost ${gw(sum)}`, say: `${L.slice(0, 4).map(q => { const n = station(q), why = reason(q.why); return `${L.length > 1 ? n + (n === q.unit ? ` (${q.fuel})` : "") + " lost " : n === q.unit ? `Type: ${q.fuel}. ` : ""}${gw(q.mw)}${q.cap > q.mw ? ` of ${gw(q.cap)}` : ""} at ${hm(q.start)}. ${why ? `The owner's reason: ${/[.!?]$/.test(why) ? why : why + "."}` : "The owner gave no reason."} ${q.back > T ? `Expected back ${ymd(q.back) === ymd(T) ? "today" : dm(q.back)}, ${hm(q.back)}.` : "No return time given."}${n === q.unit ? "" : ` Grid code ${q.unit}.`}`; }).join(" ")}${pair ? " Two going so close together is rare and harder to cover." : ""}${thin ? cushion : ""}`, ask: L.every(q => reason(q.why)) ? "How serious is the fault, and how is NESO covering the gap?" : "What failed, and how is NESO covering it?", find: `Search for ${L.slice(0, 2).map(q => `"${q.unit}"`).join(" and ")}. "unavailableCapacity" is the power lost, in MW.`, link: (l => l.length ? l : undefined)(L.slice(0, 2).filter(q => q.msg).map(q => raw("/remit", `messageId=${q.msg}`))) }) } : none(null));

  // 5. A cable or the nuclear fleet stops suddenly
  let ev = null; const H = s.hist || [];
  for (let j = 1; j < H.length; j++) for (const k of [...Object.keys(MAP.cables), "NUCLEAR"]) for (let i = j - 1; i >= 0 && H[j].t - H[i].t <= 15.5 * MIN; i--) {
    const a = H[i].v[k] || 0, b = H[j].v[k] || 0, drop = Math.abs(a) - Math.abs(b);
    if (drop >= TRIP.stop && (k === "NUCLEAR" || (Math.abs(b) < .25 * Math.abs(a) && a * b >= 0)) && H[j].t > T - HOUR) { if (!ev || ev.k !== k) ev = { k, a, b, t: H[j].t, ta: H[i].t }; break; } }
  const sw = ev && !thin && ev.k !== "NUCLEAR" && Math.ceil((ev.ta - 5 * MIN) / (30 * MIN)) * 30 * MIN <= ev.t, who = ev && (ev.k === "NUCLEAR" ? "Nuclear output" : `A cable to ${MAP.cables[ev.k].c.replace("Neth", "the Neth")}`);
  add("stop", "Sudden stops", `Lights when a cable, or nuclear output, drops by ${TRIP.stop}MW or more in 15 minutes. Probably routine if a cable drop starts as trades switch, on the hour or half hour.`, ["mix", "Measured by NESO, through Elexon."], H.length > 1 ? { value: ev ? (ev.k === "NUCLEAR" ? "Nuclear" : MAP.cables[ev.k].c) : "None this hour", ...(ev && { level: Math.min(4, (sw ? 1 : 2) + thin), since: ev.t, head: `${who} dropped from ${gw(ev.a)} to ${Math.abs(ev.b) < 1 ? "nothing" : gw(ev.b)}`, say: (sw ? "It started as cable trades switch, on the hour or half hour, so it's probably a planned change." : "This can be a fault or an emergency order. It can also be a planned change.") + (thin ? cushion : ""), ask: "Was this planned?", find: `${ev.k === "NUCLEAR" ? "Nuclear" : "The " + LINKS[ev.k]} is listed as "${ev.k}". Compare the rows published at "${iso(ev.ta)}" and "${iso(ev.t)}". "generation" is ${ev.k === "NUCLEAR" ? "output" : "the flow"} in MW${ev.k === "NUCLEAR" ? "" : ", and minus means power going out of Britain"}.${gmt(ev.t)}`, link: raw("/datasets/FUELINST", `publishDateTimeFrom=${iso(ev.ta - 30 * MIN)}&publishDateTimeTo=${iso(ev.t + 30 * MIN)}&fuelType=${ev.k}`) }) } : none(null));

  // 6. Other notices
  const o = [marginLive(s.notices, T), live("neighbour", 3), live("recall", 12), live("it", 6), live("other", 3)].filter(Boolean).sort((a, b) => b.t - a.t);
  add("notices", "Other notices", "Lights for a margin notice, equipment called back early, a system problem or anything unfamiliar.", ["notices", "Published by NESO, through Elexon."], { value: o.length ? `${o.length} live` : "None live", ...(o.length && { level: 2, since: o[0].t, head: o[0].title, say: o.length > 1 ? "Also live: " + o.slice(1).map(n => n.title.toLowerCase()).join(", ") + "." : o[0].plain || `NESO wants a thicker safety cushion${o[0].mw ? `, ${size(o[0].mw)}` : ""}. Common, and usually passes.`, ask: "What is behind it, and does NESO expect to withdraw it?", ...note(o[0]) }) });

  // 7. Demand against forecast
  const d = s.demand, miss = d ? d.actual - d.forecast : 0, big = Math.abs(miss) >= TRIP.demand;
  add("demand", "Demand surprise", `Lights when demand is ${TRIP.demand / 1000}GW or more off the day-ahead forecast.`, ["demand", "Worked out from NESO's figures, through Elexon."], d ? { value: `${gw(miss)} ${miss >= 0 ? "over" : "under"}`, ...(big && { level: 2, since: d.t, head: `Demand is ${gw(miss)} ${miss >= 0 ? "above" : "below"} forecast`, say: "A gap this size means the control room is working with a plan that no longer fits.", ask: "What is driving the gap?", find: `Search both for "${iso(d.t)}". In the first, "initialDemandOutturn" is actual demand. In the second, "demand" is the forecast from the day before. If it appears twice, use the row with the later "publishTime".${gmt(d.t)}`, link: [raw("/demand/outturn", `settlementDateFrom=${ymd(d.t)}&settlementDateTo=${ymd(d.t)}`), raw("/datasets/NDF", `publishDateTimeFrom=${iso(d.t - 25 * HOUR)}&publishDateTimeTo=${iso(d.t - 22 * HOUR)}`)] }) } : none(null));

  // 8. Control room instructions drying up
  const q = s.sent, dry = q && !q.late && q.before >= 100 && q.now < q.before * TRIP.sentShare;
  add("sent", "Control room instructions", `Lights if they fall below ${TRIP.sentShare * 100}% of the rate in the hour before. Always rated probably routine: it often happens on a calm grid.`, ["sent", "Counted from NESO's record, through Elexon."], q ? { value: q.late ? "Running late" : `${q.now} in half an hour`, ...(dry && { level: 1, since: q.t, head: `Control room instructions fell from ${q.before} to ${q.now} per half hour`, say: "This can happen on a calm grid. It can also mean the system that sends them has a problem.", ask: "Are its control room systems working normally?", find: "This one counts hundreds of rows, too many to check by eye. Treat it as a tip, and ask NESO." }) } : none(null));
  return out;
}

// Plain names for the big stations, from the Power Station Dictionary (github.com/OSUKED/Power-Station-Dictionary).
// Anything not listed keeps its grid code.
const PLANT = { PEHE: "Peterhead", PEMB: "Pembroke", STAY: "Staythorpe", WBURB: "West Burton B", DIDCB: "Didcot B", CDCL: "Cottam", CARR: "Carrington", CNQPS: "Connah's Quay", COSO: "Coryton", DAMC: "Damhead Creek", GRAI: "Grain", KEAD: "Keadby", LAGA: "Langage", LBAR: "Little Barford", MEDP: "Medway", MRWD: "Marchwood", ROCK: "Rocksavage", RYHPS: "Rye House", SCCL: "Saltend", SEAB: "Seabank", SHBA: "South Humber Bank", SHOS: "Shoreham", SPLN: "Spalding", SUTB: "Sutton Bridge", SVRP: "Severn Power", EECL: "Enfield", HUMR: "Immingham", GYAR: "Great Yarmouth",
  DRAXX: "Drax", LNMTH: "Lynemouth", HEYM: "Heysham", HRTL: "Hartlepool", TORN: "Torness", SIZB: "Sizewell B", DINO: "Dinorwig", FFES: "Ffestiniog", CRUA: "Cruachan", FOYE: "Foyers",
  BEATO: "Beatrice", DDGNO: "Dudgeon", EAAO: "East Anglia One", GAOFO: "Galloper", GANW: "Galloper", GRGBW: "Greater Gabbard", GYMRO: "Gwynt y Môr", GYMRW: "Gwynt y Môr", HMGTO: "Humber Gateway", HOWAO: "Hornsea 1", LARYO: "London Array", LARYW: "London Array", LNCSO: "Lincs", LNCSW: "Lincs", MOWEO: "Moray East", RCBKO: "Race Bank", RMPNO: "Rampion", SGRWO: "Seagreen", SHRSO: "Sheringham Shoal", SHRSW: "Sheringham Shoal", THNTO: "Thanet", THNTW: "Thanet", TKNEW: "Triton Knoll", TKNWW: "Triton Knoll", WDNSO: "West of Duddon Sands", WDNSW: "West of Duddon Sands", WLNYO: "Walney", WLNYW: "Walney", WHILW: "Whitelee", CLDCW: "Clyde", CLDNW: "Clyde", CLDSW: "Clyde" };
function station(q) {
  const code = q.unit.toUpperCase().replace(/^[A-Z]_+/, ""), n = PLANT[code.replace(/-.*$/, "")] || PLANT[code.replace(/[-\d].*$/, "")], f = (q.fuel || "").toLowerCase();
  if (!n) return q.unit;
  return n + (/wind/.test(f) ? " wind farm" : /gas/.test(f) ? " gas power station" : /nuclear/.test(f) ? " nuclear power station" : /biomass/.test(f) ? " biomass power station" : /hydro|pumped/.test(f) ? " hydro station" : "");
}
// The owner's own reason, tidied up. Free text from the outage report.
const reason = t => { t = String(t || "").replace(/\s+/g, " ").trim(); return /^(|n\/?a|none|unknown|other|not (known|applicable))\.?$/i.test(t) ? "" : t.slice(0, 120); };


export { MIN, HOUR, DAY, hm, dm, ymd, iso, gw, read, runChecks, TRIP, LEVEL };
