"use strict";
// Your bill. A daily job in this repo (tools/bills.py) collects Ofgem's figures; bills.json here is a saved copy in case that can't be reached.
const BILL = { d: null, i: 0, saved: false }, pounds2 = v => (v < 0 ? "−" : "") + "£" + Math.abs(v).toFixed(2), noon = s => Date.parse(s + "T12:00:00Z"), longDay = s => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }).format(noon(s)), withYear = s => longDay(s) + " " + s.slice(0, 4);
const LINES = [
  ["power", "Buying the power", `What your supplier pays for the electricity itself. <a href="${HOME ? "#price" : "../market/"}">See today's price</a>`],
  ["wires", "Pylons and local cables", `Building and looking after them. <a href="${HOME ? "#lines" : "../map/"}">See the network</a>`],
  ["supplier", "Running your supplier", "Bills, call centres, smart meters and industry fees."],
  ["policy", "Government schemes", "Support for older green power, and help for poorer homes."],
  ["ready", "Keeping plants on standby", "Paying power stations and others to be there when it's tight. It's called the Capacity Market."],
  ["balancing", "Balancing the grid", `Paying plants to turn up and down, and other work to keep it steady. The wind farm payments you hear about are part of this. <a href="${HOME ? "" : "../market/"}#pay">Who's being paid now</a>`],
  ["debt", "Other people's unpaid bills", "And the cost of chasing them."],
  ["profit", "Your supplier's profit", "What the cap allows, before tax and interest. Real profits can be higher or lower."],
  ["other", "A margin for surprises", "Plus a small sum that evens out standing charges between ways of paying."],
  ["vat", "VAT", ""]];
