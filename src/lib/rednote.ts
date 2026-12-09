// Rednote (小红书) picture sets, for the Chinese-speaking parents in Germany who plan outings there.
// Rednote punishes links and QR codes (in notes, comments and the profile), so every card carries the
// whole story: name, day, time, place, price. It also throttles notes that send readers anywhere else
// ("笔记存在推广其他平台的内容": both weekend notes of 2026-12-08, which said to search the site in a browser
// and type in pick codes): a set never names the site, tells people to search a browser or carries a code to type in.
// OFF_PLATFORM below is the check; tests run every set through it.
//
// Nothing is posted from here: Rednote has no posting API, and bots that post anyway get accounts
// banned. The build draws the cards (src/pages/xhs/), the admin's Rednote box shows them with the
// caption, and someone posts them by hand.
//
//   weekly   one set per town in REDNOTE_TOWNS from its weekend edition: cover, one card per pick, closing card
//   alerts   three cards per confirmed city alert
// Hand-written topic posts (Christmas markets, St. Martin …) are not in the site at all: they live in posts/<id>.yaml
// on the branch rednote-posts, .github/workflows/posts.yml draws the changed ones (scripts/posts.mts) into the
// admin's bucket on every push there, and the admin's Posts panel opens each by its code. No deploy or merge.
//
// Cards are 1080×1440 (3:4, what Rednote shows uncropped), drawn by src/lib/sheet.ts. Plain TypeScript, so tests run it in Node.
import { LANG_CHIP, pageLines, TONES, XHS, type Sheet } from "./sheet.ts";
import { textEm } from "./og.ts";
import { codeOf } from "./rednote-code.ts";
import { addDays, clockText, textIn, townSlug, weatherLine, whenShort, WEEKEND_TOWNS, type Edition, type Pick } from "./weekend.ts";

export { XHS, fitTitle, lines, sheetSvg, type Sheet } from "./sheet.ts";

/** Towns whose weekend edition gets a Rednote set, by slug: every weekend town (one without an edition yet is skipped). */
export const REDNOTE_TOWNS = WEEKEND_TOWNS.map(townSlug);

/** A finished set: what the admin shows next to the pictures, ready to copy. */
export interface XhsSet { id: string; title: string; caption: string; sheets: Sheet[] }

// ---------- the weekly set ----------

const TAGS = (town: string) => ["德国带娃", `${town}带娃`, town, "周末去哪儿", "遛娃", "德国生活", "德国妈妈", "德国爸爸", "留德"];
/** Our own tag leads every caption, so posts and parents' shares all gather under #小鹿出游. */
export const BRAND_TAG = "小鹿出游";
export const hashtags = (tags: string[]) => [BRAND_TAG, ...tags.filter((t) => t !== BRAND_TAG)].map((t) => `#${t}`).join(" ");

// Pictures and captions have room, so they carry the full date with the year and the full town name; only
// the note's title, limited to 20 characters, uses the short name (L, 2026-11-10).
const WEEKDAY_ZH = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
const weekdayZh = (d: string) => WEEKDAY_ZH[new Date(`${d}T12:00:00Z`).getUTCDay()];
/** "2026-11-14（周六）" */
export const dayIso = (d: string) => `${d}（${weekdayZh(d)}）`;
/** "2026-11-14（周六）– 2026-11-15（周日）" */
export const weekendIso = (sat: string) => `${dayIso(sat)}– ${dayIso(addDays(sat, 1))}`;
const venueOf = (p: Pick) => (p.venue ?? "").trim();
const nameOf = (p: Pick) => textIn(p.label, "zh", p.title);

/** The short names parents use for long town names, for the note title only (L, 2026-11-10). */
const SHORT_ZH: Record<string, string> = { 杜塞尔多夫: "杜塞", 法兰克福: "法兰" };
export const shortZh = (townZh: string) => SHORT_ZH[townZh] ?? townZh;

/**
 * The note's title, at most 20 characters (Rednote's limit), ending in the Saturday as ISO with the year
 * (L, 2026-11-10: the post's text title keeps the year; the pictures use 11-14): "科隆周末带娃去哪｜2026-11-14".
 */
