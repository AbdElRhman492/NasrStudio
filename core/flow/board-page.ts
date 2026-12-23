export type BoardEpisode = {
  id: string; title: string; now: string;
  stages: { name: string; state: 'done' | 'now' | 'later' }[];
  needsYou?: 'script' | 'film';
  script?: { scene: string; shown: string; said?: string }[];
  credits?: number; stopped?: string; film?: string; seconds?: number; pictures: string[];
};
export type BoardProject = {
  id: string; name: string; accent: string; language: string; dir: 'ltr' | 'rtl';
  modules: { studied: number; total: number; features: number } | null;
  series: { title: string; episodes: BoardEpisode[] }[];
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

const stages = (e: BoardEpisode) =>
  `<ol class="stages">${e.stages.map((s) => `<li class="${s.state}"${s.state === 'now' ? ' aria-current="step"' : ''}><span>${esc(s.name)}</span></li>`).join('')}</ol>`;

const script = (e: BoardEpisode, words: string) => {
  if (!e.script) return '';
  const rows = e.script.map((l) => `<div class="line"><dt>${esc(l.scene)}</dt><dd ${words}>${esc(l.shown)}${l.said !== undefined && l.said !== l.shown ? `<small>Said: ${esc(l.said)}</small>` : ''}</dd></div>`);
  return `<details${e.needsYou === 'script' ? ' open' : ''}><summary>Script</summary><dl>${rows.join('')}</dl></details>`;
};

const yours = (e: BoardEpisode) => {
  if (!e.needsYou) return '';
  const spend = e.needsYou === 'script' && e.credits ? ` --spend ${e.credits}` : '';
  const price = e.needsYou === 'script' && e.credits !== undefined ? ` The voice costs ${e.credits} credits at most.` : '';
  const ask = e.needsYou === 'script' ? `Read the script.${price} If it is right, run this in your own words:` : 'Watch the film. If it is right, run this in your own words:';
  return `<div class="yours"><p>${ask}</p><code>pnpm studio approve ${esc(e.id)} ${e.needsYou}${spend} --by "Your name" --words "What you said"</code></div>`;
};

const episode = (e: BoardEpisode, words: string) => `<article id="${esc(e.id)}"${e.needsYou ? ' class="waiting"' : ''}>
  <header><h3 ${words}>${esc(e.title)}</h3><p class="now">${esc(e.now)}</p></header>
  ${stages(e)}
  ${e.stopped ? `<pre class="stopped">${esc(e.stopped)}</pre>` : ''}
  ${yours(e)}
  ${e.film ? `<video controls preload="metadata" src="${esc(e.film)}"></video><p class="file">${esc(e.film.split('/').at(-1)!)}${e.seconds ? `, ${Math.round(e.seconds)} seconds` : ''}</p>` : ''}
  ${e.pictures.length > 0 ? `<details><summary>Rehearsal pictures</summary><div class="pictures">${e.pictures.map((p) => `<img loading="lazy" alt="" src="${esc(p)}">`).join('')}</div></details>` : ''}
  ${script(e, words)}
</article>`;

const project = (p: BoardProject) => {
  const all = p.series.flatMap((s) => s.episodes);
  const done = all.filter((e) => e.stages.every((s) => s.state === 'done')).length;
  const waiting = all.filter((e) => e.needsYou);
  const words = `lang="${esc(p.language)}" dir="${p.dir}"`;
  const studied = p.modules ? `${p.modules.studied} of ${p.modules.total} modules studied, ${p.modules.features} features found. ` : 'The app has not been studied yet. ';
  return `<section style="--accent:${p.accent}">
  <div class="top"><h1>${esc(p.name)}</h1><p>${studied}${all.length === 0 ? 'No episodes yet.' : `${done} of ${all.length} episodes finished.`}</p>
  ${waiting.length > 0 ? `<p class="call">Waiting for you: ${waiting.map((e) => `<a href="#${esc(e.id)}">${esc(e.title)}</a>`).join(', ')}</p>` : ''}</div>
  ${p.series.map((s) => `<h2><bdi>${esc(s.title)}</bdi></h2>${s.episodes.map((e) => episode(e, words)).join('')}`).join('')}
</section>`;
};

const CSS = `
:root{color-scheme:light dark;--bg:#fbfbfa;--ink:#1b1d1f;--soft:#5d6468;--line:#d9dcdd;--sunk:#eff1f1;--good:#1d7a4f;--bad:#9c2f22}
@media(prefers-color-scheme:dark){:root{--bg:#17191b;--ink:#eceeee;--soft:#a3abae;--line:#33383b;--sunk:#202427;--good:#63c795;--bad:#f0978a}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.55 ui-sans-serif,system-ui,sans-serif}
section{max-width:900px;margin:0 auto;padding:56px 24px 72px}
.top{position:relative;padding:30px 34px;margin-bottom:44px}
.top::before,.top::after{content:"";position:absolute;width:34px;height:34px;border:4px solid var(--accent)}
.top::before{left:0;top:0;border-right:0;border-bottom:0;border-top-left-radius:12px}
.top::after{right:0;bottom:0;border-left:0;border-top:0;border-bottom-right-radius:12px}
h1{font-size:44px;line-height:1.1;letter-spacing:-.025em;margin:0 0 10px;font-weight:650}
.top p{margin:0;color:var(--soft);max-width:62ch}.top .call{margin-top:12px;color:var(--ink);font-weight:600}
a{color:inherit;text-decoration-color:var(--accent);text-decoration-thickness:2px;text-underline-offset:3px}
h2{font-size:23px;letter-spacing:-.01em;margin:44px 0 0;font-weight:650}
article{padding:26px 0 28px;border-bottom:1px solid var(--line)}
article header{display:flex;gap:6px 24px;justify-content:space-between;align-items:baseline;flex-wrap:wrap}
h3{font-size:19px;margin:0;font-weight:600}.now{margin:0;color:var(--soft)}.waiting .now{color:var(--ink);font-weight:600}
.stages{list-style:none;display:flex;gap:4px;padding:0;margin:14px 0 0}.stages li{flex:1;min-width:0;border-top:5px solid var(--line);padding-top:6px;font-size:13px;line-height:1.3;color:var(--soft)}
.stages .done{border-color:var(--good)}.stages .now{border-color:var(--accent);color:var(--ink);font-weight:600}
.yours{margin:18px 0 0;padding:16px 18px;background:var(--sunk);border-radius:10px}.yours p{margin:0 0 10px}
code,pre{font:14px/1.5 ui-monospace,Menlo,monospace}code{display:block;overflow-x:auto;white-space:pre;user-select:all}
.stopped{margin:16px 0 0;padding:14px 18px;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--bad);background:var(--sunk);border-radius:10px}
video{display:block;width:100%;margin-top:18px;border-radius:12px;background:#000}.file{margin:8px 0 0;color:var(--soft);font-size:15px}
details{margin-top:16px}summary{cursor:pointer;font-weight:600}
dl{margin:10px 0 0}.line{display:grid;grid-template-columns:150px 1fr;gap:18px;padding:9px 0;border-top:1px solid var(--line)}dt{color:var(--soft);font-size:14px;padding-top:2px;overflow-wrap:anywhere}dd{margin:0}dd small{display:block;color:var(--soft);font-size:15px}
.pictures{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px;margin-top:12px}.pictures img{width:100%;border-radius:8px;border:1px solid var(--line)}
@media(max-width:640px){section{padding:28px 18px 48px}h1{font-size:34px}.stages li span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.line{grid-template-columns:1fr;gap:2px}}`;

/** One plain file. It opens from the disk, without a server and without the internet. */
export const boardPage = (projects: BoardProject[]): string => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Episodes</title><style>${CSS}</style></head>
<body>${projects.length > 0 ? projects.map(project).join('') : '<section><div class="top"><h1>No project yet</h1><p>Start with prompts/01-connect.md.</p></div></section>'}</body></html>
`;
