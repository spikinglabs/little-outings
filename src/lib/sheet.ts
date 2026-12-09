// One 1080×1440 picture card as SVG: the Rednote sets (src/lib/rednote.ts, PNG at build) and the
// "share as picture" card of event and place pages (src/scripts/share-card.ts draws it in the browser).
// The Instagram cards (src/lib/instagram.ts) are the same cards at 1080×1350.
// Plain TypeScript with no Node or DOM, so it runs in tests, at build and in the page.
import { UI_ICON } from "./icons.ts";
import { textEm, wrap } from "./og.ts";

export const XHS = { w: 1080, h: 1440 } as const;
/** Instagram's tallest feed picture, 4:5. */
export const IG = { w: 1080, h: 1350 } as const;

/** One card. `title` may hold "\n" to break it on purpose. */
export interface Sheet {
  /** gold, paper and ink are the house colours; the others are for seasonal sets (Christmas red and green, and three pastels). */
  tone: Tone;
  tag?: string;
  title: string;
  /** Lines under the title, each wrapped on its own. */
  lines?: string[];
  /** One sentence set apart below the lines: why it's a good pick. */
  note?: string;
  /** A search box picture with this text: how to find the site. */
  search?: string;
  code?: string;
  foot?: string;
  /** The big cover title; by default gold cards without a code have it. */
  big?: boolean;
  /** A short list in two columns under the title: "Sat 10:00" | the name, which may take two rows. */
  rows?: { when: string; name: string }[];
  /** The name next to the logo, which is drawn only with one (Rednote cards have neither). */
  brand?: string;
  /** How much German it needs, as a small speech chip after the tag: DE, EN, or a tick for none (L, 2026-12-09). */
  lang?: "none" | "en" | "de";
}

/** The language chip's width, so a tag can leave room for it. */
export const LANG_CHIP = 132;

// ---------- drawing ----------

const C = {
  gold: { bg: "#ffcc00", ink: "#17191b", soft: "#3d4146", tagBg: "#17191b", tagInk: "#ffcc00", rule: "#17191b" },
  paper: { bg: "#fbfaf6", ink: "#17191b", soft: "#4a4f55", tagBg: "#17191b", tagInk: "#ffcc00", rule: "#dddbd5" },
  ink: { bg: "#17191b", ink: "#ffffff", soft: "#c9cbcf", tagBg: "#ffcc00", tagInk: "#17191b", rule: "#3a3d41" },
  red: { bg: "#b3122e", ink: "#ffffff", soft: "#f6dde1", tagBg: "#ffcc00", tagInk: "#17191b", rule: "#d9566c" },
  green: { bg: "#1e5b3a", ink: "#ffffff", soft: "#d6eadc", tagBg: "#ffcc00", tagInk: "#17191b", rule: "#4d8a66" },
  rose: { bg: "#ffe3e8", ink: "#17191b", soft: "#4a4f55", tagBg: "#b3122e", tagInk: "#ffffff", rule: "#f2b8c3" },
  sky: { bg: "#dcecff", ink: "#17191b", soft: "#4a4f55", tagBg: "#1d4f91", tagInk: "#ffffff", rule: "#a9c8ee" },
  mint: { bg: "#dcf3e4", ink: "#17191b", soft: "#4a4f55", tagBg: "#1e5b3a", tagInk: "#ffffff", rule: "#a6d9b8" },
} as const;
export type Tone = keyof typeof C;
export const TONES = Object.keys(C) as Tone[];
const BLAU = "#1d4f91";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const font = (s: string) => `font-family="${/[⺀-￯]/.test(s) ? "Noto Sans SC" : "Atkinson Hyperlegible"}"`;
const text = (x: number, y: number, s: string, size: number, fill: string, weight = 400, extra = "") =>
  `<text x="${x}" y="${y}" ${font(s)} font-size="${size}" font-weight="${weight}" fill="${fill}"${extra}>${esc(s)}</text>`;

// Chinese punctuation that may not start a line: it moves to the end of the line before.
const CLOSING = /^[，。、；：！？）】」』》%]/;

/** wrap() from og.ts, keeping closing punctuation off the start of a line. */
export function lines(text: string, maxEm: number): string[] {
  const out = wrap(text, maxEm);
  for (let i = 1; i < out.length; i++) {
    while (CLOSING.test(out[i])) { out[i - 1] += out[i][0]; out[i] = out[i].slice(1); }
  }
  // No last line of one or two characters ("间。"): it takes two more Chinese characters from the line above.
  const n = out.length;
  if (n > 1 && [...out[n - 1].replace(/[，。、；：！？）」』》]/g, "")].length <= 2) {
    const prev = [...out[n - 2]];
    if (prev.length > 4 && prev.slice(-2).every((c) => /[\u4e00-\u9fff]/.test(c))) {
      out[n - 1] = prev.slice(-2).join("") + out[n - 1];
      out[n - 2] = prev.slice(0, -2).join("");
    }
  }
  return out.filter(Boolean);
}

