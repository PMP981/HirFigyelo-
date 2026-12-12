// ---------- Források ----------
// Saját RSS-csatornák (van bennük kép). Ha egy cím nem él, kihagyja a program, a többi működik tovább.
const DIRECT = {
  tech: [
    { name: "Index Tech", url: "https://index.hu/techtud/rss" },
    { name: "24.hu Tech", url: "https://24.hu/tech/feed/" },
    { name: "HVG Tech", url: "https://hvg.hu/rss/tech" },
    {
      name: "Ars Technica",
      url: "https://feeds.arstechnica.com/arstechnica/index",
    },
    { name: "The Verge", url: "https://www.theverge.com/rss/index.xml" },
    { name: "TechCrunch", url: "https://techcrunch.com/feed/" },
    { name: "BleepingComputer", url: "https://www.bleepingcomputer.com/feed/" },
    { name: "Engadget", url: "https://www.engadget.com/rss.xml" },
  ],
  world: [
    { name: "Sky News", url: "https://feeds.skynews.com/feeds/rss/world.xml" },
    { name: "DW", url: "https://rss.dw.com/rdf/rss-en-all" },
    { name: "BBC World", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
    { name: "France 24", url: "https://www.france24.com/en/rss" },
  ],
  hungary: [
    { name: "24.hu", url: "https://24.hu/belfold/feed/" },
    { name: "HVG", url: "https://hvg.hu/rss/itthon" },
    { name: "444", url: "https://444.hu/feed" },
    { name: "Index", url: "https://index.hu/24ora/rss" },
  ],
};
const GROUPS = {
  tech: { label: "Informatika", icon: "⌘" },
  world: { label: "Világpolitika", icon: "◎" },
  hungary: { label: "Magyar politika", icon: "⌂" },
};
// Tartalék: Google Hírek (képek nélkül), csak ha egy csoport összes saját forrása elbukik.
const GOOGLE = {
  tech: [
    "(technológia OR informatika OR mesterséges intelligencia)",
    "hu",
    "HU",
    "HU:hu",
  ],
  world: ["(world politics OR geopolitics)", "en-US", "US", "US:en"],
  hungary: [
    "(magyar politika OR kormány OR Országgyűlés)",
    "hu",
    "HU",
    "HU:hu",
  ],
};
const KEYWORDS = {
  ai: /(mesterséges intelligencia|openai|chatgpt|gemini|anthropic|claude|copilot|deepseek|gépi tanulás|machine learning|chatbot|\bLLM\b|\bAI\b)/i,
  cyber:
    /(kiberbiztonság|kibertámad|hacker|hekker|adatvédelem|adatszivárog|ransomware|zsarolóvírus|malware|sebezhetőség|vulnerab|breach|cyber|phishing|biztonsági rés|security)/i,
  hardware:
    /(processzor|videókártya|\bchip|nvidia|\bamd\b|intel|hardver|hardware|\bgpu\b|\bcpu\b|\bssd\b|laptop|okostelefon|smartphone|iphone|samsung|snapdragon|qualcomm)/i,
  software:
    /(szoftver|software|windows|linux|android|\bios\b|apple|google|microsoft|alkalmazás|böngésző|browser|frissítés|\bupdate\b)/i,
  gaming:
    /(videójáték|videojáték|játék|gaming|\bgames?\b|playstation|xbox|nintendo|steam|esport|epic games)/i,
};
const BREAKING =
  /(breaking|háború|war\b|támadás|attack|válság|crisis|földrengés|earthquake|lemond|resign|választás|election|sürgős|szivárog|breach|leak|rekord|record)/i;
const PAGE = 12,
  TTL = 5 * 60e3;

// ---------- Állapot ----------
const $ = (id) => document.getElementById(id);
const state = {
  section: "home",
  techFilter: "all",
  polFilter: "world",
  query: "",
  limit: PAGE,
  loading: new Set(),
  updated: 0,
  store: { tech: [], world: [], hungary: [] },
  saved: [],
};
const registry = new Map();
const ls = {
  get(k, d) {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {}
  },
};

// ---------- Segédfüggvények ----------
const esc = (t) =>
  String(t ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[
        c
      ])
  );
const norm = (t) =>
  String(t)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