export function weeklyTitle(townZh: string, saturday: string): string {
  const t = shortZh(townZh);
  // The year stays while it fits (L, 2026-11-10); a very long name falls back to "11-14".
  const md = saturday.slice(5);
  return [`${t}周末带娃去哪｜${saturday}`, `${t}周末带娃｜${saturday}`, `${t}带娃｜${saturday}`, `${t}带娃｜${md}`]
    .find((x) => [...x].length <= 20) ?? `${t}｜${md}`;
}

/** A later day after the first, without the year or month they share: "15", "12-01", "2027-01-02". */
const tail = (first: string, d: string) => (d.slice(0, 7) === first.slice(0, 7) ? d.slice(8) : d.slice(0, 4) === first.slice(0, 4) ? d.slice(5) : d);

/**
 * A pick's days in its card's tag: "11-14 周六", "11-14、15", or a longer run's first and last day
 * "11-13–15", so a card still says when it was on once the note is old.
 */
function pickDays(p: Pick, weekday = true): string {
  const d = [...(p.days ?? [])].sort();
  if (!d.length) return "";
  if (d.length === 1) return weekday ? `${d[0]} ${weekdayZh(d[0])}` : d[0];
  return d.length === 2 ? `${d[0]}、${tail(d[0], d[1])}` : `${d[0]}–${tail(d[0], d.at(-1)!)}`;
}

const tagFits = (tag: string, chip = false) => textEm(tag) * 38 * 1.08 + 60 <= XHS.w - 2 * 96 - (chip ? LANG_CHIP + 16 : 0);

/** The language chip for a pick: "none" (tick), "en" or "de"; nothing when unknown. */
const langOf = (p: Pick): Sheet["lang"] => (p.language === "none" || p.language === "en" || p.language === "de" ? p.language : undefined);

/** The why line without its German-language clause ("无需德语", "主要使用德语"): the chip says that now (L, 2026-12-09). */
export function dropGermanNote(s: string): string {
  return s
    .replace(/[，,；;]?\s*[^，,。；;！!]*德语[^，,。；;！!]*/g, "")
    .replace(/^[，,；;。！!\s]+/, "")
    .replace(/[，,；;\s]+([。！!]|$)/g, "$1")
    .trim();
}

/**
 * Who runs it, from the listing it came from: "Berliner Philharmoniker Kinder und Familie" → "Berliner Philharmoniker".
 * City calendars and listing sites run nothing, and a name that is the venue again says nothing new: both give "".
 */
export function organiserOf(source: string | undefined, venue = ""): string {
  if (!source || /\.de\b|Veranstaltungskalender der|Veranstaltungen der|^Visit\b|Navigator|^Stadt\b|farm events|^Museen\b|^cityklub$/i.test(source)) return "";
  let s = source.split(":")[0].replace(/\s*\([^)]*\)\s*$/, "").split(",")[0].trim();
  const TAIL = /\s+(Termine( und Veranstaltungen| für [^ ]+( und [^ ]+)?)?|Spielplan|Kalender|Veranstaltungskalender|Veranstaltungen( für .*)?|Programm|Kinderprogramm|Kindervorstellungen|Kindertheater|Kinderkino|(für )?Kinder und Familien?|Familientheater)$/i;
  for (let prev = ""; prev !== s; ) { prev = s; s = s.replace(TAIL, "").trim(); }
  if (!s || OFF_PLATFORM.test(s)) return "";
  const v = venue.toLowerCase(), o = s.toLowerCase(), place = v.split(",")[0].trim();
  return v.includes(o) || (place.length >= 5 && o.includes(place)) ? "" : s;
}

/**
 * Organisers with their own Rednote account, matched on the listing's name or the venue: their account name goes on
 * the card and in the caption, so readers can search it on Rednote itself (L, 2026-12-09). Add a line per organiser.
 */
