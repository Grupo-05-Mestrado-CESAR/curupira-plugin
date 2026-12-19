const D = __DATA__;
// Load ECharts once from the vault (hidden .curupira/lib folder)
if (!window.__curupiraEcharts) {
  const src = await app.vault.adapter.read(".curupira/lib/echarts.min.js");
  const m = { exports: {} };
  new Function("module", "exports", src)(m, m.exports);
  window.__curupiraEcharts = m.exports;
}
const echarts = window.__curupiraEcharts;
const dark = document.body.classList.contains("theme-dark");
const C = { done: "#22c55e", active: "#f59e0b", ready: "#3b82f6", todo: dark ? "#4b5563" : "#cbd5e1",
            scope: "#f97316", text: dark ? "#e5e7eb" : "#1f2937", muted: dark ? "#9ca3af" : "#6b7280",
            card: dark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.03)", border: dark ? "#374151" : "#e5e7eb" };

// ---------- status model ----------
const ORDER = ["scoping", "researching", "in-review", "discovered", "planning", "planned"];
const si = ORDER.indexOf(D.status);
const st = {
  arch: D.hasArch ? "done" : "active",
  rules: si >= 3 || si === -1 ? "done" : "active",
  plan: si === 4 ? "active" : (si >= 5 || si === -1 ? "done" : "todo"),
};
const doneSet = new Set(D.done);
const phaseState = {};
for (const p of D.phases) {
  if (doneSet.has(p.id)) phaseState[p.id] = "done";
  else if (st.plan === "done" && p.deps.every(d => doneSet.has(d))) phaseState[p.id] = "ready";
  else phaseState[p.id] = "todo";
}
const steps = [st.arch, st.rules, st.plan, ...D.phases.map(p => phaseState[p.id])];
const pct = Math.round(100 * steps.filter(s => s === "done").length / steps.length);
const phasesDone = D.phases.filter(p => phaseState[p.id] === "done").length;
const next = D.phases.filter(p => phaseState[p.id] === "ready").map(p => `${p.id} · ${p.name}`);

// ---------- layout helpers ----------
const root = dv.container.createEl("div");
root.style.cssText = "display:flex;flex-direction:column;gap:16px;";
const box = (h) => { const el = root.createEl("div"); el.style.cssText =
  `border:1px solid ${C.border};border-radius:12px;background:${C.card};padding:12px;` + (h ? `height:${h}px;` : ""); return el; };
const mount = (el, opt) => { const ch = echarts.init(el, dark ? "dark" : null);
  ch.setOption({ backgroundColor: "transparent", ...opt }); new ResizeObserver(() => ch.resize()).observe(el); return ch; };

// ---------- KPI cards ----------
const kpi = root.createEl("div");
kpi.style.cssText = "display:grid;grid-template-columns:repeat(4,1fr);gap:12px;";
const card = (label, value, sub, color) => { const c = kpi.createEl("div");
  c.style.cssText = `border:1px solid ${C.border};border-radius:12px;padding:14px;background:${C.card};border-top:4px solid ${color};`;
  c.createEl("div", { text: label }).style.cssText = `font-size:12px;color:${C.muted};text-transform:uppercase;letter-spacing:.05em;`;
  c.createEl("div", { text: value }).style.cssText = `font-size:28px;font-weight:700;color:${C.text};line-height:1.3;`;
  c.createEl("div", { text: sub }).style.cssText = `font-size:12px;color:${C.muted};`; };
card("Progresso", `${pct}%`, `${steps.filter(s => s === "done").length}/${steps.length} etapas`, C.done);
card("Fases do plano", `${phasesDone}/${D.phases.length}`, "concluídas", C.ready);
card("Status", D.status ?? "—", D.migration, C.active);
card("Módulos em escopo", `${D.inScope.length}/${D.modules.length}`, D.system ?? "", C.scope);
const bar = root.createEl("div");
bar.style.cssText = `height:10px;border-radius:999px;background:${C.todo};overflow:hidden;`;
bar.createEl("div").style.cssText = `height:100%;width:${pct}%;background:linear-gradient(90deg,${C.done},#16a34a);transition:width .6s;`;
if (next.length) root.createEl("div", { text: `▶ Próximo: ${next.join("  |  ")}` }).style.cssText =
  `font-size:13px;color:${C.ready};font-weight:600;`;