/** The title's size and lines: the first [size, most lines] that fits; forced breaks ("\n") stay. */
export function fitTitle(title: string, width: number, sizes: [number, number][]): { size: number; lines: string[] } {
  const split = (size: number) => title.split("\n").flatMap((part) => lines(part, width / size));
  for (const [size, max] of sizes) {
    const l = split(size);
    if (l.length <= max && l.every((x) => textEm(x) * size <= width)) return { size, lines: l };
  }
  const [size, max] = sizes[sizes.length - 1];
  const l = split(size);
  return { size, lines: l.length > max ? [...l.slice(0, max - 1), `${l[max - 1]}…`] : l };
}

// Where the lines of a paper card with a tag and a one-line title start, and where they must stop (as in sheetSvg).
const SMALL = 46, LH = SMALL * 1.45, TOP = 150 + 74 + 70 + 96 * 1.22 + 40, FLOOR = XHS.h - 96 - 92 - 60;

/**
 * `items` spread over as many cards (tag, one-line title) as they need, so nothing is cut: sheetSvg shows at
 * most 3 rows of each line, so a longer one is split into pieces of 3 rows first.
 */
export function pageLines(items: string[]): string[][] {
  const maxEm = ((XHS.w - 192) / SMALL) * 0.96;
  const glue = (a: string, b: string) => a + (/[A-Za-z0-9.,;:)]$/.test(a) && /^[A-Za-z0-9(]/.test(b) ? " " : "") + b;
  const pages: string[][] = [[]];
  let y = TOP;
  for (const item of items) {
    const rows = lines(item, maxEm);
    for (let at = 0; at < rows.length; at += 3) {
      const piece = rows.slice(at, at + 3);
      const height = piece.length * LH + 10;
      if (y + height > FLOOR && pages[pages.length - 1].length) { pages.push([]); y = TOP; }
      pages[pages.length - 1].push(piece.reduce(glue));
      y += height;
    }
  }
  return pages;
}

