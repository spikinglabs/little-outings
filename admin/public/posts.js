// Posts box: Rednote topic posts (Christmas markets, toy votes, St. Martin …), each with a four-character
// code and the label after it (its admin name, e.g. "搞笑 带娃 · …"; the Rednote title when it has none). Claude
// writes them in posts/ of the rednote-posts branch and the posts job draws them here within minutes of a push,
// without a site deploy (.github/workflows/posts.yml). The full list shows every post, 20 to a page, newest first
// (by the day it was made); it can be sorted other ways (post-list.js) and narrowed to running or ended posts.
// The search box narrows it by code, a word of the label or title or a date (e.g. 11-12 or 2026-12); an exact
// code opens that post straight away. Tapping a row opens the post below the list. "Post" hands the pictures to
// the phone's share menu (pick 小红书) and copies the title, then the caption; the Copy buttons copy either again.
// ?post=<code> opens one. A running post also has a short video (9:16, no sound, made by the same job): "Post
// video" hands it to the share menu the same way, or downloads it on a computer. Pick the music in the Rednote app.
// The sort and show choices are kept in this browser.
import { cardBox } from "./cards.js";
import { ended, listPage, madeOf, SHOWS, SORTS } from "./post-list.js";
const $ = (id) => document.getElementById(id);
const esc = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const code = (v) => String(v ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
const remembered = (key, list) => {
  try { const v = localStorage.getItem(key); return list.some((x) => x.id === v) ? v : list[0].id; } catch { return list[0].id; }
};
const remember = (key, v) => { try { localStorage.setItem(key, v); } catch { /* private mode */ } };

let open = code(new URLSearchParams(location.search).get("post")).slice(0, 4);
let query = open;
let sort = remembered("posts-sort", SORTS);
let shown = remembered("posts-show", SHOWS);
let page = 1;

const box = cardBox({
  id: "posts", label: "post", type: "image/png", size: [135, 180], title: true,
  visible: (s) => s.code === open,
  empty: "",
  saveLabel: (n) => `Post (${n} pictures)`,
  decorate: (s) => s.video ? `
    <div class="post-video">
      <video src="/api/posts?pic=${esc(s.video)}" controls muted playsinline preload="metadata" width="180" height="320"></video>
      <div>
        <button class="primary" data-video="${esc(s.video)}" data-title="${esc(s.title)}">Post video</button>
        <a class="ghost" href="/api/posts?pic=${esc(s.video)}" download="${esc(s.video.split("/")[1])}">Download video</a>
        <p class="sub" data-video-note>No sound: pick music in the Rednote app when posting. Use the same title and caption.</p>
      </div>
    </div>` : "",
  onLoad: () => queueMicrotask(list),
});

/** One row of the list: code and name, then when it was made, its last day, cards and video. */
function row(s, day) {
  const meta = [
    `made ${madeOf(s)}`,
    s.until ? (ended(s, day) ? `ended ${s.until}` : `until ${s.until}`) : "",
    `${s.pictures.length} cards`,
    s.video ? "video" : "",
  ].filter(Boolean).join(" · ");
  return `<button class="posts-row${s.code === open ? " open" : ""}${ended(s, day) ? " ended" : ""}" data-post="${esc(s.code)}" aria-pressed="${s.code === open}">
    <span class="posts-code">${esc(s.code)}</span>
    <span class="posts-name">${esc(s.label || s.title)}</span>
    <span class="sub posts-meta">${esc(meta)}</span>
  </button>`;
}

function list() {
  const sets = box.sets();
  const q = query.trim();
  // An exact code opens its post straight away.
  const exact = sets.find((s) => s.code === code(q) && code(q).length === 4);
  if (exact) open = exact.code;
  const day = today();
  const view = listPage(sets, { q, sort, show: shown, page, today: day });
  page = view.page;
  $("posts-list").innerHTML = view.total
    ? view.rows.map((s) => row(s, day)).join("")
    : q ? `<p class="sub">No post matches “${esc(q)}”. A new one shows a few minutes after Claude pushes it.</p>`
    : sets.length ? `<p class="sub">No posts here. Pick “All posts”.</p>` : `<p class="sub">No posts yet.</p>`;
  $("posts-found").textContent = `${view.total} of ${sets.length} posts`;
  $("posts-pager").hidden = view.pages < 2;
  $("posts-page").textContent = `Page ${view.page} of ${view.pages}`;
  $("posts-prev").disabled = view.page <= 1;
  $("posts-next").disabled = view.page >= view.pages;
  box.render();
}

function show(c) {
  open = c;
  const url = new URL(location.href);
  if (open) url.searchParams.set("post", open); else url.searchParams.delete("post");
  history.replaceState(null, "", url);
  list();
  if (open) $("posts").scrollIntoView({ behavior: "smooth", block: "start" });
}

const fill = (id, items, value) => {
  $(id).innerHTML = items.map((x) => `<option value="${x.id}"${x.id === value ? " selected" : ""}>${esc(x.label)}</option>`).join("");
};
fill("posts-sort", SORTS, sort);
fill("posts-show", SHOWS, shown);
$("posts-sort").addEventListener("change", (ev) => { sort = ev.target.value; remember("posts-sort", sort); page = 1; list(); });
$("posts-show").addEventListener("change", (ev) => { shown = ev.target.value; remember("posts-show", shown); page = 1; list(); });
$("posts-prev").addEventListener("click", () => { page -= 1; list(); });
$("posts-next").addEventListener("click", () => { page += 1; list(); });
$("posts-q").value = query;
$("posts-q").addEventListener("input", (ev) => { query = ev.target.value; page = 1; list(); });
/** Hands the video to the phone's share menu (pick 小红书) and copies the title; a computer downloads it. */
async function postVideo(btn) {
  const note = btn.parentElement.querySelector("[data-video-note]");
  const url = `/api/posts?pic=${btn.dataset.video}`;
  const name = btn.dataset.video.split("/")[1];
  btn.disabled = true;
  try {
    navigator.clipboard?.writeText(btn.dataset.title).catch(() => {});
    note.textContent = "Loading the video…";
    const blob = await (await fetch(url)).blob();
    const file = new File([blob], name, { type: "video/mp4" });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] });
      note.textContent = "Shared. The title is copied; the caption is under Copy caption.";
    } else {
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      note.textContent = "Downloaded. The title is copied.";
    }
  } catch (error) {
    if (error?.name !== "AbortError") note.textContent = `Could not share the video: ${error.message}`;
  } finally {
    btn.disabled = false;
  }
}

document.addEventListener("click", (ev) => {
  const vid = ev.target.closest?.("#posts-panel [data-video]");
  if (vid) return void postVideo(vid);
  const btn = ev.target.closest?.("#posts-panel [data-post]");
  if (btn) show(btn.dataset.post === open ? "" : btn.dataset.post);
});
