import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { codeOf, normCode } from "../src/lib/rednote-code.ts";
import { alertSet, alertWhen, checkSetFile, dropGermanNote, offPlatform, organiserOf, rednoteAccountOf, codesOf, fileSet, fitTitle, lines, POST_CODE, sheetSvg, weeklySet, weeklyTitle } from "../src/lib/rednote.ts";
import { checkPosts, postJson, readPosts } from "../scripts/posts.mts";
import type { Edition } from "../src/lib/weekend.ts";

const edition: Edition = {
  town: "Köln", slug: "koeln", weekend: "2026-10-31", week: 44, published_at: "2026-10-30T05:00:00Z", by: "ai",
  weather: [{ day: "2026-10-31", code: 61, max: 11, rain: 80 }, { day: "2026-11-01", code: 1, max: 13, rain: 10 }],
  picks: [
    { id: "ck-evt-1", type: "event", title: "MINTköln 2026: Aktionstag", venue: "Interim Zentralbibliothek, Hohe Straße 68-82", days: ["2026-10-31"], time: "10 bis 15 Uhr", free: true, indoor: true,
      label: { de: "MINTköln Aktionstag", zh: "MINTköln 科学日" }, why: { de: "Letzter Tag.", zh: "科隆科学节最后一天。" } },
    { id: "osm-n1", type: "place", title: "Lindenthaler Tierpark", district: "Lindenthal", days: [], kind: "zoo", free: true },
  ],
};
const kindName = (k: string) => ({ zoo: "动物园和动物" })[k] ?? k;

test("codes are town letter, Saturday's day and pick number", () => {
  assert.equal(codeOf("koeln", "2026-10-31", 1), "K31-2");
  assert.equal(codeOf("berlin", "2026-11-07", 0), "B07-1");
  assert.equal(codeOf("bonn", "2026-11-07", 2), "BN07-3");
  assert.equal(codeOf("essen", "2026-11-07", 0), "E07-1");
  assert.equal(codeOf("aachen", "2026-11-07", 4), "A07-5");
  assert.equal(codeOf("stuttgart", "2026-11-28", 0), "S28-1");
});

test("typed codes are read loosely", () => {
  for (const typed of ["K31-2", "k31-2", " k 31 2 ", "K31–2", "k312"]) assert.equal(normCode(typed), "K31-2", typed);
  assert.equal(normCode("b7-1"), "B07-1");
  assert.equal(normCode("bn07-3"), "BN07-3");
  for (const typed of ["Kino", "31-2", "spielplatz", "K31-"]) assert.equal(normCode(typed), null, typed);
});

