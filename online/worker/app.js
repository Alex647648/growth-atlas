"use strict";
const $ = (s) => document.querySelector(s),
  view = $("#view"),
  dialog = $("dialog"),
  modal = $("#modal");
const esc = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const fmt = (x) =>
  x == null ? "—" : x.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
const short = (x) =>
  x >= 1e8 ? fmt(x / 1e8) + "亿" : x >= 1e4 ? fmt(x / 1e4) + "万" : fmt(x);
const time = (x) => new Date(x).toLocaleString("zh-CN", { hour12: false });
const img = (src, cls, alt) =>
  src?.startsWith("data:image/jpeg;base64,")
    ? `<img loading="lazy" class="${cls}" src="${esc(src)}" alt="${esc(alt)}">`
    : `<span class="${cls}">暂无图</span>`;
const external = (href, text) =>
  /^https?:\/\//.test(href)
    ? `<a href="${esc(href)}" target="_blank" rel="noreferrer noopener">${esc(text)}</a>`
    : "";
const origin = (a) => "https://www.tiktok.com/@" + a.handle;
const opts = (rows, current) =>
  rows
    .map(
      ([v, t]) =>
        `<option value="${esc(v)}" ${current === v ? "selected" : ""}>${esc(t)}</option>`,
    )
    .join("");
const btn = (act, t, cls = "", v = "") =>
  `<button class="${cls}" data-act="${act}" data-v="${esc(v)}">${esc(t)}</button>`;
const identity = (a) =>
  `<div class="identity">${img(a.avatar, "avatar", a.name)}<div><strong>${esc(a.name)}${a.verified ? " ✓" : ""}</strong><small>@${esc(a.handle)}</small></div></div>`;
const thumb = (x) =>
  `<span class="cover">${img(x.pic, "", x.caption || "作品封面")}<b>${icon("play")}${short(x.views)}</b>${x.photo || x.sku || x.product || x.seconds ? `<i>${x.photo ? "图文" : x.sku || x.product ? "商品" : fmt(x.seconds) + "s"}</i>` : ""}</span>`;
const empty = (s) => `<div class="empty">${esc(s)}</div>`;
let board,
  card,
  entry,
  tab,
  filter = "featured",
  sort = "",
  search = "",
  niche = "",
  order = "",
  rows = [],
  idx = 0,
  serial = 0,
  playId = 0,
  msgTimer,
  expired = false;
const ticket = location.hash.startsWith("#view=")
  ? location.hash.slice(6)
  : undefined;
function notify(s) {
  clearTimeout(msgTimer);
  $("#status").textContent = s;
  msgTimer = setTimeout(() => ($("#status").textContent = ""), 3200);
}
function lock() {
  expired = true;
  serial++;
  playId++;
  dialog.close();
  board = card = entry = null;
  rows = [];
  $("#nav").replaceChildren();
  $("#role").textContent = "云端研究台";
  view.innerHTML =
    '<section class="gate panel"><div class="lockIcon" aria-hidden="true">▣</div><h1>' +
    (ticket ? "分享链接暂不可用" : "账号增长研究台") +
    "</h1><p>" +
    (ticket
      ? "请确认链接完整、未到期且未撤销。限定邮箱的链接，请用对应账号登录后重新打开原链接。"
      : "所有者登录后可查看完整档案。获邀访客请用指定邮箱登录，随后重新打开收到的限时链接。") +
    '</p><a class="login" href="/signin-with-chatgpt?return_to=%2F" target="_top">使用 ChatGPT 登录</a></section>';
}
async function api(name, data = {}) {
  const r = await fetch("/api/" + name, {
    method: "POST",
    headers: { "content-type": "application/json", "x-atlas-view": "1" },
    cache: "no-store",
    body: JSON.stringify({ ...data, ticket }),
  });
  if (r.status === 403 || r.status === 401) {
    lock();
    throw Error("访问未获授权");
  }
  const obj = await r.json().catch(() => {
    throw Error("连接中断，请检查账号库更新时间。");
  });
  if (!r.ok) throw Error(obj.error || "暂时无法读取档案");
  return obj;
}
function stats(items) {
  return (
    '<div class="stats">' +
    items
      .map(([t, v]) => `<div><small>${esc(t)}</small><b>${esc(v)}</b></div>`)
      .join("") +
    "</div>"
  );
}
let collecting = false,
  draft = "",
  message = "",
  checking = false;
function paintCollection() {
  const line = $("#progress");
  if (line)
    line.textContent =
      message ||
      ($("#collect")
        ? "粘贴单个 TikTok 链接即自动采集，手动输入后按回车。"
        : "");
  for (const el of document.querySelectorAll(
    "#collect input,#collect button,[data-act=refresh]",
  ))
    el.disabled = collecting;
}
async function collect(link) {
  if (collecting || !board?.owner) return;
  collecting = true;
  const start = Date.now(),
    initialPage = serial;
  const progress = () => {
    message =
      "正在云端核验公开主页与作品 · " +
      Math.floor((Date.now() - start) / 1000) +
      " 秒";
    paintCollection();
  };
  progress();
  const timer = setInterval(progress, 1000);
  try {
    const result = await api("collect", { link });
    clearInterval(timer);
    draft = "";
    const latest = await api("board");
    if (expired) return;
    if (dialog.open || initialPage !== serial) {
      message = "已保存 @" + result.handle + " 的最新档案。";
      notify(message);
      return;
    }
    board = latest;
    message =
      (result.updated ? "已更新" : "已归档") +
      " @" +
      result.handle +
      " · 本次分析 " +
      result.count +
      " 条，新增 " +
      result.added +
      " 条，累计 " +
      result.total +
      " 条。";
    if ($(".cards")) {
      libraryY = scrollY;
      focusUid =
        latest.cards.find((x) => x.handle === result.handle)?.uid || "";
    }
    if (location.hash !== "#account=" + result.handle)
      history.pushState(null, "", "#account=" + result.handle);
    await navigate(false, true);
    notify(message);
  } catch (err) {
    message =
      err instanceof TypeError
        ? "网络连接中断，请检查账号库更新时间。"
        : err.message;
    if (!expired) notify(message);
  } finally {
    clearInterval(timer);
    collecting = false;
    paintCollection();
  }
}