export const REDNOTE_ACCOUNTS: { match: RegExp; name: string }[] = [
  { match: /\bV\.?\s?A\.?\s?M\b|vamart|Visual Art Music/i, name: "V.A.M音乐艺术" },
];
export const rednoteAccountOf = (...names: (string | undefined)[]) =>
  REDNOTE_ACCOUNTS.find((a) => names.some((n) => n && a.match.test(n)))?.name ?? "";

/** Where tickets come from, in a few words: parents asked where to buy them, and a link can't go on Rednote. */
function ticketOf(p: Pick): string {
  // L, 2026-12-09: remind people to search the organiser and confirm first.
  if (p.free) return p.book ? "免费，要报名，先搜主办方确认" : "";
  return p.book ? "要报名，先搜主办方确认" : "门票先搜主办方确认";
}

function pickTag(p: Pick, kindName: (k: string) => string): string {
  if (p.type === "place") return ["随时可去", p.kind ? kindName(p.kind) : "", p.free ? "免费" : ""].filter(Boolean).join(" · ");
  const tag = (weekday: boolean) =>
    [[pickDays(p, weekday), clockText(p.time)].filter(Boolean).join(" "), p.free ? "免费" : "", p.book ? "需预约" : ""].filter(Boolean).join(" · ");
  // The tag is one line on the card (src/lib/sheet.ts); a long one drops the weekday, never the date.
  const chip = !!langOf(p);
  return tagFits(tag(true), chip) ? tag(true) : tag(false);
}

function pickSheet(p: Pick, kindName: (k: string) => string, organiser = "", account = ""): Sheet {
  const name = nameOf(p);
  const where = p.type === "place" ? p.district : venueOf(p);
  // Who runs it and where tickets come from, so parents can look it up themselves (L, 2026-12-09).
  const inout = p.indoor === true ? "室内，下雨不怕" : p.indoor === false ? "户外，看看天气" : "";
  return {
    tone: "paper",
    tag: pickTag(p, kindName),
    lang: p.type === "event" ? langOf(p) : undefined,
    title: name,
    lines: [
      name !== p.title ? `德语原名：${p.title}` : "",
      where ? `地点：${where}` : "",
      organiser ? `主办：${organiser}` : "",
      account ? `主办小红书：${account}` : "",
      [inout, p.type === "event" ? ticketOf(p) : ""].filter(Boolean).join(" · "),
    ].filter(Boolean),
    note: dropGermanNote(textIn(p.why, "zh")) || undefined,
    foot: "以主办方为准，出发前先搜一下确认；有疑问评论区 @点点",
  };
}

/** One line per pick in the caption: "①【周六 10:00–15:00】MINTköln 科学日，Zentralbibliothek（免费）". */
function pickLine(p: Pick, i: number, kindName: (k: string) => string, organiser = "", account = ""): string {
  const num = "①②③④⑤⑥⑦⑧⑨"[i] ?? `${i + 1}.`;
  const when = p.type === "place" ? "随时可去" : whenShort(p, "zh");
  const where = (p.type === "place" ? p.district : venueOf(p).split(",")[0])?.trim();
  const extra = [p.type === "place" && p.kind ? kindName(p.kind) : "", p.free ? "免费" : "", p.book ? "需预约" : ""].filter(Boolean).join("，");
  return `${num}【${when}】${nameOf(p)}${where ? `，${where}` : ""}${organiser ? `，主办 ${organiser}` : ""}${account ? `，主办小红书「${account}」` : ""}${extra ? `（${extra}）` : ""}`;
}

