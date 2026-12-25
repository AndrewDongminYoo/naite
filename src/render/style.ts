import { theme } from "./svg.ts";

const GRAIN =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .36 0 0 0 0 .28 0 0 0 0 .2 0 0 0 .09 0'/></filter><rect width='100%25' height='100%25' filter='url(%23n)'/></svg>\")";

export const STYLE = `
:root{
  --paper:${theme.paper};--paper-deep:${theme.paperDeep};--ink:${theme.ink};--ink-2:${theme.inkSoft};--ink-3:${theme.inkFaint};
  --line:${theme.line};--seal:${theme.seal};--hot:#d98a6c;
  --serif:"Iowan Old Style","New York","Palatino Linotype",AppleMyungjo,"Nanum Myeongjo","Noto Serif KR",serif;
  --sans:"Pretendard","Pretendard Variable",-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif;
  --mono:"SF Mono","JetBrains Mono",ui-monospace,Menlo,Consolas,monospace;
}
*{box-sizing:border-box}
html{background-color:var(--paper);background-image:${GRAIN};-webkit-text-size-adjust:100%}
body{margin:0;color:var(--ink);font-family:var(--sans);font-size:16px;line-height:1.7;-webkit-font-smoothing:antialiased;word-break:keep-all;overflow-wrap:anywhere}
main{max-width:1240px;margin:0 auto;padding:0 36px 120px}
svg{display:block;width:100%;height:auto;overflow:visible}
p{margin:0}

.cover{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,7fr);gap:24px 40px;align-items:center;min-height:min(100vh,1040px);padding:40px 0 16px}
.kicker{display:flex;align-items:center;gap:14px;font-size:13px;font-weight:600;letter-spacing:.18em;color:var(--ink-2)}
.seal{width:44px;height:44px;flex:none}
h1{font-family:var(--serif);font-weight:400;font-size:clamp(44px,5.2vw,74px);line-height:1.14;letter-spacing:-.045em;margin:22px 0 8px}
.byline{font-size:17px;color:var(--ink-2)}
.lead{font-size:19px;line-height:1.75;margin-top:28px;max-width:26em}
.how{margin-top:32px;font-size:12px;font-weight:600;letter-spacing:.14em;color:var(--ink-3)}
.legend{list-style:none;padding:0;margin:10px 0 0;border-top:1px solid var(--line)}
.legend li{display:grid;grid-template-columns:26px 1fr;gap:12px;align-items:start;padding:11px 0;border-bottom:1px solid var(--line);font-size:14.5px;line-height:1.6;color:var(--ink-2)}
.legend svg{width:22px;height:22px;margin-top:1px}
.finding{font-family:var(--serif);font-size:20px;line-height:1.7;letter-spacing:-.03em;margin-top:26px;max-width:24em}
.actions{display:flex;flex-wrap:wrap;gap:8px 20px;margin-top:22px;font-size:13.5px}
.actions button,.actions a{font:inherit;color:var(--ink-2);background:none;border:0;border-bottom:1px solid var(--ink-3);padding:0 0 1px;cursor:pointer;text-decoration:none}
.actions button:hover,.actions a:hover{color:var(--ink);border-color:var(--ink)}
.ring-wrap{min-width:0}
.ring-key{display:flex;justify-content:center;align-items:center;gap:10px;margin-top:-10px;font-size:13.5px;font-weight:600;color:var(--ink)}
.ring-key i{width:26px;height:4px;border-radius:2px;background:var(--seal)}
.grow-caption{min-height:1.6em;margin-top:4px;text-align:center;font-family:var(--mono);font-size:12.5px;letter-spacing:.02em;color:var(--ink-3);font-variant-numeric:tabular-nums}
.dial-label{font-size:21px!important}

.core{margin-top:8px}
.scroll-x{overflow-x:auto}
.fig h3,.core h3{font-size:13px;font-weight:600;letter-spacing:.05em;color:var(--ink-2);margin:0 0 14px}
.fig-note{font-size:13px;line-height:1.65;color:var(--ink-3);margin-top:10px;max-width:60em}
.core-label{font:500 12px var(--sans);fill:var(--ink-3)}

.tiles{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:0 20px;border-top:1px solid var(--ink);margin-top:44px}
.tile{padding:16px 0 0}
.tile-num{font-family:var(--serif);font-size:clamp(30px,3.5vw,46px);line-height:1.15;font-variant-numeric:tabular-nums lining-nums;white-space:nowrap}
.tile-num.long{font-size:clamp(20px,2.2vw,30px);line-height:1.75}
.tile-num small{font-family:var(--sans);font-size:.38em;font-weight:500;color:var(--ink-2);margin-left:3px}
.tile-label{font-size:13px;font-weight:600;color:var(--ink-2);margin-top:4px}
.tile-note{font-size:12.5px;color:var(--ink-3)}

.sec{padding-top:96px}
.sec-head{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:16px 52px;align-items:end;border-top:1px solid var(--ink);padding-top:16px;margin-bottom:44px}
.sec-no{font-family:var(--mono);font-size:12px;letter-spacing:.12em;color:var(--ink-3)}
h2{font-family:var(--serif);font-weight:400;font-size:clamp(30px,3.4vw,42px);line-height:1.2;letter-spacing:-.04em;margin:4px 0 0}
.sec-lead{font-size:16.5px;line-height:1.75;color:var(--ink-2);max-width:36em}
.grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:44px 52px}
.fig{min-width:0;margin:0}
.fig + .fig.wide,.grid2 + .fig,.fig.wide + .grid2,.grid2 + .grid2{margin-top:48px}
.chronicle a{color:inherit;text-decoration:none;border-bottom:1px solid var(--line)}
.chronicle a:hover{color:var(--seal)}

.chart-axis{font:500 15px var(--sans);fill:var(--ink-3)}
.chart-value{font:600 16px var(--sans);fill:var(--ink)}
.cal .chart-axis{font-size:12px}
.hit{fill:transparent}
.hit:hover{fill:rgba(43,37,33,.06)}
.chart rect[data-tip]:not(.hit):hover{stroke:var(--ink);stroke-width:1.2}
.heat-legend{display:flex;align-items:center;gap:4px;margin-top:12px;font-size:12px;color:var(--ink-3)}
.heat-legend span:first-child{margin-right:4px}
.heat-legend span:last-child{margin-left:4px}
.swatch{width:13px;height:13px;border-radius:2.5px;display:inline-block}
.series-legend{display:flex;gap:18px;font-size:13px;color:var(--ink-2);margin-bottom:8px}
.series-legend i{display:inline-block;width:11px;height:11px;border-radius:2.5px;margin-right:7px;vertical-align:-1px}

.shapes{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:20px 8px}
.shape-month{font:600 13px var(--sans);fill:var(--ink)}
.shape-note{font:500 11.5px var(--sans);fill:var(--ink-3)}

.ring{transition:fill .12s}
.ring.is-hot,.core-cell.is-hot{fill:var(--hot)}
.grow .ring{animation:ring-in .55s ease-out both;animation-delay:calc(var(--i)*28ms)}
.grow .bark,.grow .core-line{animation:ring-in .6s ease-out both;animation-delay:1.6s}
@keyframes ring-in{from{opacity:0}to{opacity:1}}

.forest{display:flex;flex-wrap:wrap;align-items:flex-end;gap:34px 18px}
.tree{flex:0 0 auto;margin:0;text-align:center}
.tree svg{width:auto;margin:0 auto}
.tree figcaption{display:flex;flex-direction:column;gap:1px;margin-top:8px;min-height:5.6em;font-size:12px;line-height:1.45}
.tree-name{font-family:var(--mono);font-size:11.5px;overflow-wrap:anywhere}
.tree-count{font-variant-numeric:tabular-nums;color:var(--ink-2)}
.tree-origin{color:var(--ink-3);font-size:11.5px}
.tree:hover .tree-name{color:var(--seal)}
.records{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:20px 24px;margin-top:44px}
.record{border-top:1px solid var(--line);padding-top:12px;min-width:0}
.record h3{font-size:12.5px;font-weight:600;letter-spacing:.04em;color:var(--ink-2);margin:0 0 6px}
.record-name{display:block;font-family:var(--mono);font-size:13px;color:var(--ink);text-decoration:none;overflow-wrap:anywhere}
a.record-name:hover{color:var(--seal)}
.record-note{font-size:12.5px;color:var(--ink-3)}
.tree-link{color:inherit;text-decoration:none;border-radius:8px}
.tree-link:focus-visible{outline:2px solid var(--seal);outline-offset:4px}
.moon{display:inline-block;width:9px;height:9px;margin-left:4px;vertical-align:-1px;color:var(--ink-2)}
.back{display:inline-block;margin-bottom:22px;font-size:13.5px;color:var(--ink-2);text-decoration:none;border-bottom:1px solid var(--ink-3)}
.back:hover{color:var(--ink);border-color:var(--ink)}
h1.tree-title{font-size:clamp(30px,3.4vw,48px);line-height:1.2;letter-spacing:-.02em;overflow-wrap:anywhere}
.tree-nav{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;margin-top:96px;border-top:1px solid var(--ink);padding-top:16px;font-size:14px}
.tree-nav a{color:var(--ink);text-decoration:none;overflow-wrap:anywhere}
.tree-nav a:hover{color:var(--seal)}
.tree-nav small{display:block;font-size:12px;color:var(--ink-3)}
.tree-nav .mid{text-align:center}
.tree-nav .end{text-align:right}
td a{color:inherit;text-decoration:none;border-bottom:1px solid var(--line)}

.bars{display:grid;grid-template-columns:minmax(72px,max-content) minmax(0,1fr) max-content;gap:10px 14px;align-items:center;font-size:13.5px}
.bar-row{display:contents}
.bar-label{font-family:var(--mono);font-size:12.5px;white-space:nowrap;max-width:230px;overflow:hidden;text-overflow:ellipsis}
.bar-track{height:10px}
.bar-fill{display:block;height:100%;min-width:2px;border-radius:0 3px 3px 0}
.bar-value{text-align:right;font-variant-numeric:tabular-nums;color:var(--ink-2)}
.bar-row:hover .bar-label{color:var(--seal)}

.chips{display:flex;flex-wrap:wrap;gap:8px}
.chip{border:1px solid var(--line);border-radius:999px;padding:3px 12px;font-size:13px;white-space:nowrap}
.chip b{font-weight:600;margin-left:7px;color:var(--ink-2);font-variant-numeric:tabular-nums}
.chip.mono{font-family:var(--mono);font-size:12px}

.notes{display:grid;grid-template-columns:minmax(0,1fr);gap:26px;align-content:start}
.note{border-top:1px solid var(--line);padding-top:12px}
.note h3{font-size:13px;font-weight:600;letter-spacing:.05em;color:var(--ink-2);margin:0 0 6px}
.note p{font-size:15px}
.note ul{list-style:none;margin:8px 0 0;padding:0;font-family:var(--mono);font-size:12px;line-height:1.7;color:var(--ink-2)}
.note li{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.prose{font-size:15.5px;color:var(--ink-2);max-width:44em;margin-top:28px}
.prose p + p{margin-top:6px}

details{margin-top:36px;font-size:13px}
summary{cursor:pointer;color:var(--ink-2);width:max-content;border-bottom:1px solid var(--ink-3)}
table{border-collapse:collapse;width:100%;margin-top:14px;font-size:12.5px;font-variant-numeric:tabular-nums}
th,td{text-align:right;padding:5px 10px;border-bottom:1px solid var(--line);white-space:nowrap}
th:first-child,td:first-child{text-align:left;font-family:var(--mono)}
th{font-weight:600;color:var(--ink-2)}
.table-scroll{overflow-x:auto}
.chronicle{margin-top:0;font-size:13.5px}
.chronicle th,.chronicle td{text-align:left;white-space:normal;vertical-align:top;padding:9px 18px 9px 0}
.chronicle th:first-child,.chronicle td:first-child{font-family:var(--sans);font-weight:600;white-space:nowrap}
.chronicle td:nth-child(2){font-variant-numeric:tabular-nums;white-space:nowrap}
.chronicle td:nth-child(3),.chronicle td:nth-child(4){font-family:var(--mono);font-size:12px;line-height:1.75;color:var(--ink-2)}
.chronicle td b{font-weight:500;color:var(--ink-3);margin:0 10px 0 5px;font-variant-numeric:tabular-nums}
.chronicle .pair{white-space:nowrap}

.letter{max-width:640px;margin:0 auto;font-family:var(--serif);font-size:19px;line-height:1.95;letter-spacing:-.03em}
.letter p + p{margin-top:1.25em}
.letter .sig{text-align:right;margin-top:2.2em;color:var(--ink-2)}

.colophon{margin-top:110px;border-top:1px solid var(--line);padding-top:20px;font-size:12.5px;line-height:1.75;color:var(--ink-3)}
.colophon h2{font-family:var(--sans);font-size:12px;font-weight:600;letter-spacing:.14em;color:var(--ink-2);margin:0 0 8px}
.colophon ul{margin:6px 0 0;padding-left:18px}

#tip{position:fixed;z-index:10;left:0;top:0;pointer-events:none;max-width:340px;background:#fffaf0;color:var(--ink);border:1px solid var(--line);border-radius:6px;padding:8px 11px;font-size:12.5px;line-height:1.55;box-shadow:0 8px 28px rgba(61,44,34,.16)}
#tip[hidden]{display:none}
.tip-head{font-weight:600}

@media (max-width:920px){
  main{padding:0 20px 80px}
  .cover{grid-template-columns:minmax(0,1fr);min-height:0;padding-top:36px}
  .ring-wrap{order:-1}
  .sec-head,.grid2{grid-template-columns:minmax(0,1fr)}
  .scroll-x>svg{min-width:760px}
  .tiles{grid-template-columns:repeat(3,minmax(0,1fr));row-gap:14px}
  .shapes{grid-template-columns:repeat(4,minmax(0,1fr))}
  .records{grid-template-columns:repeat(2,minmax(0,1fr))}
  .sec{padding-top:72px}
}
@media (max-width:520px){
  .tiles{grid-template-columns:repeat(2,minmax(0,1fr))}
  .shapes{grid-template-columns:repeat(3,minmax(0,1fr))}
}
@media (prefers-reduced-motion:reduce){
  .grow .ring,.grow .bark,.grow .core-line{animation:none}
}
@media print{
  html{background-image:none}
  .actions,#tip,.grow-caption{display:none}
  .sec,.fig,.tree{break-inside:avoid}
  .grow .ring,.grow .bark,.grow .core-line{animation:none}
}
`;