const glyphs = {
  search: "M17 10A7 7 0 1 1 3 10a7 7 0 1 1 14 0Zm-2 5 6 6",
  link: "M10 14a4 4 0 0 0 6 0l4-4a4.25 4.25 0 1 0-6-6l-2 2m2 4a4 4 0 0 0-6 0l-4 4a4.25 4.25 0 1 0 6 6l2-2",
  share:
    "M9 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm12-7a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm0 14a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM8.5 10.5l7-4m-7 7 7 4",
  chart: "M4 20V10m7 10V4m7 16v-7",
  video:
    "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm5 5v8l6-4Z",
  grid: "M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z",
  note: "M5 3h14v18H5zm4 5h6m-6 4h6m-6 4h3",
  lock: "M5 10h14v11H5zm3 0V7a4 4 0 0 1 8 0v3m-4 5v2",
  more: "M4 10a2 2 0 1 1 0 4 2 2 0 1 1 0-4m8 0a2 2 0 1 1 0 4 2 2 0 1 1 0-4m8 0a2 2 0 1 1 0 4 2 2 0 1 1 0-4",
  play: "M6 3.5v17L20 12Z",
  check: "M6.5 12l3.5 3.5 7-7",
  plus: "M4 12h16M12 4v16",
};
const icon = (n) =>
  `<svg class="ic ic-${n}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="${glyphs[n]}"/></svg>`;
const badge = (a) =>
  a.verified
    ? `<span class="verified" aria-label="已认证" title="已认证">${icon("check")}</span>`
    : "";
const day = (x) =>
  x && Number.isFinite(Date.parse(x))
    ? new Date(x).toLocaleDateString("zh-CN", {
        month: "numeric",
        day: "numeric",
      })
    : "日期待核";