/** A town's weekly set from its weekend edition: cover, one card per pick, a closing card that stays on Rednote. */
export function weeklySet(ed: Edition, o: { townZh: string; kindName: (k: string) => string; sourceOf?: (p: Pick) => string | undefined }): XhsSet {
  const sat = ed.weekend;
  const org = (p: Pick) => (p.type === "event" ? organiserOf(o.sourceOf?.(p), venueOf(p)) : "");
  const acct = (p: Pick) => (p.type === "event" ? rednoteAccountOf(o.sourceOf?.(p), venueOf(p)) : "");
  const events = ed.picks.filter((p) => p.type === "event").length;
  const places = ed.picks.length - events;
  const weather = weatherLine(ed.weather, "zh");
  const holiday = ed.holiday ? (ed.holiday.last ? "学校假期最后一天啦" : "学校还在放假") : "";
  const cover: Sheet = {
    tone: "gold",
    tag: `这周末 · ${o.townZh}`,
    // A long name gets a line of its own rather than being split mid-name.
    title: [...o.townZh].length >= 5 ? `${o.townZh}\n这周末带娃去哪玩` : `${o.townZh}这周末\n带娃去哪玩`,
    lines: [
      dayIso(sat) + " –",
      dayIso(addDays(sat, 1)),
      weather ? `天气：${weather}` : "",
      holiday,
      [events ? `${events} 个活动` : "", places ? `${places} 个去处` : ""].filter(Boolean).join(" · "),
    ].filter(Boolean),
    foot: "每周一、五更新",
  };
  // The closing card asks for what Rednote itself counts (save, follow, comment), never for a visit elsewhere.
  const end: Sheet = {
    tone: "ink",
    title: "这周末\n就先挑这些啦",
    lines: ["时间票价偶尔会变，出门前再确认下", "每周一、周五更新，有用就先收藏"],
    note: "你们这周末去哪？评论区聊聊",
  };
  const caption = [
    `${o.townZh}这周末适合带娃的活动和去处：`,
    [weekendIso(sat), weather ? `天气：${weather}` : ""].filter(Boolean).join(" · "),
    holiday,
    "",
    ...ed.picks.map((p, i) => pickLine(p, i, o.kindName, org(p), acct(p))),
    "",
    "出发前先搜一下主办方名字，确认时间、门票和报名，名字都写在图里了。",
    "每周一、周五都会更新，有用的话先收藏。",
    "",
    "有啥不清楚的，可以在评论区 @点点 问问。你们这周末打算带娃去哪？也来聊聊～",
    "",
    hashtags(TAGS(o.townZh)),
  ];
  return {
    id: `${ed.slug}-${sat}`,
    title: weeklyTitle(o.townZh, sat),
    caption: caption.filter((l, i) => l !== "" || caption[i - 1] !== "").join("\n").replace(/\n{3,}/g, "\n\n"),
    sheets: [cover, ...ed.picks.map((p) => pickSheet(p, o.kindName, org(p), acct(p))), end],
  };
}

/**
 * Pick codes of an edition and the page each opens, without the language: "termine/<id>/". New sets no longer
 * print them, but notes posted before 2026-12-08 did, so the site's search keeps opening them.
 */
export const codesOf = (ed: Edition, codes = ed.picks.map((_, i) => codeOf(ed.slug, ed.weekend, i))) =>
  Object.fromEntries(ed.picks.map((p, i) => [codes[i], `${p.type === "place" ? "orte" : "termine"}/${p.id}/`]));

// ---------- what Rednote throttles ----------

/**
 * Text that sends readers off Rednote: a link or domain, the site's English name, "search in the browser / on
 * the website", a code to type in, other apps' names, QR codes. Rednote throttles such notes as
 * 推广其他平台 (L's two weekend notes, 2026-12-08, twice). Pictures name no site or data source either (小鹿出游,
 * OpenStreetMap). Only the caption's hashtag #小鹿出游 stays, so people can find the account by it (L, 2026-12-08).
 */
export const OFF_PLATFORM = /小鹿出游|小出游|openstreetmap|\bOSM\b|https?:|www\.|\b[\w-]+\.(de|com|org|net|eu|info|land)\b|allo\s*outings|浏览器|网站|官网|网页|网址|链接|搜索框|输入编号|编号|二维码|扫码|小程序|公众号|微信|抖音|淘宝|私信我|主页链接|可以搜|搜索后/i;