const hid = (s) => {
  let h = 5381;
  for (const c of s) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
  return "n" + h.toString(36);
};
function cleanText(v) {
  const d = new DOMParser().parseFromString(v || "", "text/html");
  return (d.body.textContent || "").replace(/\s+/g, " ").trim();
}
function ago(ms) {
  if (!ms) return "Friss hír";
  const m = Math.round((Date.now() - ms) / 60e3);
  if (m < 1) return "most";
  if (m < 60) return `${m} perce`;
  if (m < 1440) return `${Math.round(m / 60)} órája`;
  return new Intl.DateTimeFormat("hu-HU", {
    month: "short",
    day: "numeric",
  }).format(ms);
}
const sleep = (ms, signal) =>
  new Promise((res, rej) => {
    const t = setTimeout(res, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(t);
      rej(new Error("abort"));
    });
  });

// ---------- RSS / Atom feldolgozás ----------
const firstTag = (el, n) => el.getElementsByTagName(n)[0] || null;
const tagText = (el, n) => firstTag(el, n)?.textContent || "";
const httpsUrl = (u) => (u || "").trim().replace(/^http:\/\//i, "https://");
function itemImage(item) {
  for (const name of ["media:thumbnail", "media:content", "enclosure"]) {
    for (const n of item.getElementsByTagName(name)) {
      const url = n.getAttribute("url"),
        type =
          (n.getAttribute("type") || "") + (n.getAttribute("medium") || "");
      if (
        url &&
        (name === "media:thumbnail" ||
          /image/i.test(type) ||
          (!type && /\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(url)))
      )
        return httpsUrl(url);
    }
  }
  const html = ["content:encoded", "description", "content", "summary"]
    .map((n) => tagText(item, n))
    .join(" ");
  const m = html.match(/<img[^>]+src=["']([^"']+)["']/i);
  return m ? httpsUrl(m[1]) : "";
}
function itemLink(item) {
  for (const n of item.getElementsByTagName("link")) {
    const rel = n.getAttribute("rel"),
      href = n.getAttribute("href") || n.textContent;
    if (href?.trim() && (!rel || rel === "alternate")) return href.trim();
  }
  return "";
}
function parseXml(text, sourceName, group) {
  const xml = new DOMParser().parseFromString(text, "text/xml");
  if (xml.querySelector("parsererror")) throw new Error("Hibás RSS-adat");
  return [
    ...xml.getElementsByTagName("item"),
    ...xml.getElementsByTagName("entry"),
  ]
    .map((it) => {
      const d = new Date(
        tagText(it, "pubDate") ||
          tagText(it, "published") ||
          tagText(it, "updated") ||
          tagText(it, "dc:date")
      );
      return {
        title: cleanText(tagText(it, "title")),
        link: itemLink(it),
        source: cleanText(tagText(it, "source")) || sourceName,
        date: Number.isNaN(d.getTime()) ? 0 : d.getTime(),
        description: cleanText(
          tagText(it, "description") || tagText(it, "summary")
        ).slice(0, 200),
        image: itemImage(it),
        group,
      };
    })
    .filter((i) => i.title && i.link);
}

// ---------- Letöltés: helyi szerver, vagy versenyeztetett nyilvános proxyk ----------
const PUBLIC = [
  {
    name: "allorigins",
    build: (u) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
    read: (r) => r.text(),
  },
  {
    name: "corsproxy",
    build: (u) => `https://corsproxy.io/?url=${encodeURIComponent(u)}`,
    read: (r) => r.text(),
  },
  {
    name: "allorigins-get",
    build: (u) => `https://api.allorigins.win/get?url=${encodeURIComponent(u)}`,
    read: async (r) => (await r.json()).contents,
  },
  {
    name: "codetabs",
    build: (u) =>
      `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`,
    read: (r) => r.text(),
  },
];
let localOk = null; // null = még nem tudjuk, true/false = van-e helyi szerver
const looksLikeRss = (t) => t && /<(rss|feed|rdf:RDF)[\s>]/i.test(t);
async function viaLocal(url) {
  const r = await fetch(`/api/rss?url=${encodeURIComponent(url)}`, {
    signal: AbortSignal.timeout(localOk ? 12000 : 3500),
  });
  const t = r.ok ? await r.text() : "";
  if (!looksLikeRss(t)) throw new Error("local");
  return t;
}
async function viaPublic(url) {
  const ctl = new AbortController();
  try {
    // Az első proxy azonnal indul, a többi 1,5 másodperces lépésekben csatlakozik. Az első sikeres válasz nyer.
    return await Promise.any(
      PUBLIC.map((f, i) =>
        sleep(i * 1500, ctl.signal).then(async () => {
          const r = await fetch(f.build(url), {
            signal: AbortSignal.any([ctl.signal, AbortSignal.timeout(7000)]),
          });
          if (!r.ok) throw new Error(`${f.name}: HTTP ${r.status}`);
          const t = await f.read(r);
          if (!looksLikeRss(t)) throw new Error(`${f.name}: nem RSS`);
          return t;
        })
      )
    );
  } finally {
    ctl.abort();
  }
}
async function fetchRss(url) {
  if (localOk !== false) {
    try {
      const t = await viaLocal(url);
      localOk = true;
      return t;
    } catch {
      if (localOk !== true) localOk = false;
    } // nincs helyi szerver (vagy ez a csatorna nem érhető el rajta): nyilvános proxyk
  }
  return viaPublic(url);
}

// ---------- Betöltés (fokozatos megjelenítéssel és gyorsítótárral) ----------
const mergeItems = (list) => {
  const seen = new Set();
  return list
    .filter((i) => {
      const k = norm(i.title).slice(0, 60);
      return seen.has(k) ? false : seen.add(k);
    })
    .sort((a, b) => b.date - a.date);
};
async function loadGroup(group) {
  state.loading.add(group);
  const acc = [],
    progressive = !state.store[group].length;
  await Promise.all(
    DIRECT[group].map(async (f) => {
      try {
        acc.push(
          ...parseXml(await fetchRss(f.url), f.name, group).slice(0, 15)
        );
        if (progressive) {
          state.store[group] = mergeItems(acc);
          scheduleRender();
        }
      } catch (e) {
        console.warn(
          `[HírRadar] sikertelen letöltés: ${f.name}`,
          e.message || e
        );
      }
    })
  );
  if (!acc.length) {
    try {
      const [q, hl, gl, ceid] = GOOGLE[group];
      const url = `https://news.google.com/rss/search?${new URLSearchParams({ q, hl, gl, ceid, })}`;
      acc.push(
        ...parseXml(await fetchRss(url), "Google Hírek", group).slice(0, 25)
      );
    } catch (e) {
      console.warn(
        "[HírRadar] a Google Hírek tartalék is sikertelen",
        e.message || e
      );
    }
  }
  if (acc.length) {
    state.store[group] = mergeItems(acc);
    ls.set(`hr:2:${group}`, {
      t: Date.now(),
      items: state.store[group].slice(0, 60),
    });
  }
  state.loading.delete(group);
  scheduleRender();
}
async function refreshAll(manual) {
  if (state.loading.size) return;
  $("refreshBtn").classList.add("spinning");
  if (manual) $("statusMessage").textContent = "Hírek frissítése folyamatban…";
  await Promise.all(Object.keys(DIRECT).map(loadGroup));
  state.updated = Date.now();
  $("lastUpdated").textContent = `Frissítve: ${new Date().toLocaleTimeString( "hu-HU", { hour: "2-digit", minute: "2-digit" } )}`;
  $("statusMessage").textContent = Object.values(state.store).some(
    (a) => a.length
  )
    ? ""
    : "Nem sikerült híreket betölteni. Indítsd el a helyi szervert (node server.js), vagy ellenőrizd a kapcsolatot.";
  $("refreshBtn").classList.remove("spinning");
}

// ---------- Fontos hírek kiválasztása ----------
const STOP = new Set(
  "about after amid with from that this have will says said into over than their they them were what when your által után mint hogy volt lett lesz egy az és is nem már még csak vagy majd miatt között ellen szerint".split(
    " "
  )
);
const toks = (t) =>
  new Set((norm(t).match(/[a-z0-9]{4,}/g) || []).filter((w) => !STOP.has(w)));
function sim(a, b) {
  let n = 0;
  for (const w of a) if (b.has(w)) n++;
  return n >= 2 ? n / (a.size + b.size - n) : 0;
}
function pickFeatured(all, n = 5) {
  const now = Date.now(),
    pool = all.filter((i) => i.date && now - i.date < 72 * 3600e3);
  const t = new Map(pool.map((i) => [i, toks(i.title)]));
  const scored = pool
    .map((i) => {
      const sources = new Set([i.source]);
      for (const j of pool)
        if (
          j !== i &&
          j.group === i.group &&
          !sources.has(j.source) &&
          sim(t.get(i), t.get(j)) >= 0.3
        )
          sources.add(j.source);
      const fresh = Math.max(0, 1 - (now - i.date) / (48 * 3600e3)) * 3;
      return {
        ...i,
        coverage: sources.size,
        score:
          1 +
          (sources.size - 1) * 2.2 +
          fresh +
          (i.image ? 0.8 : 0) +
          (BREAKING.test(i.title) ? 1.5 : 0),
      };
    })
    .sort((a, b) => b.score - a.score);
  const picked = [],
    perGroup = {};
  for (const c of scored) {
    if (
      (perGroup[c.group] || 0) >= 3 ||
      picked.some((p) => sim(toks(p.title), toks(c.title)) >= 0.3)
    )
      continue;
    picked.push(c);
    perGroup[c.group] = (perGroup[c.group] || 0) + 1;
    if (picked.length === n) break;
  }
  const lead = picked.findIndex((p) => p.image);
  if (lead > 0) picked.unshift(...picked.splice(lead, 1));
  return picked;
}

// ---------- Megjelenítés ----------
const topicIcon = (it) =>
  it.group !== "tech"
    ? GROUPS[it.group].icon
    : Object.keys(KEYWORDS).find((k) => KEYWORDS[k].test(it.title))
    ? { ai: "✦", cyber: "⌁", hardware: "▦", software: "⌘", gaming: "◈" }[
        Object.keys(KEYWORDS).find((k) => KEYWORDS[k].test(it.title))
      ]
    : "⌘";
const isSaved = (it) => state.saved.some((s) => s.link === it.link);
const img = (it, extra = "") =>
  it.image
    ? `<img src="${esc( it.image )}" alt="" decoding="async" referrerpolicy="no-referrer" data-ph="${topicIcon( it )}" ${extra}>`
    : `<div class="ph">${topicIcon(it)}</div>`;
function reg(it) {
  const id = hid(it.link);
  registry.set(id, it);
  return id;
}
function badges(it) {
  return `${ Date.now() - it.date < 3600e3 && it.date ? '<span class="badge new">Új</span>' : "" }${ it.coverage > 1 ? `<span class="badge">${it.coverage} forrás</span>` : "" }`;
}
function card(it, i) {
  const id = reg(it);
  return `<article class="news-card" style="animation-delay:${Math.min( (i % PAGE) * 30, 240 )}ms"> <a class="card-image" href="${esc( it.link )}" target="_blank" rel="noopener noreferrer" tabindex="-1" aria-hidden="true">${img( it, 'loading="lazy"' )}</a> <div class="card-content"> <div class="card-meta"><span class="source-tag">${badges(it)}${esc( it.source )}</span><span class="card-date">${ago(it.date)}</span></div> <h3><a href="${esc( it.link )}" target="_blank" rel="noopener noreferrer">${esc(it.title)}</a></h3> ${ it.description && norm(it.description) !== norm(it.title) ? `<p class="excerpt">${esc(it.description)}</p>` : "" } <div class="card-bottom"><a class="read-link" href="${esc( it.link )}" target="_blank" rel="noopener noreferrer">Eredeti cikk <span>↗</span></a> <button class="save-btn ${ isSaved(it) ? "on" : "" }" data-save="${id}" aria-label="Mentés későbbre" title="Mentés későbbre">${ isSaved(it) ? "♥" : "♡" }</button></div> </div></article>`;
}
function featuredHtml(list) {
  if (!list.length) return "";
  const [lead, ...rest] = list,
    lid = reg(lead);
  return `<a class="lead" href="${esc( lead.link )}" target="_blank" rel="noopener noreferrer">${ lead.image ? img(lead, 'fetchpriority="high"') : "" } <div class="lead-body"><span class="badge">Fontos</span>${ lead.coverage > 1 ? `<span class="badge soft">${lead.coverage} forrás</span>` : "" }<h3>${esc(lead.title)}</h3> ${ lead.description ? `<p>${esc(lead.description)}</p>` : "" }<span class="meta">${esc(lead.source)} · ${ago(lead.date)}</span></div></a> <div class="side-list">${rest .map((it) => { reg(it); return `<a class="side-item" href="${esc( it.link )}" target="_blank" rel="noopener noreferrer"><div class="thumb">${img( it, 'loading="lazy"' )}</div> <div><span class="meta">${badges(it)}${esc(it.source)} · ${ago( it.date )}</span><h4>${esc(it.title)}</h4></div></a>`; }) .join("")}</div>`;
}
function setHtml(el, html) {
  if (el._h !== html) {
    el._h = html;
    el.innerHTML = html;
  }
}
const skeletons = (n, tall) =>
  Array.from(
    { length: n },
    () => `<div class="skeleton ${tall ? "tall" : ""}"></div>`
  ).join("");
const match = (items) => {
  const q = norm(state.query.trim());
  return q
    ? items.filter((i) =>
        norm(`${i.title} ${i.source} ${i.description}`).includes(q)
      )
    : items;
};
function fillGrid(grid, items, groups, paged = true) {
  const shown = items.slice(0, paged ? state.limit : items.length);
  const busy = groups.some((g) => state.loading.has(g)) && !items.length;
  setHtml(
    grid,
    busy
      ? skeletons(6)
      : shown.length
      ? shown.map(card).join("")
      : `<div class="empty-state">${ state.query ? "Nincs találat a keresésre." : "Most nincs megjeleníthető hír ebben a kategóriában." }</div>`
  );
  const more = grid.parentElement.querySelector("[data-more]");
  if (more) more.classList.toggle("hidden", items.length <= shown.length);
}
let raf = 0;
const scheduleRender = () => {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(render);
};
function render() {
  const s = state.section,
    all = Object.values(state.store).flat();
  if (s === "home") {
    const feat = state.query ? [] : pickFeatured(all),
      used = new Set(feat.map((f) => f.link));
    $("homeSection")
      .querySelector(".section-heading")
      .classList.toggle("hidden", !!state.query);
    const busy = !all.length && state.loading.size;
    setHtml(
      $("featured"),
      busy ? skeletons(1, true) + skeletons(1, true) : featuredHtml(feat)
    );
    fillGrid(
      $("homeGrid"),
      match(
        all.filter((i) => !used.has(i.link)).sort((a, b) => b.date - a.date)
      ),
      Object.keys(DIRECT)
    );
  } else if (s === "tech") {
    const items = state.store.tech.filter(
      (i) =>
        state.techFilter === "all" ||
        KEYWORDS[state.techFilter].test(`${i.title} ${i.description}`)
    );
    fillGrid($("techGrid"), match(items), ["tech"]);
  } else if (s === "politics")
    fillGrid($("politicsGrid"), match(state.store[state.polFilter]), [
      state.polFilter,
    ]);
  else fillGrid($("savedGrid"), match(state.saved), [], false);
  $("savedCount").textContent = state.saved.length;
}
function setSection(s) {
  state.section = s;
  state.limit = PAGE;
  document
    .querySelectorAll(".nav-tab")
    .forEach((b) => b.classList.toggle("active", b.dataset.section === s));
  for (const n of ["home", "tech", "politics", "saved"])
    $(`${n}Section`).classList.toggle("hidden", n !== s);
  render();
}

// ---------- Események ----------
document
  .querySelectorAll(".nav-tab")
  .forEach((b) =>
    b.addEventListener("click", () => setSection(b.dataset.section))
  );
for (const [box, key] of [
  ["techFilters", "techFilter"],
  ["politicsFilters", "polFilter"],
]) {
  $(box).addEventListener("click", (e) => {
    const chip = e.target.closest(".filter-chip");
    if (!chip) return;
    $(box)
      .querySelectorAll(".filter-chip")
      .forEach((c) => c.classList.toggle("selected", c === chip));
    state[key] = chip.dataset.filter;
    state.limit = PAGE;
    render();
  });
}
document.addEventListener("click", (e) => {
  const save = e.target.closest("[data-save]");
  if (save) {
    const it = registry.get(save.dataset.save);
    if (!it) return;
    state.saved = isSaved(it)
      ? state.saved.filter((s) => s.link !== it.link)
      : [{ ...it }, ...state.saved];
    ls.set("hr:saved", state.saved);
    render();
  } else if (e.target.closest("[data-more]")) {
    state.limit += PAGE;
    render();
  }
});
document.addEventListener(
  "error",
  (e) => {
    const t = e.target;
    if (t.tagName !== "IMG" || !t.dataset.ph) return;
    const ph = Object.assign(document.createElement("div"), {
      className: "ph",
      textContent: t.dataset.ph,
    });
    if (t.closest(".lead")) t.remove();
    else t.replaceWith(ph);
  },
  true
);
let searchTimer;
$("search").addEventListener("input", (e) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.query = e.target.value;
    state.limit = PAGE;
    render();
  }, 150);
});
$("refreshBtn").addEventListener("click", () => refres