function profileNumbers(a, detail = false) {
  const values = [
    ["关注", a.following],
    ["粉丝", a.followers],
    ["获赞", a.likes],
  ];
  if (detail) values.push(["已发布", a.published]);
  return `<div class="numbers">${values.map(([name, x]) => `<div title="${name} ${fmt(x)}"><b>${detail ? fmt(x) : short(x)}</b><span>${name}</span></div>`).join("")}</div>`;
}
function bioLink(a) {
  if (!a.link) return "";
  try {
    const u = new URL(a.link);
    return `<div class="bioLink">${icon("link")}${external(a.link, u.host.replace(/^www\./, "") + (u.pathname === "/" ? "" : u.pathname))}</div>`;
  } catch {
    return "";
  }
}
function profileCard(a) {
  const id = a.uid;
  return `<article class="card" aria-label="@${esc(a.handle)}">
 <div class="edge"><span class="tag">${esc(a.niche || "待分类")}</span><button type="button" data-act="quickShare" data-v="${id}" aria-label="分享 @${esc(a.handle)}" title="创建分享">${icon("share")}</button></div>
 <button data-act="open" data-v="${id}" class="profileTop" aria-label="查看 @${esc(a.handle)} 的完整档案">
 ${img(a.avatar, "avatar", a.name)}<strong dir="auto">${esc(a.name)}${badge(a)}</strong><span>@${esc(a.handle)}</span></button>
 ${profileNumbers(a)}
 <div class="cardActions"><button class="primary" data-act="report" data-v="${id}">${icon("chart")}分析报告</button>${external(origin(a), "TikTok 主页")}</div>
 <div class="about"><button class="bio" type="button" data-act="readBio" data-v="${id}" aria-label="查看完整简介" title="查看完整简介" dir="auto">${esc(a.bio || "未获取公开简介")}</button>${bioLink(a)}</div>
 <div class="strip">${a.thumbs.map((p, i) => `<button type="button" data-act="peek" data-v="${id}" data-index="${i}" aria-label="预览 @${esc(a.handle)} 作品 ${i + 1}，播放 ${fmt(p.views)}">${thumb(p)}</button>`).join("") || "<small>暂无可预览的作品</small>"}</div>
 <div class="foot"><button data-act="archive" data-v="${id}">${icon("grid")}查看归档 · ${fmt(a.total)} 条</button><small title="${time(a.stamp)}">${order === "mid" ? "播放中位 " + short(a.mid) : day(a.stamp) + " 更新"}</small></div>
 </article>`;
}
function home() {
  card = entry = null;
  const cards = board.cards,
    kinds = [...new Set(cards.map((x) => x.niche))];
  const total = cards.reduce((n, x) => n + x.total, 0);
  view.innerHTML = `<div class="libraryHead">
 <div><h1>账号研究库</h1>
 <div class="overview">${[
   [cards.length, "个账号"],
   [total, "条作品"],
   [kinds.length, "个垂类"],
   [cards.filter((x) => x.link).length, "个主页外链"],
 ]
   .map(([v, l]) => `<span><b>${fmt(v)}</b> ${l}</span>`)
   .join("")}</div></div>
 <form id="collect"><label class="collectRow">${icon("link")}<input type="url" inputmode="url" id="link" aria-label="采集 TikTok 账号" placeholder="粘贴 TikTok 主页、作品或分享链接" maxlength="2048" value="${esc(draft)}" required autocomplete="off"><button class="primary" type="submit">${icon("plus")}采集并分析</button></label>
 <small id="progress" role="status"></small></form></div>
 <div class="tools libraryTools">
 <label class="finder">${icon("search")}<input id="search" type="search" placeholder="搜索账号、昵称或简介" aria-label="搜索账号" value="${esc(search)}"></label>
 <select id="kind" aria-label="筛选垂类">${opts([["", "全部垂类"], ...kinds.map((x) => [x, x])], niche)}</select>
 <select id="order" aria-label="账号排序">${opts(
   [
     ["", "归档顺序"],
     ["stamp", "最近更新"],
     ["followers", "粉丝数优先"],
     ["likes", "获赞数优先"],
     ["mid", "播放中位数优先"],
     ["total", "归档作品数优先"],
   ],
   order,
 )}</select>
 <button data-act="reset" class="clear" hidden>重置</button><small id="count"></small></div>
 <div class="cards"></div>
 <footer>档案同步于 ${time(board.stamp)} · 横线表示未获取数据</footer>`;
  $("#link").onpaste = (e) => {
    const links = e.clipboardData
      .getData("text")
      .match(/https:\/\/(?:[\w-]+\.)?tiktok\.com\/[^\s，。]+/gi);
    if (links?.length !== 1 || collecting) return;
    e.preventDefault();
    $("#link").value = draft = links[0];
    collect(draft);
  };
  $("#link").oninput = (e) => {
    draft = e.target.value;
  };
  $("#collect").onsubmit = (e) => {
    e.preventDefault();
    collect($("#link").value.trim());
  };
  $("#search").oninput = (e) => {
    search = e.target.value;
    list();
  };
  $("#kind").onchange = (e) => {
    niche = e.target.value;
    list();
  };
  $("#order").onchange = (e) => {
    order = e.target.value;
    list();
  };
  paintCollection();
  list();
}
function list() {
  const query = search.trim().replace(/^@/, "").toLowerCase();
  const cards = board.cards.filter(
    (c) =>
      (!niche || c.niche === niche) &&
      [c.name, c.handle, c.bio, c.niche, c.area]
        .join(" ")
        .toLowerCase()
        .includes(query),
  );
  if (order)
    cards.sort((a, b) =>
      order === "stamp"
        ? Date.parse(b.stamp) - Date.parse(a.stamp)
        : (b[order] ?? -1) - (a[order] ?? -1),
    );
  $(".clear").hidden = !(search || niche || order);
  $("#count").textContent =
    "显示 " + cards.length + " / " + board.cards.length + " 个账号";
  $(".cards").innerHTML =
    cards.map(profileCard).join("") ||
    `<div class="empty panel">没有匹配的账号<br>${btn("reset", "清空筛选")}</div>`;
}
let libraryY = 0,
  focusUid = "",
  openReport = false,
  openArchive = false;
