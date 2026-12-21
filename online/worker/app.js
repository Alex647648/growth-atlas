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
  x == null ? "—" : x.toLocaleString("zh-CN", { maximumFractionDigits: 1 });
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
  `<span class="cover">${img(x.pic, "", x.caption || "作品封面")}<b>▷ ${short(x.views)}</b>${x.photo || x.sku || x.product || x.seconds ? `<i>${x.photo ? "图文" : x.sku || x.product ? "商品" : fmt(x.seconds) + "s"}</i>` : ""}</span>`;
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
        ? "自动分析公开样本并归档，同一账号更新时保留历史作品与内部研究。"
        : "");
  for (const el of document.querySelectorAll(
    "#collect input,#collect button,[data-act=refresh]",
  ))
    el.disabled = collecting;
}
async function collect(link) {
  if (collecting || !board?.owner) return;
  collecting = true;
  const start = Date.now();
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
    history.replaceState(null, "", "#account=" + result.handle);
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
function home() {
  card = entry = null;
  const cards = board.cards,
    kinds = [...new Set(cards.map((c) => c.niche))];
  view.innerHTML = `<div class="spread title"><h1>账号研究库</h1><small>档案同步于 ${time(board.stamp)}</small></div>${stats(
    [
      ["对标账号", cards.length],
      ["归档作品", fmt(cards.reduce((n, x) => n + x.total, 0))],
      ["内容垂类", kinds.length],
      ["含主页外链", cards.filter((c) => c.link).length],
    ],
  )}
 <form id="collect" class="panel">
 <label for="link">采集 TikTok 账号</label>
 <div class="collectRow"><input type="url" id="link" placeholder="粘贴 TikTok 主页、作品或分享链接" maxlength="2048" value="${esc(draft)}" required autocomplete="off"><button class="primary">采集并分析</button></div>
 <small id="progress" role="status"></small></form>
 <div class="tools"><input id="search" type="search" placeholder="搜索账号、昵称、简介" aria-label="搜索账号" value="${esc(search)}"><select id="kind" aria-label="垂类">${opts([["", "全部垂类"], ...kinds.map((x) => [x, x])], niche)}</select><select id="order" aria-label="账号排序">${opts(
   [
     ["", "归档顺序"],
     ["followers", "粉丝数优先"],
     ["mid", "播放中位数优先"],
     ["total", "样本量优先"],
   ],
   order,
 )}</select><small id="count"></small></div><div class="cards"></div>`;
  $("#link").oninput = (e) => {
    draft = e.target.value;
  };
  $("#collect").onsubmit = (e) => {
    e.preventDefault();
    collect($("#link").value.trim());
  };

  paintCollection();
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
  list();
}
function list() {
  const cards = board.cards.filter(
    (c) =>
      (!niche || c.niche === niche) &&
      [c.name, c.handle, c.bio, c.niche]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().replace(/^@/, "").toLowerCase()),
  );
  if (order) cards.sort((x, y) => (y[order] ?? -1) - (x[order] ?? -1));
  $("#count").textContent = "共 " + cards.length + " 个账号";
  $(".cards").innerHTML =
    cards
      .map(
        (a) =>
          `<button class="card" data-act="open" data-v="${a.uid}">${identity(a)}<div class="bio" dir="auto">${esc(a.bio || "未获取公开简介")}</div><div class="strip">${a.thumbs.map(thumb).join("")}</div><div class="spread foot"><span><em>${short(a.followers)}</em> 粉丝</span><span class="tag">${esc(a.niche)}</span></div></button>`,
      )
      .join("") || empty("没有找到匹配账号");
}
async function navigate(preserve = false, reportFirst = false) {
  if (!board || expired) return;
  const run = ++serial;
  dialog.close();
  const page = location.hash.slice(1);
  $("#nav").innerHTML = board.owner
    ? btn("home", "账号库", page === "permissions" ? "" : "active") +
      btn("manage", "分享管理", page === "permissions" ? "active" : "") +
      '<a class="sub" href="/signout-with-chatgpt?return_to=%2F" target="_top">退出</a>'
    : "";
  if (!preserve) scrollTo(0, 0);
  if (board.owner && page === "permissions") return grants(run);
  const a = board.owner
    ? board.cards.find((x) => page === "account=" + x.handle)
    : board.cards[0];
  if (!a) return home();
  view.innerHTML = empty("正在读取作品与报告…");
  const result = await api("account", { uid: a.uid });
  if (run !== serial) return;
  const keep = preserve && card?.uid === a.uid;
  card = a;
  entry = result;
  if (!keep) {
    tab = reportFirst && entry.report ? "report" : "videos";
    filter = entry.clips.some((x) => x.featured) ? "featured" : "all";
    sort = "";
  }
  view.innerHTML = `<section class="panel hero"><div data-act="zoom" tabindex="0" role="button" aria-label="放大头像">${img(entry.avatar || a.avatar, "avatar", a.name)}</div><div class="content"><div class="spread"><div><h1>${esc(a.name)}${a.verified ? " ✓" : ""}</h1><small>@${esc(a.handle)}　${esc(a.niche)} · ${esc(a.area)}</small></div>${external(origin(a), "TikTok 主页")}</div>
 <div class="row">${[
   ["关注", a.following],
   ["粉丝", a.followers],
   ["获赞", a.likes],
   ["作品", a.published],
 ]
   .map(([k, v]) => `<span><b title="${fmt(v)}">${short(v)}</b>${k}</span>`)
   .join("")}</div>
 <p dir="auto">${esc(a.bio || "未获取公开简介")}</p>${external(a.link, a.link)}<small>主页快照 · ${time(a.stamp)}</small></div></section>${board.owner ? '<small id="progress" role="status"></small>' : ""}<div class="tabs"></div><section id="content"></section>`;
  renderTab();
}
function renderTab() {
  $(".tabs").innerHTML =
    [
      ["videos", "作品 " + entry.clips.length],
      ...(entry.report ? [["report", "分析报告"]] : []),
      ...(entry.privateReview ? [["notes", "内部研究"]] : []),
    ]
      .map(([k, t]) => btn("tab", t, tab === k ? "active" : "", k))
      .join("") +
    (board.owner
      ? btn("refresh", "重新采集") + btn("share", "创建分享", "primary")
      : "");
  paintCollection();
  const root = $("#content");
  if (tab === "videos") {
    root.innerHTML = `<div class="tools"><select id="scope" aria-label="作品范围">${opts([...(entry.clips.some((x) => x.featured) ? [["featured", "主页选样"]] : []), ["all", "全部作品"], ["archive", "历史归档"], ["product", "商品线索"]], filter)}</select><select id="sort" aria-label="作品排序">${opts(
      [
        ["", "默认顺序"],
        ["views", "播放量优先"],
        ["time", "已知日期倒序"],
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
        ["播放中位数", short(r.mid)],
        ["去最高后中位数", short(r.trim)],
        ["最高帖占比", r.top == null ? "—" : fmt(r.top * 100) + "%"],
        ["分析样本", r.n],
      ],
    )}${reportClips()}${notes(r.sections)}`;
  } else {
    const p = entry.privateReview;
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
  const featured = entry.clips
    .filter((x) => x.featured && x.views != null)
    .sort((a, b) => b.views - a.views);
  const leader = featured
    .filter((x) => x.shares != null && x.views > 0)
    .sort((a, b) => b.shares / b.views - a.shares / a.views)[0];
  const examples = new Map();
  for (const [item, label] of [
    [featured[0], "最高播放"],
    [leader, "千播分享最高"],
    [featured.at(-1), "最低播放"],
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
  if (sort === "views") rows.sort((a, b) => (b.views ?? -1) - (a.views ?? -1));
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
          `<button data-act="watch" data-v="${i}" aria-label="预览作品 ${i + 1}">${thumb(x)}<span class="trim">${esc(x.caption || "查看原帖")}</span></button>`,
      )
      .join("") || empty("没有匹配的作品");
}
function popup(title, body) {
  modal.innerHTML = `<div class="spread modalHead">${title}${btn("close", "关闭")}</div>${body}`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function official() {
  playId++;
  const f = document.createElement("iframe");
  f.src =
    "https://www.tiktok.com/player/v1/" +
    rows[idx].id +
    "?autoplay=1&music_info=1";
  f.allow = "autoplay; fullscreen";
  f.title = "TikTok 官方播放器";
  f.referrerPolicy = "no-referrer";
  $(".screen").replaceChildren(f);
  $("#feedback").textContent = "如平台限制嵌入播放，请打开原帖。";
}
async function watch(i) {
  if (!rows[i]) return;
  const run = ++playId;
  idx = i;
  const x = rows[i];
  popup(
    `<div class="row">${i > 0 ? btn("prev", "上一条") : ""}<span>${i + 1} / ${rows.length}</span>${i + 1 < rows.length ? btn("next", "下一条") : ""}</div>`,
    `<div class="watch"><div class="screen">${img(x.pic, "", "封面")}<div class="wait">正在载入作品…</div></div>
 <div class="info">${identity(card)}<div class="row">${external(origin(card) + (x.photo ? "/photo/" : "/video/") + x.id, "打开原帖")}${btn("official", "官方播放器")}</div><small id="feedback"></small>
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
 ${x.sku ? "商品 ID　" + esc(x.sku) : ""}<small>归档时的公开读数，横线代表未获取。</small></div></div>`,
  );
  const r = await api("play", { uid: card.uid, clip: x.id }).catch(() => ({}));
  if (run !== playId || !dialog.open) return;
  if (r.photos?.length) {
    let pos = 0;
    const photo = document.createElement("img");
    photo.alt = "图文作品";
    photo.src = r.photos[0];
    photo.onerror = official;
    $(".screen").replaceChildren(photo);
    const advance = document.createElement("button");
    advance.textContent = "切换图片 · 1 / " + r.photos.length;
    advance.onclick = () => {
      pos = (pos + 1) % r.photos.length;
      photo.src = r.photos[pos];
      advance.textContent = "切换图片 · " + (pos + 1) + " / " + r.photos.length;
    };
    $("#feedback").after(advance);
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

function share() {
  popup(
    "<h2>分享单个账号</h2>",
    `<form class="modalBody" id="invite">
 ${identity(card)}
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
    try {
      const r = await api("grant", {
        uid: card.uid,
        stamp: card.stamp,
        days: Number($("#days").value),
        report: $("#scopeShare").value === "report",
        email: $("#mail").value,
        live: $("#sync").value === "live",
      });
      const url = location.origin + "/#view=" + r.ticket;
      popup(
        "<h2>只读链接已生成</h2>",
        `<section class="modalBody">${identity(card)}<small>到期时间 · ${time(r.expires)}</small><input aria-label="分享链接" readonly value="${esc(url)}">${btn("copy", "复制链接", "primary")}<p class="hint">链接只在此显示一次。可在分享管理中撤销，已经保存的内容无法收回。</p></section>`,
      );
    } catch (e) {
      if ($("#message")) $("#message").textContent = e.message;
      el.disabled = false;
    }
  };
}
async function grants(run) {
  view.innerHTML = empty("正在核对权限…");
  const { list } = await api("grants");
  if (serial !== run) return;
  view.innerHTML = `<div class="title"><h1>分享管理</h1><p class="hint">站点仅允许获邀账号登录。访客还需要匹配邮箱的有效链接。在账号详情页选择「创建分享」。</p></div><section class="permissions">${
    list
      .sort((a, b) => b.created - a.created)
      .map(
        (x) =>
          `<div class="panel spread"><div><h3>@${esc(x.handle)} · ${x.mode === "live" ? "跟随更新" : x.mode === "fixed" ? "固定快照" : "更新后失效"} · ${x.scope === "report" ? "含自动分析" : "主页与作品"}</h3><p>${esc(x.recipient || "未绑定，已失效")}</p><small>${time(+x.created)} 创建 · ${time(+x.expires)} 到期 ${+x.expires < Date.now() ? "（已过期）" : ""}</small></div>${btn("revoke", "撤销", "danger", x.key)}</div>`,
      )
      .join("") || empty("目前没有已创建的分享链接")
  }</section>`;
}
function fail(err) {
  if (!expired) view.innerHTML = empty(err.message || "未能加载，请刷新重试");
}
async function action(b) {
  const { act, v } = b.dataset;
  if (act === "close") dialog.close();
  if (!collecting && ["home", "open", "manage"].includes(act)) message = "";
  if (act === "home") location.hash = "library";
  if (act === "manage") location.hash = "permissions";
  if (act === "open")
    location.hash = "account=" + board.cards.find((x) => x.uid === v).handle;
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
    const field = modal.querySelector("input");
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
  if (act === "watch") await watch(+v);
  if (act === "prev") await watch(idx - 1);
  if (act === "next") await watch(idx + 1);
  if (act === "official") official();
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (b) action(b).catch((e) => notify(e.message));
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.dataset.act === "zoom") e.target.click();
  if (!dialog.open || !$(".watch") || e.target.tagName === "VIDEO") return;
  if (e.key === "ArrowLeft") watch(idx - 1);
  if (e.key === "ArrowRight") watch(idx + 1);
});
dialog.onclose = () => {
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
      const status = await api("check");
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
