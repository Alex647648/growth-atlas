import React, { useState, useEffect } from "react";
import {
  BadgeCheck,
  Share2,
  ChevronLeft,
  ChevronRight,
  Images,
  Film,
  Play,
  RefreshCw,
  ShoppingBag,
  Music2,
  Link2,
} from "lucide-react";
import {
  Avatar,
  Btn,
  Tag,
  Modal,
  Select,
  External,
  Empty,
  short,
  fmt,
  Next,
} from "./ui";
import { hosted, live, mediaPath, readMedia } from "./service";
import "./profile.css";

const handle = (a) => a.handle.replace(/^@/, "");
const origin = (a) =>
  "https://www.tiktok.com/@" + encodeURIComponent(handle(a));
const stamp = (t) => t?.slice(0, 16).replace("T", " ") + " UTC";
export function clips(a) {
  const records = new Map();
  for (const x of a.posts) {
    const id = x.url.match(/\/(?:photo|video)\/(\d{10,25})(?:[/?#]|$)/)?.[1];
    if (id && !records.has(id))
      records.set(id, {
        ...x,
        id,
        photo: x.url.includes("/photo/"),
        caption: x.hook ? "拆解笔记 · " + x.hook : "",
      });
  }

  for (const scan of [...a.scans].reverse())
    for (const x of scan.samples) {
      if (!/^\d{10,25}$/.test(x.id)) continue;
      const old = records.get(x.id);
      records.set(x.id, {
        ...old,
        ...x,
        photo: x.photo || old?.photo,
        sku: x.sku || old?.sku,
      });
    }
  for (const x of a.profile?.archive || [])
    records.set(x.id, { ...records.get(x.id), ...x });
  if (hosted && a.profile?.archive) {
    const ids = new Set(a.profile.archive.map((x) => x.id));
    for (const id of records.keys()) if (!ids.has(id)) records.delete(id);
  }
  const first = (a.profile?.items || []).map((x) => {
    const r = records.get(x.id);
    records.delete(x.id);
    return {
      ...r,
      ...x,
      caption: x.caption || r?.caption,
      views: x.views ?? r?.views,
      featured: true,
    };
  });
  return [...first, ...records.values()];
}
const Name = ({ a }) => (
  <strong>
    {a.profile?.name || a.name}{" "}
    {a.profile?.verified && (
      <BadgeCheck size={17} aria-label="已认证" fill="#178ffc" color="white" />
    )}
  </strong>
);
function Thumb({ a, item, mini }) {
  const [error, E] = useState(false);
  return (
    <span className="cover">
      {error ? (
        <span className="unavailable">
          <Film size={22} />
          {!mini && "查看原帖"}
        </span>
      ) : (
        <img
          alt={item.caption || "作品封面"}
          loading="lazy"
          src={mediaPath(a.handle, item.id)}
          onError={() => E(true)}
        />
      )}
      {!mini && (
        <span className="coverTop">
          {item.sku && (
            <span>
              <ShoppingBag size={13} /> 商品
            </span>
          )}
          {item.photo ? (
            <Images size={17} />
          ) : item.seconds > 0 ? (
            <span>{item.seconds}s</span>
          ) : null}
        </span>
      )}
      <span className="coverViews">
        <Play size={mini ? 11 : 14} fill="white" />
        {short(item.views)}
      </span>
    </span>
  );
}
export function Wall({ rows, open, share, compact = false }) {
  const [preview, setPreview] = useState(null);
  const current = preview?.items[preview.index];
  function move(n) {
    setPreview((old) =>
      old?.items[old.index + n] ? { ...old, index: old.index + n } : old,
    );
  }
  useEffect(() => {
    if (!current) return;
    function key(e) {
      if (e.target.tagName !== "VIDEO" && e.target.tagName !== "IFRAME") {
        if (e.key === "ArrowLeft") move(-1);
        if (e.key === "ArrowRight") move(1);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [current]);
  return (
    <div className={"wall" + (compact ? " compact" : "")}>
      {rows.map(({ a }) => {
        const p = a.profile || a.scans[0] || {},
          items = clips(a),
          social = a.platform.toLowerCase() === "tiktok";
        return (
          <article key={a.id} className="profileTile">
            <div className="spread">
              <Tag>{a.niche}</Tag>
              {share && (
                <button
                  aria-label={"分享 " + a.name}
                  title="分享"
                  onClick={() => share(a)}
                >
                  <Share2 size={17} />
                </button>
              )}
            </div>
            <button className="creator" onClick={() => open(a.id)}>
              <Avatar a={a} />
              <Name a={a} />
              <small>@{handle(a)}</small>
            </button>
            <div className="tileCounts">
              {[
                ["关注", p.following],
                ["粉丝", p.followers ?? a.followers],
                ["获赞", p.likes],
              ].map(([label, v]) => (
                <span title={fmt(v)} key={label}>
                  <b>{short(v)}</b>
                  <small>{label}</small>
                </span>
              ))}
            </div>
            {!compact && (
              <>
                <div className="tileActions">
                  <Btn className="primary" onClick={() => open(a.id, "report")}>
                    分析报告
                  </Btn>
                  {a.url && (
                    <External url={a.url}>
                      {social ? "TikTok 主页" : "账号主页"}
                    </External>
                  )}
                </div>
                <button
                  className="bioSnippet"
                  title="查看账号详情"
                  onClick={() => open(a.id)}
                >
                  {p.bio || a.notes.offer || "未获取公开简介"}
                </button>
                {p.link && (
                  <div className="wallLink">
                    <External url={p.link}>{p.link}</External>
                  </div>
                )}
              </>
            )}
            {items.length && live && social ? (
              <div className="strip">
                {items.slice(0, 3).map((item, index) => (
                  <button
                    key={item.id}
                    aria-label={"预览作品 " + (index + 1)}
                    onClick={() => setPreview({ a, items, index })}
                  >
                    <Thumb a={a} item={item} mini />
                  </button>
                ))}
              </div>
            ) : (
              !compact && <small>{a.posts.length} 条研究样本</small>
            )}
            {!compact && (
              <button
                className="archiveEntry"
                onClick={() => open(a.id, "archive")}
              >
                {live && social
                  ? "查看归档 · " + items.length + " 条"
                  : "查看研究档案"}
              </button>
            )}
          </article>
        );
      })}
      {current && (
        <Modal
          title={
            "作品预览 · " + (preview.index + 1) + " / " + preview.items.length
          }
          close={() => setPreview(null)}
        >
          <div className="row">
            <Btn disabled={!preview.index} onClick={() => move(-1)}>
              上一条
            </Btn>
            <Btn
              disabled={preview.index === preview.items.length - 1}
              onClick={() => move(1)}
            >
              下一条
            </Btn>
          </div>
          <Player key={current.id} a={preview.a} item={current} />
        </Modal>
      )}
    </div>
  );
}
export function ProfileHeader({ a, c, children }) {
  const p = a.profile || a.scans[0] || {};
  const [err, E] = useState(""),
    [zoom, Z] = useState(false);
  return (
    <section className="panel creatorHead">
      <div className="identity">
        <button
          className="zoom"
          aria-label="查看头像"
          disabled={!a.profile}
          onClick={() => Z(true)}
        >
          <Avatar a={a} />
        </button>
        <div>
          {zoom && (
            <Modal title={"@" + handle(a)} close={() => Z(false)}>
              <img
                className="avatarZoom"
                src={mediaPath(a.handle, "avatar")}
                alt="头像"
              />
            </Modal>
          )}
          <div className="row">
            <Name a={a} />
            <small>@{handle(a)}</small>
            <Tag>{a.niche}</Tag>
            {a.area !== "待核" && <small>{a.area}</small>}
          </div>
          <div className="metrics">
            {[
              ["关注", p.following],
              ["粉丝", p.followers ?? a.followers],
              ["获赞", p.likes],
              ["已发布", p.published],
            ].map(([key, v]) => (
              <span key={key}>
                <b title={fmt(v)}>{fmt(v)}</b>
                {key}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="bioText">
        <p dir="auto">{p.bio || "未获取公开简介"}</p>
        {p.link && (
          <External url={p.link}>
            <Link2 size={15} />
            {p.link}
          </External>
        )}
      </div>
      <div className="spread profileTools">
        <div className="row">
          <External url={origin(a)}>TikTok 主页</External>
          <Btn
            icon={RefreshCw}
            disabled={c.blocked || c.status?.task?.state === "busy"}
            onClick={() => c.collect(origin(a)).catch((e) => E(e.message))}
          >
            刷新主页
          </Btn>
        </div>
        {children}
      </div>
      <small>
        {err ||
          (p.stamp
            ? "主页快照 · " + stamp(p.stamp)
            : "尚无公开主页快照，点击刷新主页尝试读取。")}
      </small>
    </section>
  );
}
function Player({ a, item }) {
  const [ready, R] = useState(false),
    [extra, set] = useState(null),
    [mode, M] = useState("local"),
    [frame, F] = useState(0),
    [unavailable, U] = useState(false);
  useEffect(() => {
    let keep = true;
    readMedia(a.handle, item.id, a.profile?.uid)
      .then((x) => {
        if (keep) {
          set({ ...item, ...x });
          if (hosted && !x.src && !x.frames) M("failed");
          if (x.frames) M((v) => (v === "failed" ? "local" : v));
        }
      })
      .catch(() => {
        if (keep) {
          set(false);
          if (hosted) M("failed");
        }
      });
    return () => {
      keep = false;
    };
  }, [a.handle, item.id]);
  const x = extra || item,
    photo = x.photo,
    frames = Math.min(40, x.frames || 0),
    path = (kind) =>
      hosted && kind === "movie"
        ? extra?.src || undefined
        : hosted && kind.startsWith("frame-")
          ? extra?.photos?.[frame]
          : mediaPath(a.handle, item.id, kind);
  const title = x.caption || item.caption,
    official = mode === "official" || mode === "failed";
  return (
    <div className="watch">
      <div className="screen">
        {official ? (
          <iframe
            title="TikTok 官方播放器"
            src={
              "https://www.tiktok.com/player/v1/" +
              item.id +
              "?autoplay=1&music_info=1&description=1"
            }
            allow="autoplay; fullscreen"
            referrerPolicy="no-referrer"
          />
        ) : photo ? (
          <>
            <img
              alt="图文作品"
              src={frames ? path("frame-" + frame) : path("picture")}
              onError={() => {
                U(true);
                M("failed");
              }}
            />
            {frames > 1 && (
              <div className="slideTools">
                <button
                  aria-label="上一张"
                  disabled={!frame}
                  onClick={() => F(frame - 1)}
                >
                  <ChevronLeft />
                </button>
                {frame + 1} / {frames}
                <button
                  aria-label="下一张"
                  disabled={frame + 1 >= frames}
                  onClick={() => F(frame + 1)}
                >
                  <ChevronRight />
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            {!ready && (
              <span className="pendingMovie" role="status">
                正在载入视频…
              </span>
            )}
            <video
              onLoadedData={() => R(true)}
              aria-label="作品播放"
              autoPlay
              muted
              controls
              playsInline
              poster={path("picture")}
              src={path("movie")}
              onError={() => {
                U(true);
                M("failed");
              }}
            />
          </>
        )}
      </div>
      <div className="clipInfo">
        <div className="identity">
          <Avatar a={a} />
          <div>
            <Name a={a} />
            <small>@{handle(a)}</small>
          </div>
        </div>
        <div className="spread">
          <External url={origin(a) + (photo ? "/photo/" : "/video/") + item.id}>
            打开原帖
          </External>
          <Btn onClick={() => M(official ? "local" : "official")}>
            {official ? "重试站内预览" : "官方播放器"}
          </Btn>
        </div>
        {unavailable && official && (
          <small>
            预览不可用，已切至官方播放器。如仍无法播放，请打开原帖。
          </small>
        )}
        <p dir="auto">{title || "未获取文案"}</p>
        <small>
          {[
            x.published ? stamp(x.published) : item.at,
            x.region,
            photo ? "图文" : x.seconds ? x.seconds + " 秒" : "",
            x.ad ? "含广告标记" : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </small>
        <div className="clipStats">
          {[
            ["播放", x.views],
            ["点赞", x.likes],
            ["评论", x.comments],
            ["收藏", x.saves],
            ["分享", x.shares],
          ].map(([k, v]) => (
            <div key={k}>
              <small>{k}</small>
              <b>{fmt(v)}</b>
            </div>
          ))}
        </div>
        {x.music && (
          <div>
            <Music2 size={14} /> {x.music} · {x.artist}
          </div>
        )}
        {x.sku && (
          <div>
            <ShoppingBag size={15} /> 商品 ID　{x.sku}
          </div>
        )}
        <small>
          {item.detailStamp &&
            item.detailStamp !== item.observed &&
            "互动详情沿用 " + stamp(item.detailStamp) + " · "}
          {extra === null
            ? "正在核验原帖详情…"
            : extra
              ? hosted
                ? "归档时的作品数据，横线表示未获取"
                : "原帖公开数据 · TikWM · 可能与快照不同"
              : item.observed
                ? "原帖快照 · " + stamp(item.observed)
                : "仅显示归档资料，暂未获取原帖详情"}
        </small>
      </div>
    </div>
  );
}
export function PostPreview({ a, p }) {
  const [opened, set] = useState(false);
  const id = p.url.match(/\/(?:video|photo)\/(\d{10,25})(?:[/?#]|$)/)?.[1];
  const item = opened && clips(a).find((x) => x.id === id);
  if (!id) return null;
  return (
    <>
      <button
        className="miniPreview"
        onClick={() => set(true)}
        aria-label="预览原帖"
      >
        <Thumb a={a} item={{ id }} mini />
      </button>
      {item && (
        <Modal title="原帖预览" close={() => set(false)}>
          <Player a={a} item={item} />
        </Modal>
      )}
    </>
  );
}
export function Gallery({ a, analyze, archive }) {
  const all = clips(a),
    featured = all.filter((x) => x.featured);
  const [scope, S] = useState(
      !archive && featured.length ? "主页选样" : "全部作品",
    ),
    [order, O] = useState("默认顺序"),
    [index, I] = useState(null);
  const groups = ["早期", "近期", "置顶"].filter((g) =>
    all.some((x) => x.group === g),
  );
  const rows =
    scope === "主页选样"
      ? featured
      : scope === "历史归档"
        ? all.filter((x) => !x.featured)
        : scope === "商品线索"
          ? all.filter((x) => x.sku)
          : groups.includes(scope)
            ? all.filter((x) => x.group === scope)
            : all;
  const metric = { 点赞优先: "likes", 分享优先: "shares", 收藏优先: "saves" }[
    order
  ];
  if (metric) rows.sort((x, y) => (y[metric] ?? -1) - (x[metric] ?? -1));
  if (order === "播放优先")
    rows.sort((x, y) => (y.views ?? -1) - (x.views ?? -1));
  if (order === "发布时间优先")
    rows.sort((x, y) => (y.published || "").localeCompare(x.published || ""));
  const x = rows[index];
  useEffect(() => {
    if (index === null) return;
    function key(e) {
      if (["VIDEO", "IFRAME"].includes(e.target.tagName)) return;
      if (e.key === "ArrowLeft" && index > 0) I(index - 1);
      if (e.key === "ArrowRight" && index < rows.length - 1) I(index + 1);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [index, rows.length]);
  return (
    <>
      <div className="spread">
        <div className="row">
          <Select
            label="作品范围"
            value={scope}
            options={[
              ...(featured.length ? ["主页选样"] : []),
              "全部作品",
              "历史归档",
              ...groups,
              "商品线索",
            ]}
            onChange={S}
          />
          <Select
            label="作品排序"
            value={order}
            options={[
              "默认顺序",
              "播放优先",
              "点赞优先",
              "分享优先",
              "收藏优先",
              ...(all.some((x) => x.published) ? ["发布时间优先"] : []),
            ]}
            onChange={O}
          />
          <small>
            {rows.length} 条
            {order === "发布时间优先" ? " · 已知日期倒序，未知排后" : ""} ·{" "}
            {scope === "主页选样" ? "公开选样可能含置顶" : "主页及历史归档去重"}
            {a.profile?.itemsStamp
              ? " · 选样保留自 " + stamp(a.profile.itemsStamp)
              : ""}
          </small>
        </div>
        <Next onClick={analyze}>
          {a.scans.length ? "查看自动研究" : "查看研究摘要"}
        </Next>
      </div>
      {rows.length ? (
        <div className="gallery">
          {rows.map((v, i) => (
            <button
              key={v.id}
              title={v.caption}
              aria-label={"预览作品 " + (i + 1)}
              onClick={() => I(i)}
            >
              <Thumb a={a} item={v} />
              <span className="clipCaption">
                {v.caption || v.at || "打开作品详情"}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <Empty>
          {all.length ? "没有已识别商品 ID 的作品" : "暂未获取公开作品"}
          <External url={origin(a)}>查看 TikTok 主页</External>
        </Empty>
      )}
      {x && (
        <Modal
          close={() => I(null)}
          title={
            <span className="row">
              <Btn
                disabled={!index}
                aria-label="上一条"
                icon={ChevronLeft}
                onClick={() => I(index - 1)}
              />
              作品 {index + 1} / {rows.length}
              <Btn
                disabled={index === rows.length - 1}
                aria-label="下一条"
                icon={ChevronRight}
                onClick={() => I(index + 1)}
              />
            </span>
          }
        >
          <Player key={x.id} item={x} a={a} />
        </Modal>
      )}
    </>
  );
}