const partsOf = p => { const q = { ...p.parts, total: p.total }; q.wires = p.parts.network - (p.balancing || 0); if (p.balancing) q.balancing = p.balancing; return q; };
const today0 = () => ymd(Date.now());
function bill() {
  const d = BILL.d; if (!d) return; const T = today0(), P = d.periods, i = BILL.i, p = P[i], q = partsOf(p), old = P.at(-1).to < T, m = k => q[k] / 12;
  $("bOld").hidden = !old; if (old) say("bOld", `These prices ran out on ${withYear(P.at(-1).to)}. Grid Canary hasn't been able to read the new ones yet, so check Ofgem's site.`);
  put("bPick", P.map((r, n) => ({ r, n })).filter(({ r }) => r.to >= T || old).map(({ r, n }) => `<button class="ghost" type="button" data-n="${n}" aria-pressed="${n === i}">${r.from > T ? "From " + longDay(r.from) : old ? "Last known" : "Now, until " + longDay(r.to)}</button>`).join(""));
  for (const b of $("bPick").children) b.setAttribute("aria-pressed", +b.dataset.n === i);
  const cur = P.find(r => r.from <= T && r.to >= T), diff = cur && cur !== p ? (p.total - cur.total) / 12 : 0;
  say("bTot", pounds2(p.total / 12)); say("bUse", `For a typical home using ${Math.round(p.kwh / 12)} units (kWh) a month, on a standard tariff, paying by Direct Debit. That's ${p.unit}p a unit, plus ${p.day}p a day. Averaged over a year, so a winter month costs more. Gas is extra.${Math.abs(diff) > .01 ? ` It's ${pounds2(Math.abs(diff))} a month ${diff > 0 ? "more" : "less"} than now.` : ""}`);
  const rows = LINES.filter(([k]) => Math.abs(q[k] || 0) >= .005), top = Math.max(...rows.map(([k]) => q[k]));
  put("bParts", rows.sort((a, b) => q[b[0]] - q[a[0]]).map(([k, n, why]) => `<li><span class="t">${n}</span><b>${pounds2(m(k))}</b><div class="slot"><i style="width:${(Math.max(0, q[k]) / top * 100).toFixed(1)}%"></i></div>${why ? `<p class="why">${why}</p>` : ""}</li>`).join(""));
  say("bNote", `${p.parts.vat < .01 ? "There's no VAT on electricity in this period. " : ""}${p.balancing ? "" : "Ofgem hasn't split out the cost of balancing yet, so it's inside the pylons and cables line. "}Fixed deals and other tariffs will differ.`);
  for (const b of document.querySelectorAll("[data-m]")) b.textContent = b.dataset.m === "balancing" && !p.balancing ? "part of that" : pounds2(b.dataset.m.split(",").reduce((a, k) => a + (q[k] || 0), 0) / 12);
  const S = d.src, got = BILL.saved ? `Saved copy from ${dm(d.made)}.` : `Last checked ${dm(d.made)}, ${hm(d.made)}.`;
  put("s-bill", `<b>Published</b>By Ofgem: the price cap for ${longDay(p.from)} to ${withYear(p.to)}. Grid Canary divides the yearly figures by 12. New prices every three months. ${got} <a href="${esc(S.annex9)}">Costs, line by line (spreadsheet, tab 1c)</a>, <a href="${esc(S.rates)}">unit rates</a>${S.annex3 ? `, <a href="${esc(S.annex3)}">balancing (spreadsheet, tab 2c, averaged over 14 areas)</a>` : ""}.`);
  const sh = d.shares; if (sh) {
    const own = { "E.ON": "Owns OVO since October 2026" }, t = sh.rows[0][1], q4 = sh.when.replace(/^(\d+) Q(\d)$/, (_, y, n) => `${["January to March", "April to June", "July to September", "October to December"][n - 1]} ${y}`), small = r => /^small/i.test(r[0]);
    put("bShare", sh.rows.slice().sort((a, b) => small(a) - small(b) || b[1] - a[1]).map(([n, v]) => `<li><span>${esc(small([n]) ? "All smaller suppliers" : n === "Scottish Power" ? "ScottishPower" : n)}</span><b>${v}%</b><div class="slot"><i style="width:${(v / t * 100).toFixed(1)}%"></i></div></li>`).join(""));
    const g = n => sh.rows.find(r => r[0] === n)?.[1], both = g("E.ON") && g("OVO") ? g("E.ON") + g("OVO") : 0;
    say("bShareN", `Share of homes' electricity accounts, ${q4}.${both ? ` E.ON now owns OVO, so together they'd be about ${Math.round(both)}%.` : ""}`);
    put("s-share", `<b>Published</b>Supplier shares by Ofgem, every three months, a few months behind. ${got} <a href="${esc(S.shares)}">Ofgem's chart</a>.`);
  } else say("bShareN", "Supplier shares aren't loading right now.");
}
// The live market price beside what's built into the bill
window.extra = s => {
  bill(); const d = BILL.d, T = today0(), p = d?.periods.find(r => r.from <= T && r.to >= T), t = Object.keys(PRI.cost).map(Number).filter(t => t + HALF <= Date.now()).sort((a, b) => b - a)[0];
  if (p && t) say("bNow", `Your bill has about ${(p.parts.power / p.kwh * 100).toFixed(1)}p a unit built in for buying power. From ${halfOf(t)}, it was trading at ${pence(PRI.cost[t])}.`);
  put("s-now", plateText(s, "price", "Measured", "Today's price: trades on the power exchanges, through Elexon.", "Every half hour.") + `<br><b>Worked out</b>Ofgem's yearly allowance for buying power, divided by the units used.`);
};
async function loadBill() {
  let d = null; try { d = await other("https://raw.githubusercontent.com/padtrk/GridWatch/bills/bills.json"); } catch (e) { console.warn("bills", e.message); }
  if (!d?.periods?.length) { d = await other(ROOT + "bill/bills.json"); BILL.saved = true; }
  BILL.d = d; const T = today0(), i = d.periods.findIndex(p => p.from <= T && p.to >= T); BILL.i = i < 0 ? d.periods.length - 1 : i; window.extra(now);
}
$("bPick").onclick = e => { const b = e.target.closest("button[data-n]"); if (b) { BILL.i = +b.dataset.n; bill(); } };
loadBill().catch(e => { console.warn("bills", e.message); say("bUse", "The bill figures aren't loading right now. Please try again later."); });