// ---------- pipeline (stages) ----------
const level = {};
const lv = (id) => level[id] ?? (level[id] = 1 + Math.max(0, ...D.phases.find(p => p.id === id).deps.map(lv)));
D.phases.forEach(p => lv(p.id));
const cols = {};
const place = (id, col) => (cols[col] = cols[col] || []).push(id);
place("arch", 0); place("rules", 0); place("plan", 1);
D.phases.forEach(p => place(p.id, 1 + level[p.id]));
const maxRows = Math.max(...Object.values(cols).map(c => c.length));
const nCols = Object.keys(cols).length;
const ICON = { done: "✓", active: "●", ready: "▶", todo: "○" };
const LBL = { done: "concluído", active: "em andamento", ready: "pronto p/ iniciar", todo: "pendente" };
// opaque tint (color mixed into the page background) so edges don't show through node labels
const BASE = dark ? [32, 33, 36] : [250, 250, 250];
const tint = (hex, a) => `rgb(${[1, 3, 5].map((i, k) => Math.round(parseInt(hex.slice(i, i + 2), 16) * a + BASE[k] * (1 - a))).join(",")})`;
const stateOf = { arch: st.arch, rules: st.rules, plan: st.plan, ...phaseState };
const steps3 = [
  { id: "arch", name: "Arquitetura", stage: "Etapa 1 · Discovery" },
  { id: "rules", name: "Regras de negócio", stage: "Etapa 1 · Discovery" },
  { id: "plan", name: "Plano", stage: "Etapa 2 · Planning" },
  ...D.phases.map(p => ({ id: p.id, name: `${p.id} · ${p.name}`, stage: "Etapa 3 · Execução" })),
];
const pEdges = [["arch", "plan"], ["rules", "plan"],
  ...D.phases.flatMap(p => p.deps.length ? p.deps.map(d => [d, p.id]) : [["plan", p.id]])]
  .map(([a, b]) => ({ source: a, target: b, lineStyle: { color: stateOf[a] === "done" ? C.done : C.todo,
    width: 2, opacity: 0.8, type: stateOf[b] === "todo" ? "dashed" : "solid", curveness: 0.12 } }));
const NODE_H = 42, ROW = 60, GAP = 28;
// Node width follows the panel width, so the pipeline never overlaps in narrow panes (re-run on resize)
const pipeOption = (W) => {
  const nodeW = Math.max(110, Math.min(190, (W - 40 - GAP * (nCols - 1)) / nCols));
  const colW = nodeW + GAP;
  const pos = {};
  Object.entries(cols).forEach(([col, ids]) => ids.forEach((id, i) => pos[id] = [Number(col) * colW, (i - (ids.length - 1) / 2) * ROW]));
  const data = steps3.map(n => { const s = stateOf[n.id]; return {
    id: n.id, name: n.name, x: pos[n.id][0], y: pos[n.id][1], symbol: "roundRect", symbolSize: [nodeW, NODE_H],
    itemStyle: { color: s === "todo" ? tint("#808080", 0.05) : tint(C[s], dark ? 0.22 : 0.14), borderColor: C[s], borderWidth: s === "todo" ? 1 : 2,
      borderType: s === "todo" ? "dashed" : "solid" },
    label: { show: true, width: nodeW - 16, overflow: "break", lineHeight: 14, formatter: `{i|${ICON[s]}} {a|${n.name}}`, rich: {
      i: { color: s === "todo" ? C.muted : C[s], fontWeight: 700, fontSize: 12 },
      a: { color: C.text, fontWeight: 600, fontSize: 11 } } },
    tooltip: { formatter: `<b>${n.name}</b><br/>${n.stage}<br/>${LBL[s]}` } }; });
  return { series: [{ data, left: "center", top: 52 + NODE_H / 2, width: (nCols - 1) * colW, height: Math.max(1, (maxRows - 1) * ROW) }] };
};
const pipeEl = box(Math.max(1, (maxRows - 1) * ROW) + NODE_H + 80);
const pipe = echarts.init(pipeEl, dark ? "dark" : null);
// explicit width/height = data span keeps scale 1:1 (left/right/top/bottom stretches the axes independently)
pipe.setOption({ backgroundColor: "transparent", tooltip: {}, animationDurationUpdate: 400,
  title: { text: "Status da migração", left: 4, top: 0, textStyle: { fontSize: 14, fontWeight: 600, color: C.text } },
  series: [{ type: "graph", layout: "none", roam: true, nodeScaleRatio: 0, links: pEdges,
    emphasis: { focus: "adjacency" } }] });
pipe.setOption(pipeOption(pipeEl.clientWidth));
new ResizeObserver(() => { pipe.setOption(pipeOption(pipeEl.clientWidth)); pipe.resize(); }).observe(pipeEl);