function go(hash) {
  if (location.hash === "#" + hash) navigate().catch(fail);
  else location.hash = hash;
}
function openProfile(a, report = false) {
  libraryY = scrollY;
  focusUid = a.uid;
  openReport = report;
  go("account=" + a.handle);
}
async function peek(a, i) {
  const run = ++playId;
  popup("<h2>作品预览</h2>", empty("正在读取作品…"));
  try {
    const result = await api("account", { uid: a.uid, stamp: a.stamp });
    if (run !== playId || !dialog.open || expired) return;
    if (
      (result.itemsStamp &&
        a.stamp &&
        Date.parse(result.itemsStamp) > Date.parse(a.stamp)) ||
      !result.clips[i] ||
      result.clips[i].views !== a.thumbs[i]?.views
    ) {
      popup(
        "<h2>账号内容已更新</h2>",
        `<section class="modalBody">${btn("open", "查看最新作品", "primary", a.uid)}</section>`,
      );
      return;
    }
    await watch(i, result.clips, a);
  } catch (e) {
    if (!expired && run === playId)
      popup("<h2>未能读取作品</h2>", empty(e.message));
  }
}
async function navigate(preserve = false, reportFirst = false) {
  if (!board || expired) return;
  const run = ++serial;
  if ($(".cards") && !preserve) libraryY = scrollY;
  dialog.close();
  const page = location.hash.slice(1);
  $("#nav").innerHTML = board.owner
    ? '<a class="studioLink" href="/studio">完整研究台</a>' +
      btn(
        "home",
        "账号库",
        ["permissions", "monitor"].includes(page) ? "" : "active",
      ) +
      '<a href="#monitor" class="' +
      (page === "monitor" ? "active" : "") +
      '">增长监控</a>' +
      btn("manage", "分享管理", page === "permissions" ? "active" : "") +
      '<a class="sub" href="/signout-with-chatgpt?return_to=%2F" target="_top">退出</a>'
    : "";
  if (!preserve) scrollTo(0, 0);
  if (board.owner && page === "monitor") {
    card = entry = null;
    return monitor(run);
  }
  if (board.owner && page === "permissions") {
    card = entry = null;
    return grants(run);
  }
  const a = board.owner
    ? board.cards.find(
        (x) =>
          page === "report=" + x.handle ||
          page === "account=" + x.handle ||
          page === "invite=" + x.handle,
      )
    : board.cards[0];
  if (!a && page.startsWith("invite="))
    notify("云端未找到此账号，请先采集或同步。");
  if (!a) {
    home();
    if (!preserve && focusUid) {
      const focus = [...document.querySelectorAll(".profileTop")].find(
        (b) => b.dataset.v === focusUid,
      );
      focus?.focus({ preventScroll: true });
      scrollTo(0, libraryY);
    }
    return;
  }
  const showReport =
      reportFirst || openReport || location.hash.startsWith("#report="),
    showAll = openArchive;
  openReport = false;
  openArchive = false;
  view.innerHTML = empty("正在读取作品与报告…");
  const result = await api("account", { uid: a.uid, stamp: a.stamp }).catch(
    (e) => {
      if (run === serial) fail(e);
    },
  );
  if (!result) return;
  if (run !== serial) return;
  const keep = preserve && card?.uid === a.uid;
  card = a;
  entry = result;
  if (!keep) {
    tab = showReport && entry.report ? "report" : "videos";
    filter =
      !showAll && entry.clips.some((x) => x.featured) ? "featured" : "all";
    sort = "";
  }

  const title = `<div class="profileName"><h1 dir="auto">${esc(a.name)}${badge(a)}</h1><small>@${esc(a.handle)}</small></div>`;
  view.innerHTML = `${board.owner ? `<div class="breadcrumb">${btn("home", "返回账号库")}<span> / </span><span>@${esc(a.handle)}</span></div>` : ""}
  <section class="panel hero">
  <button type="button" class="avatarButton" data-act="zoom" aria-label="放大头像">${img(entry.avatar || a.avatar, "avatar", a.name)}</button>
  <div class="content"><div class="spread">${title}<div class="row"><span class="tag">${esc(a.niche)}</span><small>${esc(a.area === "待核" ? "" : a.area)}</small></div></div>
  ${profileNumbers(a, true)}
  ${board.owner ? '<a href="#monitor">增长监控 · 上次粉丝变化 ' + difference(board.health?.[a.uid]?.prev?.followers) + "</a>" + healthLine(a) : ""}
  <p dir="auto">${esc(a.bio || "未获取公开简介")}</p>${bioLink(a)}
  <small>主页快照 · ${time(a.stamp)} · 已归档 ${entry.clips.length} 条作品</small></div>
  <div class="heroActions">${external(origin(a), "TikTok 主页")}${board.owner ? `<a href="/studio#account=${encodeURIComponent(a.handle)}">编辑研究档案</a>` + btn("refresh", "重新采集") + btn("share", "创建分享", "primary") : ""}</div>
  </section>${board.owner ? '<small id="progress" role="status"></small>' : ""}<div class="tabs" aria-label="账号内容"></div><section id="content"></section>`;
  renderTab();
  if (board.owner && page === "invite=" + a.handle) {
    history.replaceState(null, "", "#account=" + a.handle);
    share(a);
  }
}
function renderTab() {
  $(".tabs").innerHTML = [
    ["videos", "作品 " + entry.clips.length, "grid"],
    ...(entry.report ? [["report", "分析报告", "chart"]] : []),
    ...(entry.privateReview ? [["notes", "内部研究", "lock"]] : []),
  ]
    .map(
      ([v, label, g]) =>
        `<button type="button" class="${tab === v ? "active" : ""}" aria-pressed="${tab === v}" data-act="tab" data-v="${v}">${icon(g)}${label}</button>`,
    )
    .join("");

  paintCollection();
  const root = $("#content");
  if (tab === "videos") {
    root.innerHTML = `<div class="tools"><select id="scope" aria-label="作品范围">${opts([...(entry.clips.some((x) => x.featured) ? [["featured", "主页选样"]] : []), ["all", "全部归档"], ["archive", "历史归档"], ["product", "商品线索"]], filter)}</select><select id="sort" aria-label="作品排序">${opts(
      [
        ["", "默认顺序"],
        ["views", "播放量优先"],
        ["time", "最新发布优先"],
        ["likes", "点赞数优先"],
        ["shares", "分享数优先"],
        ["saves", "收藏数优先"],
      ],
      sort,
    )}</select><small id="count"></small></div><div class="grid"></div>`;
    $("#scope").onchange = (e) => {
      filter = e.target.value;
      gallery();
    };
    $("#sort").onchange = (e) => {
      sort = e.target.value;
      gallery();
    };
    gallery();
  } else if (tab === "report") {
    const r = entry.report;
    root.innerHTML = `<div class="spread"><p class="hint">${esc(r.source)} · ${r.n} 条 · 自动分析，未逐帧核查</p>${btn("print", "打印报告")}</div><br>${stats(
      [
        ["播放中位数", fmt(r.mid)],
        ["去最高后中位数", fmt(r.trim)],
        ["最高帖占比", r.top == null ? "—" : fmt(r.top * 100) + "%"],
        ["分析样本", r.n],
      ],
    )}${reportClips()}${notes(r.sections)}`;
  } else {
    const p = entry.privateReview;
    if (![p.notes, p.routes, p.evidence, p.captures].some((x) => x.length)) {
      root.innerHTML = empty(
        "暂无内部笔记或历史报告。再次采集后可在这里查看上一版报告。",
      );
      return;
    }
    root.innerHTML =
      '<p class="hint">仅所有者可见。内部笔记、核查记录和历史报告均不随链接分享。</p><br>' +
      notes([
        ...p.notes,
        ...p.routes.map((x) => [x.type + " · " + x.status, x.path]),
        ...p.evidence.map((x) => [x.kind + " · " + x.topic, x.note]),
      ]) +
      p.captures
        .map(
          (x) =>
            `<details class="panel"><summary>历史采集报告 · ${time(x.stamp)}</summary>${notes(x.sections)}</details>`,
        )
        .join("");
  }
}
function reportClips() {
  const archivedOnly =
    !entry.clips.some((x) => x.featured) &&
    entry.clips.length === entry.report.n;
  const featured = entry.clips
    .filter((x) => (archivedOnly || x.featured) && x.views != null)
    .sort((a, b) => b.views - a.views);
  const leader = featured
    .filter((x) => x.shares != null && x.views > 0)
    .sort((a, b) => b.shares / b.views - a.shares / a.views)[0];
  const examples = new Map();
  for (const [item, label] of [
    [featured[0], featured.length === 1 ? "有效播放样本" : "最高播放"],
    [leader, "千播分享最高"],
    [featured.length > 1 && featured.at(-1), "最低播放"],
  ]) {
    if (!item) continue;
    examples.set(item, [...(examples.get(item) || []), label]);
  }
  rows = [...examples.keys()];
  if (!rows.length) return "";
  return `<div class="examples">${rows.map((x, i) => `<button data-act="watch" data-v="${i}">${img(x.pic, "", "作品封面")}<span><b>${examples.get(x).join(" · ")}</b><small>${short(x.views)} 播放${x.shares != null && x.views > 0 ? " · 千播分享 " + fmt((1000 * x.shares) / x.views) : ""}</small><span class="trim">${esc(x.caption || "查看原帖")}</span></span></button>`).join("")}</div>`;
}
function notes(items) {
  return (
    '<div class="notes">' +
    items
      .map(
        ([t, v]) =>
          `<article class="note"><h3>${esc(t)}</h3><p>${esc(v)}</p></article>`,
      )
      .join("") +
    "</div>"
  );
}
function gallery() {
  rows = entry.clips.filter(
    (x) =>
      filter === "all" ||
      (filter === "featured"
        ? x.featured
        : filter === "archive"
          ? !x.featured
          : x.product || x.sku),
  );
  if (["views", "likes", "shares", "saves"].includes(sort))
    rows.sort((a, b) => (b[sort] ?? -1) - (a[sort] ?? -1));
  if (sort === "time")
    rows.sort((a, b) => (b.published || "").localeCompare(a.published || ""));
  $("#count").textContent =
    rows.length +
    " 条 · " +
    (filter === "featured"
      ? "可能含置顶 · " + time(entry.itemsStamp)
      : "按原帖编号去重");
  $(".grid").innerHTML =
    rows
      .map(
        (x, i) =>
          `<button data-act="watch" data-v="${i}" aria-label="预览作品 ${i + 1}">${thumb(x)}<small class="clipData"><span>赞 ${short(x.likes)}</span><span>${sort === "shares" ? "分享 " + short(x.shares) : sort === "saves" ? "收藏 " + short(x.saves) : x.published ? day(x.published) : "日期待核"}</span></small><span class="trim">${esc(x.caption || "查看原帖")}</span></button>`,
      )
      .join("") ||
    `<div class="empty panel">没有匹配的作品<br>${btn("allClips", "查看全部归档")}</div>`;
}
function popup(title, body) {
  dialog.setAttribute("aria-label", "Growth Atlas · 账号操作");
  modal.innerHTML = `<div class="spread modalHead">${title}${btn("close", "关闭")}</div>${body}`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
let playRows = [],
  playerAccount;
function official() {
  if (!dialog.open || !$(".screen")) return;
  $("#advance")?.remove();
  $("[data-act=official]").textContent = "重新加载播放器";
  playId++;
  const f = document.createElement("iframe");
  f.src =
    "https://www.tiktok.com/player/v1/" +
    playRows[idx].id +
    "?autoplay=1&music_info=1";
  f.allow = "autoplay; fullscreen";
  f.title = "TikTok 官方播放器";
  f.referrerPolicy = "no-referrer";
  $(".screen").replaceChildren(f);
  $("#feedback").textContent = "如平台限制嵌入播放，请打开原帖。";
}
async function watch(i, items = playRows, account = playerAccount) {
  if (!items[i] || !account) return;
  playRows = items;
  playerAccount = account;
  const run = ++playId;
  idx = i;
  const x = items[i];
  popup(
    `<div class="row">${i > 0 ? btn("prev", "上一条") : ""}<span>${i + 1} / ${items.length}</span>${i + 1 < items.length ? btn("next", "下一条") : ""}</div>`,
    `<div class="watch"><div class="screen">${img(x.pic, "", "封面")}<div class="wait">正在载入作品…</div></div>
 <div class="info">${identity(account)}<div class="row">${external(origin(account) + (x.photo ? "/photo/" : "/video/") + x.id, "打开原帖")}${btn("official", "官方播放器")}</div><small id="feedback"></small>
 <p dir="auto">${esc(x.caption || "暂无文案")}</p><small>${esc([x.published && time(x.published), x.region, x.seconds && x.seconds + " 秒"].filter(Boolean).join(" · "))}</small>
 <div class="figures">${[
   ["播放", x.views],
   ["点赞", x.likes],
   ["评论", x.comments],
   ["收藏", x.saves],
   ["分享", x.shares],
 ]
   .map(([k, v]) => `<div><small>${k}</small><b>${fmt(v)}</b></div>`)
   .join("")}</div>
 ${x.sku ? "商品 ID　" + esc(x.sku) : ""}<small>归档时的公开读数，横线代表未获取。${x.detailStamp && x.detailStamp !== x.observed ? " 互动详情沿用 " + time(x.detailStamp) : ""}</small></div></div>`,
  );
  const r = await api("play", { uid: account.uid, clip: x.id }).catch(
    () => ({}),
  );
  if (run !== playId || !dialog.open) return;
  if (r.photos?.length) {
    let pos = 0;
    const photo = document.createElement("img");
    photo.alt = "图文作品";
    photo.src = r.photos[0];
    photo.onerror = () => {
      if (run === playId) official();
    };
    $(".screen").replaceChildren(photo);
    const advance = document.createElement("button");
    advance.id = "advance";
    advance.textContent = "切换图片 · 1 / " + r.photos.length;
    advance.onclick = () => {
      pos = (pos + 1) % r.photos.length;
      photo.src = r.photos[pos];
      advance.textContent = "切换图片 · " + (pos + 1) + " / " + r.photos.length;
    };
    if (r.photos.length > 1) $("#feedback").after(advance);
  } else if (r.src) {
    const v = document.createElement("video");
    v.controls = true;
    v.autoplay = true;
    v.playsInline = true;
    v.muted = true;
    v.poster = x.pic;
    v.src = r.src;
    v.onerror = () => {
      if (run === playId) official();
    };
    $(".screen").replaceChildren(v);
  } else return official();
  $("#feedback").textContent = r.music || "";
}

function share(selected = card) {
  popup(
    "<h2>分享单个账号</h2>",
    `<form class="modalBody" id="invite">
 ${identity(selected)}
 <label>访问范围<select id="scopeShare"><option value="media">主页与作品</option><option value="report">主页、作品与自动分析</option></select></label>
 <label>更新方式<select id="sync"><option value="live">跟随更新 · 包含后续采集</option><option value="fixed">固定为当前快照</option></select></label>
 <label>有效期<select id="days">${opts(
   [1, 3, 7, 14, 30].map((x) => [x, x + " 天"]),
   7,
 )}</select></label>
 <label>获邀访客的登录邮箱<input type="email" id="mail" autocomplete="off" maxlength="180" required></label>
 <p class="hint">请先在站点分享设置中将此邮箱添加为查看者。创建链接不会发送邀请。仅分享当前账号。选择跟随更新后，访客可在有效期内看到新增作品和所选范围内的最新内容。内部笔记、商品编号和经营数据始终隐藏。</p>
 <button class="primary">生成只读链接</button><small id="message"></small></form>`,
  );
  $("#invite").onsubmit = async (e) => {
    e.preventDefault();
    const el = e.currentTarget.querySelector("button");
    el.disabled = true;
    el.textContent = "正在生成…";
    const mode = $("#sync").value === "live" ? "跟随更新" : "固定快照";
    const content =
      $("#scopeShare").value === "report"
        ? "主页、作品与自动分析"
        : "主页与作品";
    const mail = $("#mail").value;
    try {
      const r = await api("grant", {
        uid: selected.uid,
        stamp: selected.stamp,
        days: Number($("#days").value),
        report: $("#scopeShare").value === "report",
        email: $("#mail").value,
        live: $("#sync").value === "live",
      });
      if (expired) return;
      if (!dialog.open || !el.isConnected) {
        notify("已生成链接，请在分享管理中核对授权。");
        return;
      }
      const url = location.origin + "/#view=" + r.ticket;
      popup(
        "<h2>只读链接已生成</h2>",
        `<section class="modalBody">${identity(selected)}<p>${esc(mail)} · ${mode} · ${content}</p><small>到期时间 · ${time(r.expires)}</small><input aria-label="分享链接" readonly value="${esc(url)}">${btn("copy", "复制链接", "primary")}<p class="hint">链接只在此显示一次。可在分享管理中撤销，已经保存的内容无法收回。</p></section>`,
      );
    } catch (e) {
      if ($("#message")) $("#message").textContent = e.message;
      el.disabled = false;
      el.textContent = "生成只读链接";
    }
  };
}
async function grants(run) {
  view.innerHTML = empty("正在核对权限…");
  const { list } = await api("grants");
  if (serial !== run) return;
  view.innerHTML = `<div class="title"><h1>分享管理</h1><p class="hint">站点仅允许获邀账号登录。访客还需要匹配邮箱的有效链接。点击账号卡片右上角的分享图标，或在详情页选择「创建分享」。</p></div><section class="permissions">${
    list
      .sort((a, b) => b.created - a.created)
      .map(
        (x) =>
          `<div class="panel spread"><div><h3>@${esc(x.handle)} · ${x.mode === "live" ? "跟随更新" : x.mode === "fixed" ? "固定快照" : "更新后失效"} · ${x.scope === "report" ? "含自动分析" : "主页与作品"}</h3><p>${esc(x.recipient || "未绑定，已失效")}</p><small>${time(+x.created)} 创建 · ${time(+x.expires)} 到期 ${+x.expires < Date.now() ? "（已过期）" : ""}</small></div>${btn("revoke", "撤销", "danger", x.key)}</div>`,
      )
      .join("") ||
    `<div class="empty panel">暂无分享链接<br>${btn("home", "选择要分享的账号")}</div>`
  }</section>`;
}
function fail(err) {
  if (!expired)
    view.innerHTML = `<div class="empty">${esc(err.message || "未能加载")}<br>${btn("retry", "重试")}</div>`;
}
async function action(b) {
  const { act, v } = b.dataset;
  if (act === "close") dialog.close();
  if (!collecting && ["home", "open", "manage"].includes(act)) message = "";
  if (act === "retry")
    return board ? navigate().catch(fail) : boot().catch(fail);
  if (act === "allClips") {
    filter = "all";
    renderTab();
    return;
  }
  if (act === "home") {
    if ($(".cards")) focusUid = "";
    return go("library");
  }
  if (act === "manage") return go("permissions");
  if (act === "reset") {
    search = niche = order = "";
    home();
    $("#search").focus();
    return;
  }
  if (
    ["quickShare", "open", "report", "peek", "readBio", "archive"].includes(act)
  ) {
    const a = board.cards.find((x) => x.uid === v);
    if (!a) return;
    if (act === "quickShare") return share(a);
    if (act === "peek") return peek(a, +b.dataset.index);
    if (act === "readBio")
      return popup(
        "<h2>账号简介</h2>",
        `<section class="modalBody">${identity(a)}<p dir="auto">${esc(a.bio || "未获取公开简介")}</p>${bioLink(a)}${btn("open", "查看完整档案", "primary", a.uid)}</section>`,
      );
    openArchive = act === "archive";
    return openProfile(a, act === "report");
  }
  if (act === "tab") {
    tab = v;
    renderTab();
  }
  if (act === "refresh") return collect(origin(card));
  if (act === "share") share();
  if (act === "print") window.print();
  if (act === "zoom")
    popup(
      "<h2>账号头像</h2>",
      img(entry.avatar || card.avatar, "zoom", "头像"),
    );
  if (act === "copy") {
    const field = modal.querySelector("input[readonly]");
    field.select();
    try {
      await navigator.clipboard.writeText(field.value);
      b.textContent = "已复制";
    } catch {
      b.textContent = "请复制选中内容";
    }
  }
  if (
    act === "revoke" &&
    confirm("撤销后，此链接将无法再读取云端档案。确认撤销？")
  ) {
    await api("revoke", { key: v });
    notify("已撤销");
    await navigate();
  }
  if (act === "watch") await watch(+v, rows, card);
  if (act === "prev") await watch(idx - 1);
  if (act === "next") await watch(idx + 1);
  if (act === "official") official();
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (b) action(b).catch((e) => notify(e.message));
});
document.addEventListener("keydown", (e) => {
  if (!dialog.open || !$(".watch") || e.target.tagName === "VIDEO") return;
  if (e.key === "ArrowLeft") watch(idx - 1).catch(fail);
  if (e.key === "ArrowRight") watch(idx + 1).catch(fail);
});
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close();
};
dialog.onclose = () => {
  if (dialog.open) return;
  playRows = [];
  playerAccount = null;
  playId++;
  modal.replaceChildren();
};
window.onhashchange = () => {
  if (location.hash.startsWith("#view=") || ticket !== undefined)
    location.reload();
  else navigate().catch(fail);
};
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
async function boot() {
  board = await api("board");
  if (!board.owner) $(".brand").removeAttribute("href");
  else $(".brand").setAttribute("href", "#library");
  $("#role").textContent = board.owner
    ? "私有工作区"
    : "只读 · " + time(board.expires) + " 到期";
  if (!board.owner)
    $("#role").textContent += board.live ? " · 跟随更新" : " · 固定快照";
  async function sync() {
    if (expired || checking || !board || document.hidden) return;
    if (!board.owner && Date.now() >= board.expires) return lock();
    checking = true;
    const current = board;
    try {
      const status = await api("check", {
        monitor: location.hash === "#monitor",
      });
      if (status.backup && $("#lastBackup") && board.owner)
        $("#lastBackup").textContent =
          (status.backup.dirty ? "GitHub 待备份" : "GitHub 已确认") +
          " · " +
          time(status.backup.syncedAt);
      if (
        expired ||
        current !== board ||
        collecting ||
        dialog.open ||
        status.revision === board.revision
      )
        return;
      if (
        board.owner &&
        ["INPUT", "SELECT"].includes(document.activeElement?.tagName)
      )
        return;
      const fresh = await api("board");
      if (expired || current !== board || collecting || dialog.open) return;
      board = fresh;
      const y = scrollY;
      await navigate(true);
      scrollTo(0, y);
      notify("云端档案已更新");
    } catch {
      if (!expired && !current.owner) lock();
    } finally {
      checking = false;
    }
  }
  setInterval(sync, 5000);
  document.addEventListener("visibilitychange", sync);
  if (!board.owner)
    setInterval(() => {
      if (!expired && Date.now() >= board.expires) lock();
    }, 1000);
  await navigate();
}
boot().catch(fail);