/** One card as SVG; `page` is "2/7". */
export function sheetSvg(s: Sheet, page?: string, size: { w: number; h: number } = XHS): string {
  const c = C[s.tone];
  const { w, h } = size;
  const x = 96, width = w - 2 * x;
  const out: string[] = [];
  let y = 150;
  if (page) out.push(text(w - x, 118, page, 30, c.soft, 700, ` text-anchor="end"`));
  if (s.tag || s.lang) {
    const size = 38, tw = s.tag ? Math.min(textEm(s.tag) * size * 1.08 + 60, width - (s.lang ? LANG_CHIP + 16 : 0)) : 0;
    if (s.tag) {
      out.push(`<rect x="${x}" y="${y}" width="${tw}" height="74" rx="10" fill="${c.tagBg}"/>`);
      out.push(text(x + 26, y + 50, s.tag, size, c.tagInk, 700));
    }
    if (s.lang) {
      // A speech bubble outline with DE / EN in it, or a tick when no German is needed.
      const cx = x + (tw ? tw + 16 : 0);
      out.push(`<rect x="${cx}" y="${y}" width="${LANG_CHIP}" height="74" rx="10" fill="none" stroke="${c.tagBg}" stroke-width="4"/>`);
      out.push(`<g transform="translate(${cx + 14} ${y + 13}) scale(2)" fill="none" stroke="${c.ink}" stroke-width="2.2" stroke-linejoin="round">${UI_ICON.speech}</g>`);
      if (s.lang === "none") out.push(`<path d="M${cx + 76} ${y + 38} l12 12 l24 -26" fill="none" stroke="${c.ink}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`);
      else out.push(`<text x="${cx + 96}" y="${y + 50}" font-family="Barlow Semi Condensed" font-size="38" font-weight="700" fill="${c.ink}" text-anchor="middle">${s.lang === "en" ? "EN" : "DE"}</text>`);
    }
    y += 74 + 70;
  } else y += 40;

  const cover = s.big ?? (s.tone === "gold" && !s.code);
  const t = fitTitle(s.title, width, cover ? [[150, 2], [128, 3], [108, 3]] : [[96, 1], [84, 1], [72, 1], [84, 2], [72, 2], [62, 3], [62, 4]]);
  for (const l of t.lines) { y += t.size; out.push(text(x, y, l, t.size, c.ink, 700)); y += t.size * 0.22; }
  y += 40;

  const small = 46, lh = small * 1.45;
  // Text stops above the small print and brand at the bottom; a cut note ends in "…".
  const floor = h - 96 - 92 - 60;
  for (const line of s.lines ?? []) {
    for (const l of lines(line, (width / small) * 0.96).slice(0, 3)) {
      if (y + lh > floor) break;
      y += lh; out.push(text(x, y, l, small, c.soft));
    }
    y += 10;
  }
  if (s.rows?.length) {
    // A row that doesn't fit whole is left out, and the last line says how many more there are.
    const size = 38, rh = size * 1.3, whenW = 290, nameEm = ((width - whenW - 24) / size) * 0.96;
    const two = (all: string[]) => (all.length > 2 ? [all[0], `${all[1].replace(/[,.;:\s]+$/, "")}…`] : all);
    const shown: string[] = [];
    let i = 0;
    for (const r of s.rows) {
      const when = lines(r.when, (whenW / size) * 0.9).slice(0, 2), name = two(lines(r.name, nameEm));
      const n = Math.max(when.length, name.length);
      if (y + 16 + n * rh > floor - (i < s.rows.length - 1 ? rh + 16 : 0)) break;
      y += 16;
      when.forEach((l, k) => shown.push(text(x, y + (k + 1) * rh, l, size, c.ink, 700)));
      name.forEach((l, k) => shown.push(text(x + whenW + 24, y + (k + 1) * rh, l, size, c.soft)));
      y += n * rh;
      i++;
    }
    out.push(...shown);
    if (i < s.rows.length) { y += 16 + rh; out.push(text(x, y, `+ ${s.rows.length - i} more`, size, c.soft, 700)); }
  }
  if (s.search) {
    y += 50;
    const size = 52;
    out.push(`<rect x="${x}" y="${y}" width="${width}" height="116" rx="58" fill="#ffffff"/>`);
    out.push(`<circle cx="${x + 70}" cy="${y + 52}" r="20" fill="none" stroke="#5b6066" stroke-width="7"/><line x1="${x + 85}" y1="${y + 67}" x2="${x + 102}" y2="${y + 84}" stroke="#5b6066" stroke-width="7" stroke-linecap="round"/>`);
    out.push(text(x + 136, y + 76, s.search, size, "#17191b", 700));
    y += 116;
  }
  const noteSize = 50, noteLh = noteSize * 1.45;
  if (s.note && y + 66 + noteLh <= floor) {
    y += 46;
    out.push(`<rect x="${x}" y="${y}" width="${width}" height="4" fill="${c.rule}"/>`);
    y += 20;
    const all = lines(s.note, (width / noteSize) * 0.96);
    const fit = Math.min(5, all.length, Math.floor((floor - y) / noteLh));
    for (const [i, l] of all.slice(0, fit).entries()) {
      y += noteLh;
      out.push(text(x, y, i === fit - 1 && fit < all.length ? `${l.replace(/[，。、,.;:\s]+$/, "")}…` : l, noteSize, c.ink));
    }
  }

  // Bottom: the brand on the left, the code on the right, the small print above them.
  const base = h - 96;
  if (s.foot) out.push(text(x, base - 92, s.foot, 30, c.soft));
  // Rednote cards carry no logo or name: Rednote throttled notes for them as 推广其他平台 (L, 2026-12-08).
  // Pictures meant for other places (the page poster, Instagram) pass their brand.
  if (s.brand) {
    out.push(`<rect x="${x}" y="${base - 50}" width="60" height="60" rx="12" fill="${s.tone === "gold" ? "#ffffff" : "#ffcc00"}" stroke="#17191b" stroke-width="4"/>`);
    out.push(`<g transform="translate(${x + 11} ${base - 39}) scale(${38 / 24})" fill="none" stroke="#17191b" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${UI_ICON.brand}</g>`);
    out.push(text(x + 84, base - 4, s.brand, 44, c.ink, 700));
  }
  if (s.code) {
    const size = 56, cw = textEm(s.code) * size * 0.82 + 56;
    out.push(`<rect x="${w - x - cw}" y="${base - 66}" width="${cw}" height="88" rx="10" fill="${BLAU}"/>`);
    out.push(`<text x="${w - x - cw / 2}" y="${base - 2}" font-family="Barlow Semi Condensed" font-size="${size}" font-weight="700" fill="#ffffff" text-anchor="middle" letter-spacing="2">${esc(s.code)}</text>`);
  }
  const stripe = `<rect width="${w}" height="12" fill="#17191b"/><rect y="12" width="${w}" height="12" fill="#d1001f"/><rect y="24" width="${w}" height="12" fill="#ffcc00"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<rect width="${w}" height="${h}" fill="${c.bg}"/>${stripe}${out.join("")}</svg>`;
}