// ---------- architecture graph ----------
if (!D.hasArch) { root.createEl("p", { text: "No architecture map yet" }); return; }
const ids = new Set(D.modules.map(m => m.id));
const deps = Object.fromEntries(D.modules.map(m => [m.id, m.deps.filter(d => ids.has(d))]));
const usedBy = {}; D.modules.forEach(m => deps[m.id].forEach(d => (usedBy[d] = usedBy[d] || []).push(m.id)));
const depth = {}; // layer = longest path to a module with no deps (0 = base)
const dp = (id, seen = new Set()) => depth[id] ?? (seen.has(id) ? 0 :
  (seen.add(id), depth[id] = deps[id].length ? 1 + Math.max(...deps[id].map(d => dp(d, seen))) : 0));
D.modules.forEach(m => dp(m.id));
const maxD = Math.max(...Object.values(depth));
const layerName = (d) => d === 0 ? "Base (dados/integrações)" : d === maxD ? "Entrada (UI/API)" : `Camada ${d}`;
const cats = [...new Set(Object.values(depth))].sort((a, b) => a - b);
const palette = ["#64748b", "#0ea5e9", "#8b5cf6", "#14b8a6", "#ec4899", "#eab308", "#6366f1"];
const scope = new Set(D.inScope);
const near = new Set(D.inScope.flatMap(id => [id, ...(deps[id] || []), ...(usedBy[id] || [])]));
const aNodes = (only) => D.modules.filter(m => !only || near.has(m.id)).map(m => {
  const deg = deps[m.id].length + (usedBy[m.id]?.length || 0), inS = scope.has(m.id);
  return { id: m.id, name: m.id, category: cats.indexOf(depth[m.id]),
    symbolSize: inS ? 34 + deg * 1.5 : 12 + deg * 2,
    itemStyle: inS ? { borderColor: C.scope, borderWidth: 4, shadowBlur: 18, shadowColor: C.scope } : {},
    label: { show: inS || deg >= 6 || only, fontWeight: inS ? 700 : 400, fontSize: inS ? 13 : 10, color: C.text },
    tooltip: { formatter: `<b>${m.id}</b>${inS ? " <span style='color:" + C.scope + "'>● em escopo</span>" : ""}` +
      `<br/>${layerName(depth[m.id])}<br/>depende de: ${deps[m.id].length}<br/>usado por: ${usedBy[m.id]?.length || 0}` } };
});
const aEdges = (only) => D.modules.flatMap(m => deps[m.id].filter(d => !only || (near.has(m.id) && near.has(d)))
  .map(d => ({ source: m.id, target: d, lineStyle: scope.has(m.id) || scope.has(d)
    ? { color: C.scope, width: 2, opacity: 0.9 } : { opacity: 0.25 } })));
const toolbar = root.createEl("div");
toolbar.style.cssText = "display:flex;gap:8px;align-items:center;margin-bottom:-8px;";
toolbar.createEl("span", { text: "Arquitetura:" }).style.cssText = `font-weight:600;color:${C.text};`;
const archEl = box(680);
const arch = mount(archEl, {
  title: { text: `Arquitetura · ${D.system} (${D.modules.length} módulos)`, subtext: "arraste, dê zoom, passe o mouse para ver dependências",
    left: 8, top: 4, textStyle: { fontSize: 15, color: C.text } },
  tooltip: {}, toolbox: { right: 12, feature: { restore: {}, saveAsImage: { title: "png" } } },
  legend: { data: cats.map(layerName), bottom: 4, textStyle: { color: C.text } },
  series: [{ type: "graph", layout: "force", roam: true, draggable: true, top: 60, bottom: 40,
    categories: cats.map((d, i) => ({ name: layerName(d), itemStyle: { color: palette[i % palette.length] } })),
    data: aNodes(false), links: aEdges(false), edgeSymbol: ["none", "arrow"], edgeSymbolSize: 6,
    force: { repulsion: 260, edgeLength: [60, 140], gravity: 0.08, friction: 0.15 },
    emphasis: { focus: "adjacency", lineStyle: { width: 3, opacity: 1 }, label: { show: true } },
    lineStyle: { curveness: 0.1 }, labelLayout: { hideOverlap: true } }],
});
for (const [label, only] of [["Tudo", false], ["Escopo + vizinhos", true]]) {
  const b = toolbar.createEl("button", { text: label });
  b.onclick = () => arch.setOption({ series: [{ data: aNodes(only), links: aEdges(only) }] });
}
root.createEl("div", { text: `Gerado em ${D.generated} · curupira generate-dashboard` }).style.cssText =
  `font-size:11px;color:${C.muted};text-align:right;`;