/** Every off-platform phrase in a set's title, caption and cards (search boxes and codes included). */
export function offPlatform(s: { title?: string; caption: string; sheets?: Sheet[]; cards?: Sheet[] }): string[] {
  const texts = [s.title ?? "", s.caption.replaceAll(`#${BRAND_TAG}`, ""), ...(s.sheets ?? s.cards ?? []).flatMap((c) => [
    c.tag, c.title, ...(c.lines ?? []), ...(c.rows ?? []).flatMap((r) => [r.when, r.name]), c.note, c.search, c.code ? `编号${c.code}` : "", c.foot, c.brand,
  ])].filter((t): t is string => !!t);
  const found = new Set<string>();
  for (const t of texts) {
    const g = new RegExp(OFF_PLATFORM.source, "gi");
    for (const m of t.matchAll(g)) found.add(m[0]);
  }
  return [...found];
}

// ---------- hand-written sets ----------

/**
 * posts/<id>.yaml. `code`: POST_CODE, what the admin's Posts panel searches for; `until`: the last day it is listed;
 * `label`: the admin's own name for the post, shown after its code and searched, never posted (L, 2026-11-21: fixed
 * words such as "搞笑 带娃" in it find a kind of post later; the Rednote title stays `title`).
 */
export interface SetFile { code?: string; label?: string; title: string; caption: string; tags?: string[]; until?: string; cards: Sheet[] }

/** A post's code: four letters or digits without the look-alikes 0/O, 1/I/L, easy to type on a phone. */
export const POST_CODE = /^[A-HJKMNP-Z2-9]{4}$/;

export function fileSet(id: string, f: SetFile): XhsSet {
  return { id, title: f.title, caption: [f.caption.trim(), "", hashtags(f.tags ?? [])].join("\n").trim(), sheets: f.cards };
}

/** Problems with a set file, so a typo fails the tests rather than drawing a broken card. */
export function checkSetFile(f: SetFile): string[] {
  const out: string[] = [];
  if (f.code !== undefined && !POST_CODE.test(String(f.code))) out.push(`code ${f.code} must be 4 letters or digits, without 0, O, 1, I or L`);
  if (f.label !== undefined && (typeof f.label !== "string" || !f.label.trim())) out.push("label must be text");
  if ([...(f.title ?? "")].length > 20) out.push(`title has ${[...f.title].length} characters; Rednote allows 20`);
  if (!f.caption?.trim()) out.push("caption is empty");
  const off = offPlatform(f);
  if (off.length) out.push(`points off Rednote (${off.join(", ")}); Rednote throttles that`);
  if (!f.cards?.length || f.cards.length > 18) out.push("needs 1 to 18 cards");
  for (const [i, c] of (f.cards ?? []).entries()) {
    if (!TONES.includes(c.tone)) out.push(`card ${i + 1}: tone must be one of ${TONES.join(", ")}`);
    if (!c.title) out.push(`card ${i + 1}: no title`);
  }
  return out;
}

// ---------- city alerts ----------

/** One confirmed city alert (src/lib/alerts.ts) as the Rednote set the admin offers: facts and what to watch for, no reassurance. */
export interface AlertFacts {
  id: string; city: string; day: string; until?: string; from?: string; to?: string; kind: string;
  type?: string; expected?: number; where?: string; route?: string; lines?: string[];
  line: { zh: string }; about?: { zh: string }; points?: { zh: string[] };
}

const TYPE_ZH: Record<string, string> = {
  demonstration: "集会", march: "游行", police_operation: "警方行动", closure: "封路",
  strike: "罢工", evacuation: "疏散", crowd_event: "大型活动", other: "出行提醒",
};
/** "约1.5万人", "约800人" */
export const peopleZh = (n: number) => `约${n >= 10000 ? `${Number((n / 10000).toFixed(1))}万` : n}人`;

const dayZh = dayIso;
/** An alert note's title, at most 20 characters, always ending in the ISO day: "科隆集会出行提醒｜2026-10-31". */
function alertTitle(townZh: string, typeZh: string, day: string): string {
  const type = typeZh === "出行提醒" ? "" : typeZh;
  return [`${townZh}${type}出行提醒｜${day}`, `${townZh}${type}提醒｜${day}`, `${townZh}${type}｜${day}`, `${townZh}｜${day}`]
    .find((t) => [...t].length <= 20) ?? `${townZh}｜${day}`;
}
/** Where the facts come from, as a parent would say it. */
const SOURCE_ZH: Record<string, string> = { police_notice: "警方通告", assembly: "警方集会登记", transit: "交通公司通知", strike: "官方通知" };
/** What to watch for, by kind. Plain advice, never "no need to worry". */
const WATCH_ZH: Record<string, string[]> = {
  transit: ["出门前在交通 App 里查一下线路和时刻", "预留更多时间，或者换个出行方式"],
  strike: ["出门前在交通 App 里查一下线路和时刻", "幼儿园、学校是否受影响，请看各自的通知"],
  default: ["附近道路可能封闭，电车和公交可能改道，出门前查一下交通 App", "人多的地方看好孩子，约好走散后在哪里碰头"],
};