test("the weekly set has a cover, a card per pick and a closing card", () => {
  const s = weeklySet(edition, { townZh: "科隆", kindName });
  assert.equal(s.id, "koeln-2026-10-31");
  assert.equal(s.sheets.length, edition.picks.length + 2);
  assert.deepEqual(s.sheets.map((x) => x.code), [undefined, undefined, undefined, undefined], "no code to type in elsewhere");
  assert.equal(s.sheets[1].title, "MINTköln 科学日");
  assert.ok(s.sheets[1].lines!.includes("德语原名：MINTköln 2026: Aktionstag"));
  assert.match(s.sheets[2].tag!, /随时可去 · 动物园和动物 · 免费/);
  assert.match(s.caption, /①【周六 10:00–15:00】MINTköln 科学日，Interim Zentralbibliothek（免费）$/m);
  assert.match(s.caption, /天气：周六 有雨 11°/);
  assert.match(s.caption, /2026-10-31（周六）– 2026-11-01（周日）/);
  assert.ok(s.sheets[0].lines!.includes("2026-10-31（周六） –") && s.sheets[0].lines!.includes("2026-11-01（周日）"), "the cover carries the dates with the year");
  assert.match(s.sheets[1].tag!, /^2026-10-31 周六 10:00–15:00 · 免费/, "an event card's tag carries its day with the year");
  const busy = weeklySet({ ...edition, picks: [{ ...edition.picks[0], time: "10:00 bis 11:30 Uhr", book: true, days: ["2026-10-31"] }] }, { townZh: "科隆", kindName });
  assert.match(busy.sheets[1].tag!, /^2026-10-31 10:00–11:30 · 免费 · 需预约$/, "a long tag drops the weekday, never the date");
  const dus = weeklySet(edition, { townZh: "杜塞尔多夫", kindName });
  assert.equal(dus.sheets[0].title, "杜塞尔多夫\n这周末带娃去哪玩", "pictures carry the full name");
  assert.match(dus.caption, /^杜塞尔多夫这周末适合带娃/);
  assert.equal(dus.title, "杜塞周末带娃去哪｜2026-10-31", "the note title uses the short name");
  assert.match(dus.caption, /#杜塞尔多夫带娃/, "hashtags keep the full name people search");
  const two = weeklySet({ ...edition, picks: [{ ...edition.picks[0], days: ["2026-11-01", "2026-10-31"] }] }, { townZh: "科隆", kindName });
  assert.match(two.sheets[1].tag!, /^2026-10-31、11-01 /);
  assert.match(s.caption, /#科隆带娃/);
  assert.doesNotMatch(s.caption + JSON.stringify(s.sheets), /https?:|allo\.land/);
});

test("weekly and alert sets never send readers off Rednote (throttled as 推广其他平台, 2026-12-08)", () => {
  const s = weeklySet(edition, { townZh: "科隆", kindName });
  assert.deepEqual(offPlatform(s), []);
  assert.ok(s.sheets.every((c) => !c.search && !c.code), "no search box, no code");
  assert.match(s.caption, /评论区/);
  for (const svg of s.sheets.map((c) => sheetSvg(c, "1/4"))) assert.doesNotMatch(svg, /小鹿出游|Allo Outings|OpenStreetMap|浏览器|网站/, "no name, logo or source on the pictures");
  const a = alertSet({ id: "rec_abc123def456", city: "Köln", day: "2026-10-31", kind: "police_notice", line: { zh: "游行。" } }, "科隆");
  assert.deepEqual(offPlatform(a), []);
  for (const bad of ["浏览器搜索「小鹿出游 Allo Outings」", "在网站搜索框输入编号 K31-2", "outings.allo.land", "加微信"]) {
    assert.notDeepEqual(offPlatform({ caption: bad }), [], bad);
  }
  assert.deepEqual(offPlatform({ caption: "#小鹿出游 #德国带娃 评论区聊聊～" }), [], "our own hashtag stays, so people find the account");
  assert.notDeepEqual(offPlatform({ caption: "c", cards: [{ tone: "ink", title: "x", foot: "带娃日常 · 小鹿出游" }] }), [], "but not the name on a picture");
  assert.notDeepEqual(offPlatform({ caption: "c", cards: [{ tone: "ink", title: "x", foot: "© OpenStreetMap 贡献者" }] }), []);
  assert.match(checkSetFile({ title: "t", caption: "c", cards: [{ tone: "ink", title: "x", search: "小鹿出游 Allo Outings" }] }).join(), /points off Rednote/);
});

test("codes open the pick's page in any language", () => {
  assert.deepEqual(codesOf(edition), { "K31-1": "termine/ck-evt-1/", "K31-2": "orte/osm-n1/" });
});

test("the note's title stays within Rednote's 20 characters", () => {
  assert.equal(weeklyTitle("科隆", "2026-10-31"), "科隆周末带娃去哪｜2026-10-31");
  assert.equal(weeklyTitle("杜塞尔多夫", "2026-11-14"), "杜塞周末带娃去哪｜2026-11-14");
  assert.equal(weeklyTitle("巴特明斯特艾菲尔小镇", "2026-11-14"), "巴特明斯特艾菲尔小镇带娃｜11-14", "the year goes only when it can't fit");
  assert.equal(weeklyTitle("慕尼黑", "2026-11-14"), "慕尼黑周末带娃去哪｜2026-11-14");
  for (const town of ["科隆", "波恩", "柏林", "慕尼黑", "法兰克福", "汉堡", "杜塞尔多夫", "门兴格拉德巴赫"]) {
    const t = weeklyTitle(town, "2026-12-12");
    assert.ok([...t].length <= 20, t);
    assert.ok(t.endsWith("2026-12-12"), `every town's title carries the date with the year: ${t}`);
  }
});

test("closing punctuation never starts a line", () => {
  for (const l of lines("孩子喝热的Kinderpunsch，大人常喝Glühwein。在威斯特法伦叫Stutenkerl，有的地方吃Martinsbrezel。", 18)) {
    assert.doesNotMatch(l, /^[，。、]/);
  }
});

test("titles shrink before they wrap and keep forced breaks", () => {
  assert.equal(fitTitle("LeseWelten 阅读时光", 888, [[96, 1], [84, 1], [84, 2]]).lines.length, 1);
  assert.deepEqual(fitTitle("科隆带娃\n周末去哪", 888, [[150, 2]]).lines, ["科隆带娃", "周末去哪"]);
});

test("every card draws as an SVG", () => {
  const s = weeklySet(edition, { townZh: "科隆", kindName });
  for (const sheet of s.sheets) assert.match(sheetSvg(sheet, "1/4"), /^<svg [^>]+width="1080" height="1440"/);
});

// Topic posts live on the rednote-posts branch (scripts/posts.mts); main keeps two of them as fixtures.
const posts = readPosts("tests/fixtures/posts");

test("topic posts are complete, carry no links and each has its own code", () => {
  assert.ok(posts.length > 0);
  assert.deepEqual(checkPosts(posts, "tests/fixtures/posts"), []);
  for (const p of posts) assert.match(fileSet(p.id, p).caption, /#/);
});

test("a post without a code, with a shared one or a look-alike letter is refused", () => {
  const card = { tone: "paper" as const, title: "x" };
  const base = { title: "t", caption: "c", cards: [card] };
  assert.match(checkPosts([{ ...base, id: "a" }]).join(), /needs a code/);
  assert.match(checkPosts([{ ...base, id: "a", code: "AB2C" }, { ...base, id: "b", code: "AB2C" }]).join(), /already used by a/);
  assert.match(checkPosts([{ ...base, id: "a", code: "AB0C" }]).join(), /without 0, O/);
  assert.ok(POST_CODE.test("TK9C") && !POST_CODE.test("tk9c") && !POST_CODE.test("TK9CX"));
});

test("post.json names the pictures in order, with the hashtags in the caption", () => {
  const p = posts.find((x) => x.id === "weihnachten-spielzeug")!;
  const j = postJson(p, "2026-11-12T15:00:00.000Z");
  assert.equal(j.code, "TK9C");
  assert.equal(j.pictures.length, p.cards.length);
  assert.equal(j.pictures[0], "weihnachten-spielzeug-1.png");
  assert.match(j.caption, /\n#小鹿出游 #/);
});

test("a post's label goes into post.json for the admin, apart from the Rednote title", () => {
  const base = { id: "a", code: "AB2C", title: "娃崩溃的理由", caption: "c", cards: [{ tone: "paper" as const, title: "x" }] };
  const j = postJson({ ...base, label: " 搞笑 带娃 · 崩溃理由 " }, "2026-11-21T20:00:00.000Z");
  assert.equal(j.label, "搞笑 带娃 · 崩溃理由");
  assert.equal(j.title, "娃崩溃的理由");
  assert.equal("label" in postJson(base, "2026-11-21T20:00:00.000Z"), false);
  assert.match(checkPosts([{ ...base, label: "" }]).join(), /label must be text/);
});

test("codes posted before 2026-12-08 keep opening their pick when another dropped out", () => {
  const live = { ...edition, picks: edition.picks.slice(1) };
  assert.deepEqual(codesOf(live, ["K31-2"]), { "K31-2": "orte/osm-n1/" });
});

test("the last line is never one or two lone characters", () => {
  const l = lines("傍晚天黑后集合，通常在17点到18点之间。", 18);
  assert.ok([...l.at(-1)!].length > 3, l.join("|"));
});

test("captions speak to mums and dads alike", () => {
  const weekly = weeklySet(edition, { townZh: "科隆", kindName }).caption;
  const sets = posts.map((p) => fileSet(p.id, p).caption);
  for (const caption of [weekly, ...sets]) {
    assert.equal(caption.includes("#德国妈妈"), caption.includes("#德国爸爸"), caption.slice(-80));
  }
});

test("every caption carries our own #小鹿出游 tag first", () => {
  const weekly = weeklySet(edition, { townZh: "科隆", kindName }).caption;
  const sets = posts.map((p) => fileSet(p.id, p).caption);
  for (const caption of [weekly, ...sets]) {
    assert.match(caption, /\n#小鹿出游 #/, caption.slice(-80));
    assert.equal(caption.split("#小鹿出游").length, 2);
  }
});

test("a space between Chinese and Latin stays in the wrapped lines", () => {
  const l = lines("在浏览器里搜索「小鹿出游 Allo\u00a0Outings」，再在网站的搜索框输入卡片右下角的编号，就能直接打开那个活动。", 15.5);
  assert.ok(l.join("").includes("小鹿出游 Allo") || l.some((x) => x.endsWith("小鹿出游")), l.join("|"));
  assert.ok(!l.join("|").includes("小鹿出游Allo"));
  assert.ok(l.some((x) => x.includes("Allo Outings")), "the brand stays on one line");
  assert.deepEqual(lines("喝热的Kinderpunsch。", 40), ["喝热的Kinderpunsch。"], "no space is added where there was none");
});


test("a confirmed city alert becomes a set: facts, what to watch for, an invitation to add more, no link", () => {
  const alert = { id: "rec_abc123def456", city: "Köln", day: "2026-10-31", from: "14:00", to: "18:00", kind: "police_notice", line: { zh: "莱茵河岸大型游行，道路封闭，电车改道。" } };
  const s = alertSet(alert, "科隆");
  assert.equal(s.id, "alert-koeln-2026-10-31-def456");
  assert.equal(s.title, "科隆出行提醒｜2026-10-31");
  assert.equal(alertSet({ ...alert, city: "Düsseldorf", type: "demonstration" }, "杜塞尔多夫").title, "杜塞集会出行提醒｜2026-10-31");
  assert.ok([...s.title].length <= 20);
  assert.equal(alertWhen(alert), "2026-10-31（周六） 14:00–18:00");
  assert.equal(alertWhen({ ...alert, until: "2026-11-01", from: undefined }), "2026-10-31（周六）–2026-11-01（周日）");
  assert.equal(s.sheets.length, 3);
  assert.ok(s.sheets[1].lines?.includes(alert.line.zh));
  assert.match(s.caption, /评论区补充/);
  assert.ok(s.caption.includes(alert.line.zh));
  assert.ok(s.caption.split("\n").at(-1)!.startsWith("#小鹿出游 "));
  assert.doesNotMatch(s.caption + JSON.stringify(s.sheets), /不用紧张|不用担心|https?:|allo\.land/);
  assert.deepEqual(checkSetFile({ title: s.title, caption: s.caption, cards: s.sheets }), []);
  for (const sheet of s.sheets) assert.match(sheetSvg(sheet), /^<svg/);
  // With the facts from the page: a type in the title, a card with place, route, size and lines, the key points.
  const rich = alertSet({ ...alert, type: "march", expected: 15000, route: "Deutzer Brücke – Heumarkt", lines: ["KVB 1", "KVB 7"],
    about: { zh: "X 倡议组织的游行。" }, points: { zh: ["莱茵河岸封闭"] } }, "科隆");
  assert.equal(rich.title, "科隆游行出行提醒｜2026-10-31");
  assert.equal(rich.sheets.length, 4);
  assert.deepEqual(rich.sheets[2].lines, ["路线：Deutzer Brücke – Heumarkt", "预计人数：约1.5万人", "受影响线路：KVB 1、KVB 7", "莱茵河岸封闭"]);
  assert.match(rich.caption, /X 倡议组织的游行。/);
  assert.match(rich.caption, /📍预计人数：约1\.5万人/);
  // Long background and many points go on to further cards, whole; a point with a web address stays off Rednote.
  const long = "警方表示，集会的主题是教育、义务兵役和可负担的生活，组织者预计会有很多年轻人参加，集会结束后可能转为游行。";
  const big = alertSet({ ...alert, type: "demonstration", where: "Konrad-Adenauer-Ufer", about: { zh: long.repeat(6) },
    points: { zh: [long, long, long, long, long, "更多交通信息：hamburg.de/verkehr/polizeimeldungen"] } }, "科隆");
  const titles = big.sheets.map((sh) => sh.title);
  assert.deepEqual(titles.slice(1, -1).map((t) => t.slice(0, 2)), ["发生", "发生", "具体", "具体"]);
  assert.equal(big.sheets.filter((sh) => sh.title === "发生什么").flatMap((sh) => sh.lines).join("").includes(long.repeat(6)), true, "nothing lost");
  for (const sh of big.sheets) for (const l of sh.lines ?? []) assert.ok(lines(l, 18.4).length <= 3, l);
  assert.doesNotMatch(big.sheets.map((sh) => sheetSvg(sh)).join("") + big.caption, /…|hamburg\.de/);
  // A transit strike gets transit advice.
  assert.match(alertSet({ ...alert, kind: "strike" }, "科隆").caption, /交通 App/);
});

test("the Chinese font has every character the alert cards always show", () => {
  const have = new Set(readFileSync("design/og/zh-chars.txt", "utf8").trim());
  const s = alertSet({ id: "x", city: "Köln", day: "2026-11-02", kind: "assembly", line: { zh: "" } }, "科隆");
  const fixed = alertSet({ id: "x", city: "Köln", day: "2026-11-02", kind: "strike", line: { zh: "" } }, "科隆");
  const typed = ["demonstration", "march", "police_operation", "closure", "strike", "evacuation", "crowd_event", "other"]
    .map((type) => alertSet({ id: "x", city: "Köln", day: "2026-11-02", kind: "police_notice", type, expected: 15000, where: "-", route: "-", lines: ["1"], line: { zh: "" } }, "科隆"));
  const missing = [...new Set([...(JSON.stringify(s.sheets) + JSON.stringify(fixed.sheets) + JSON.stringify(typed.map((x) => x.sheets)))].filter((c) => c.charCodeAt(0) >= 0x2e80 && !have.has(c)))];
  assert.deepEqual(missing, []);
});

test("event cards name the organiser and where tickets come from, so parents can look it up (L, 2026-12-09)", () => {
  assert.equal(organiserOf("Berliner Philharmoniker Kinder und Familie", "Philharmonie Berlin, Herbert-von-Karajan-Straße 1"), "Berliner Philharmoniker");
  assert.equal(organiserOf("Münchner Stadtbibliothek: Veranstaltungen für Kinder", "Stadtbibliothek Neuhausen"), "Münchner Stadtbibliothek");
  assert.equal(organiserOf("Stiftung Planetarium Berlin Termine", "Zeiss-Großplanetarium"), "Stiftung Planetarium Berlin");
  assert.equal(organiserOf("Veranstaltungen der Bundesstadt Bonn", "Brückenforum Bonn"), "", "a city calendar runs nothing");
  assert.equal(organiserOf("koeln.de Veranstaltungen", "x"), "", "a listing site is never named");
  assert.equal(organiserOf("Oper Frankfurt für Kinder und Familien", "Oper Frankfurt"), "", "the venue again says nothing new");
  const s = weeklySet(edition, { townZh: "科隆", kindName, sourceOf: () => "Berliner Philharmoniker Kinder und Familie" });
  assert.ok(s.sheets[1].lines!.includes("主办：Berliner Philharmoniker"));
  assert.match(s.caption, /主办 Berliner Philharmoniker/);
  assert.deepEqual(offPlatform(s), []);
  const paid = weeklySet({ ...edition, picks: [{ ...edition.picks[0], free: false }] }, { townZh: "科隆", kindName });
  assert.ok(paid.sheets[1].lines!.some((l) => l.includes("门票先搜主办方确认")));
});

test("how much German it needs is a small chip, not a sentence (L, 2026-12-09)", () => {
  assert.equal(dropGermanNote("经典亲子音乐会，周六周日15点举行，几乎不需要德语。"), "经典亲子音乐会，周六周日15点举行。");
  assert.equal(dropGermanNote("全家一起捏制陶土作品，无需德语基础，是很棒的周六下午活动。"), "全家一起捏制陶土作品，是很棒的周六下午活动。");
  assert.equal(dropGermanNote("周五16–17点，免费室内阅读活动，主要使用德语。"), "周五16–17点，免费室内阅读活动。");
  const s = weeklySet({ ...edition, picks: [{ ...edition.picks[0], language: "none" }] }, { townZh: "科隆", kindName });
  assert.equal(s.sheets[1].lang, "none");
  assert.match(sheetSvg(s.sheets[1], "2/3"), />无需德语</, "the chip says it in plain words");
});

test("an organiser with its own Rednote account is named, so readers can search it there (L, 2026-12-09)", () => {
  assert.equal(rednoteAccountOf("V.A.M Kulturzentrum", ""), "V.A.M音乐艺术");
  assert.equal(rednoteAccountOf("x", "Vamart Essen, Hachestraße 1"), "V.A.M音乐艺术");
  assert.equal(rednoteAccountOf("Oper Köln", "Staatenhaus"), "");
  const s = weeklySet({ ...edition, picks: [{ ...edition.picks[0], venue: "V.A.M Kulturzentrum, Essen" }] }, { townZh: "埃森", kindName });
  assert.ok(s.sheets[1].lines!.includes("主办小红书：V.A.M音乐艺术"));
  assert.match(s.caption, /主办小红书「V\.A\.M音乐艺术」/);
  assert.deepEqual(offPlatform(s), []);
});
