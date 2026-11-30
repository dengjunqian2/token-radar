
const fmt$ = (x) => x >= 1e9 ? "$" + (x/1e9).toFixed(2) + "B" : x >= 1e6 ? "$" + (x/1e6).toFixed(1) + "M" : x >= 1e3 ? "$" + (x/1e3).toFixed(1) + "K" : "$" + Math.round(x);
const esc = (s) => String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
function render(){
  const q = document.getElementById("q").value.toLowerCase();
  const cat = document.getElementById("cat").value;
  const chain = document.getElementById("chain").value;
  const verdict = document.getElementById("verdict").value;
  const minodds = parseFloat(document.getElementById("minodds").value);
  const sort = document.getElementById("sort").value;
  let list = ROWS.filter(r =>
    (!q || r.name.toLowerCase().includes(q) || r.slug.includes(q)) &&
    (!cat || r.category === cat) &&
    (!chain || r.chains.includes(chain)) &&
    (!verdict || r.farmVerdict === verdict) &&
    r.launchOdds >= minodds);
  const key = {expected:"expectedValueUsd",implied:"impliedValueUsd",tvl:"tvlUsd",odds:"launchOdds"}[sort];
  list = list.slice().sort((a,b)=>b[key]-a[key]);
  document.getElementById("count").textContent = list.length + " of " + ROWS.length + " protocols shown";
  document.getElementById("rows").innerHTML = list.map(r =>
    "<tr data-slug="" + esc(r.slug) + ""><td>" + r.rank + "</td><td><b>" + esc(r.name) + "</b></td><td>" + esc(r.category) + "</td><td>" + esc(r.chains.slice(0,3).join(", ")) + "</td><td class="num">" + fmt$(r.tvlUsd) + "</td><td class="num">" + fmt$(r.impliedValueUsd) + "</td><td><span class="oddsbar"><i style="width:" + Math.round(r.launchOdds*100) + "%"></i></span>" + Math.round(r.launchOdds*100) + "%</td><td class="num">" + fmt$(r.expectedValueUsd) + "</td><td><span class="badge " + r.farmVerdict.toLowerCase() + "">" + r.farmVerdict + "</span></td></tr>").join("");
  document.querySelectorAll("#rows tr").forEach(tr => tr.addEventListener("click", () => showDetail(tr.getAttribute("data-slug"))));
}
function showDetail(slug){
  const r = ROWS.find(x => x.slug === slug);
  if(!r) return;
  const d = document.getElementById("detail");
  d.style.display = "block";
  d.innerHTML = "<h2>#" + r.rank + " " + esc(r.name) + "</h2>" +
    "<p class="muted">" + esc(r.category) + " &middot; " + esc(r.chains.join(", ")) + " &middot; " + (r.ageDays===null?"age unknown":r.ageDays+" days listed") + " &middot; " + (r.audits===null?"audits unknown":r.audits+" audits") + "</p>" +
    "<div class="kv">" +
    "<div><b>" + fmt$(r.tvlUsd) + "</b><span>TVL" + (r.tvl7dChangePct===null?"":" (" + (r.tvl7dChangePct>=0?"+":"") + r.tvl7dChangePct.toFixed(1) + "% / 7d)") + "</span></div>" +
    "<div><b>" + fmt$(r.impliedValueUsd) + "</b><span>implied value</span></div>" +
    "<div><b>" + Math.round(r.launchOdds*100) + "%</b><span>launch odds</span></div>" +
    "<div><b>" + fmt$(r.expectedValueUsd) + "</b><span>expected value</span></div>" +
    "<div><b>$" + Math.round(r.minCapitalUsd) + "</b><span>minimum capital</span></div>" +
    "<div><b>$" + Math.round(r.estCostUsd) + "</b><span>estimated gas to run the plan</span></div>" +
    "</div>" +
    "<p><span class="badge " + r.farmVerdict.toLowerCase() + "">" + r.farmVerdict + "</span> " + esc(r.verdictReason) + "</p>" +
    "<h3>Farm plan</h3><ol>" + r.farmPlan.map(s => "<li>" + esc(s) + "</li>").join("") + "</ol>" +
    "<h3>Risks</h3><ul>" + r.risks.map(s => "<li>" + esc(s) + "</li>").join("") + "</ul>";
  d.scrollIntoView({behavior:"smooth", block:"start"});
}
["q","cat","chain","verdict","minodds","sort"].forEach(id => document.getElementById(id).addEventListener("input", render));
render();
const m = location.hash.match(/#detail-(.+)$/);
if(m) showDetail(decodeURIComponent(m[1]));