let horizon = "prev",
  scopeFilter = "all",
  monitorSearch = "";
function difference(n) {
  return n == null ? "—" : (n > 0 ? "+" : "") + fmt(n);
}
function plot(trend) {
  const values = (trend || []).filter((x) => Number.isFinite(x[1]));
  if (values.length < 2) return "<small>待积累</small>";
  const nums = values.map((x) => x[1]),
    low = Math.min(...nums),
    range = Math.max(...nums) - low;
  const points = nums
    .map((x, i) =>
      [
        (i * 92) / (nums.length - 1) + 2,
        range ? 30 - (26 * (x - low)) / range : 16,
      ].join(","),
    )
    .join(" ");
  return (
    '<svg viewBox="0 0 96 34" width="96" height="34" role="img" aria-label="每日粉丝趋势"><polyline points="' +
    points +
    '" fill="none" stroke="#6550df" stroke-width="2.4"/></svg>'
  );
}
function healthLine(a) {
  const h = board.health?.[a.uid],
    failure = board.failures?.[a.uid];
  const tips = [
    failure && time(failure.stamp) + " " + failure.reason,
    ...(h?.alerts || []),
    ...(h?.missing?.length ? ["缺少" + h.missing.join("、")] : []),
    ...(h?.warnings || []),
  ].filter(Boolean);
  return (
    tips.map((x) => "<small>" + esc(x) + "</small>").join("") ||
    "<small>" + (h ? "本次未报告异常" : "等待首次巡检") + "</small>"
  );
}
function monitorTable() {
  const list = board.cards
    .map((a) => {
      const h = board.health?.[a.uid],
        failed = board.failures?.[a.uid];
      return {
        a,
        h,
        failed,
        late: Date.now() - Date.parse(a.stamp) > 26 * 3600000,
        d: horizon === "prev" ? h?.prev : h?.windows?.[horizon],
      };
    })
    .filter(
      ({ a, h, failed, late }) =>
        [a.name, a.handle, a.niche]
          .join(" ")
          .toLowerCase()
          .includes(monitorSearch.toLowerCase()) &&
        (scopeFilter === "all" ||
          (scopeFilter === "alerts"
            ? h?.alerts?.length
            : scopeFilter === "errors"
              ? failed || late
              : scopeFilter === "added"
                ? h?.prev?.added > 0
                : h?.warnings?.length ||
                  h?.missing?.length ||
                  h?.covers < a.total ||
                  h?.details < a.total)),
    )
    .sort(
      (a, b) =>
        Number(!!b.failed) - Number(!!a.failed) ||
        (b.d?.followers ?? -Infinity) - (a.d?.followers ?? -Infinity),
    );
  $("#watchList").innerHTML =
    list
      .map(
        ({ a, h, failed, late, d }) => `<article class="watchRow">
 <div><a href="#account=${a.handle}">${identity(a)}</a><small>${time(a.stamp)}${late ? " · 超过 26 小时" : ""}</small></div>
 <div><small>粉丝 · ${fmt(a.followers)}</small>${plot(h?.trend)}<b>${difference(d?.followers)}</b></div>
 <div><small>获赞变化</small><b>${difference(d?.likes)}</b><small>新增归档 ${fmt(d?.added)}</small></div>
 <div><small>同帖播放变化</small><b>${difference(d?.views)}</b><small>${d ? d.matched + " 条重合 · 基线 " + time(d.since) : "暂无基线"}</small></div>
 <div class="coverage"><strong>${failed ? "采集失败" : h?.alerts?.length ? "增长提醒" : "数据覆盖"}</strong><small>封面 ${fmt(h?.covers)} / ${a.total}　详情 ${fmt(h?.details)} / ${a.total}</small>${healthLine(a)}</div>
 <a href="#report=${a.handle}">查看报告</a></article>`,
      )
      .join("") || empty("当前筛选没有账号");
}
async function monitor(run) {
  const status = await api("studio/status");
  if (run !== serial) return;
  const health = Object.values(board.health || {});
  view.innerHTML = `<div class="libraryHead"><div><h1>增长监控</h1><p>每日复查公开选样，按作品编号计算重合播放变化。</p></div>
  <a id="lastBackup" href="/studio#page=8">${esc(status.message)}${status.syncedAt ? "<small>最近备份 " + time(status.syncedAt) + "</small>" : ""}</a></div>
  ${stats([
    ["已跟踪账号", board.cards.length],
    ["上次新增归档", health.reduce((n, h) => n + (h.prev?.added || 0), 0)],
    ["增长提醒账号", health.filter((x) => x.alerts?.length).length],
    ["采集失败", Object.keys(board.failures || {}).length],
  ])}
  <div class="tools watchTools"><input type="search" aria-label="查找监控账号" id="watchFind" placeholder="昵称、账号或垂类" value="${esc(monitorSearch)}">
  <select aria-label="对比时间" id="horizon">${opts(
    [
      ["prev", "与上次对比"],
      ["1", "近 24 小时"],
      ["7", "近 7 天"],
      ["30", "近 30 天"],
    ],
    horizon,
  )}</select>
  <select aria-label="监控状态" id="scopeFilter">${opts(
    [
      ["all", "全部状态"],
      ["alerts", "增长或外链提醒"],
      ["added", "有新增作品"],
      ["errors", "失败或过期"],
      ["missing", "数据待补全"],
    ],
    scopeFilter,
  )}</select></div>
  <p class="watchHelp">已建立 ${health.length} 个账号的监控记录。按最近的有效快照对比，24 小时允许相差 6 小时，7 天及 30 天允许相差 1 天。横线表示无可比数据。新增归档包括首次发现的旧作品。</p>
  <div id="watchList"></div>`;
  $("#horizon").onchange = (e) => {
    horizon = e.target.value;
    monitorTable();
  };
  $("#scopeFilter").onchange = (e) => {
    scopeFilter = e.target.value;
    monitorTable();
  };
  $("#watchFind").oninput = (e) => {
    monitorSearch = e.target.value;
    monitorTable();
  };
  monitorTable();
}