/** "10月31日周六 14:00–18:00", or the days when it lasts several. */
export const alertWhen = (a: AlertFacts) =>
  [a.until ? `${dayZh(a.day)}–${dayZh(a.until)}` : dayZh(a.day), a.from ? (a.to ? `${a.from}–${a.to}` : `${a.from}起`) : ""].filter(Boolean).join(" ");

const LINKISH = /https?:|www\.|\b[\w-]+\.(de|com|org|net|eu|info)\b/i;

export function alertSet(a: AlertFacts, townZh: string): XhsSet {
  const watch = WATCH_ZH[a.kind === "police_notice" || a.kind === "assembly" ? (a.type === "strike" ? "strike" : "default") : a.kind] ?? WATCH_ZH.default;
  const source = SOURCE_ZH[a.kind] ?? "官方通知";
  const when = alertWhen(a);
  const typeZh = TYPE_ZH[a.type ?? ""] ?? "出行提醒";
  // The facts a parent checks first, each on its own line, with German names kept as they are.
  const facts = [
    a.where ? `地点：${a.where}` : "",
    a.route ? `路线：${a.route}` : "",
    a.expected ? `预计人数：${peopleZh(a.expected)}` : "",
    a.lines?.length ? `受影响线路：${a.lines.join("、")}` : "",
  ].filter(Boolean);
  // Rednote punishes links, so a key point that carries a web address stays on the site only.
  const points = (a.points?.zh ?? []).filter((p) => !LINKISH.test(p));
  const sheets: Sheet[] = [
    { tone: "ink", tag: `${townZh} · 出行提醒`, title: `${townZh}\n${typeZh}`, big: true,
      lines: [when, ...(a.expected ? [`预计${peopleZh(a.expected)}`] : [])], foot: `信息来自${source}` },
    // Long background or many key points go on to a further card rather than being cut off.
    ...pageLines([a.line.zh, ...(a.about?.zh ? [a.about.zh] : [])])
      .map((lines): Sheet => ({ tone: "paper", tag: when, title: "发生什么", lines, foot: `信息以${source}为准` })),
    ...(facts.length || points.length ? pageLines([...facts, ...points]) : [])
      .map((lines): Sheet => ({ tone: "paper", tag: `${townZh} · ${typeZh}`, title: "具体信息", lines })),
    { tone: "gold", tag: "注意事项", title: "带娃出门前", lines: [...watch, "有更多消息，欢迎在评论区补充"] },
  ];
  const caption = [
    `⚠️ ${townZh}${typeZh === "出行提醒" ? "" : typeZh}出行提醒`,
    `🕑 ${when}`,
    ...facts.map((f) => `📍${f}`),
    "",
    a.line.zh,
    ...(a.about?.zh ? ["", a.about.zh] : []),
    ...(points.length ? ["", "具体信息：", ...points.map((p) => `· ${p}`)] : []),
    "",
    "注意事项：",
    ...watch.map((w) => `· ${w}`),
    "",
    `信息来自${source}，以官方最新消息为准。有更多消息，欢迎在评论区补充👇`,
    "",
    hashtags(["德国带娃", `${townZh}带娃`, townZh, "出行提醒", "德国生活", "德国妈妈", "德国爸爸"]),
  ].join("\n");
  return { id: `alert-${townSlug(a.city)}-${a.day}-${a.id.slice(-6)}`, title: alertTitle(shortZh(townZh), typeZh, a.day), caption, sheets };
}
