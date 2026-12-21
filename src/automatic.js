import { Account, Workspace } from "./model.js";
import { analysis, fmt, videoUrl } from "../online/worker/analysis.js";
export { analysis };
function publishedAt(iso, zone) {
  if (!iso) return "";
  const tz =
    { PT: "America/Los_Angeles", ICT: "Asia/Ho_Chi_Minh", UTC: "UTC" }[zone] ||
    zone;
  try {
    return new Intl.DateTimeFormat("sv-SE", {
      timeZone: tz,
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
export function mergeCapture(db, cap) {
  const old = db.accounts.find(
    (a) =>
      a.platform.toLowerCase() === "tiktok" &&
      a.handle.replace(/^@/, "").toLowerCase() === cap.handle,
  );
  if (
    (old?.profile?.uid && old.profile.uid !== cap.uid) ||
    (old?.scans?.[0]?.uid && old.scans[0].uid !== cap.uid)
  )
    throw Error("同名账号的稳定 ID 已改变，请先核查改名或转手情况");
  const prior = old?.scans || [],
    result = analysis(cap, prior[0]),
    date = cap.stamp.slice(0, 10);
  const a = old
    ? Account.parse(old)
    : Account.parse({
        id: "tk-" + cap.uid,
        name: cap.name,
        handle: cap.handle,
        platform: "TikTok",
        area: "待核",
        niche: result.niche,
        date,
        url: cap.url,
        zone: "UTC",
      });
  if (
    !old &&
    db.accounts.some(
      (row) =>
        row.id === a.id ||
        row.scans?.[0]?.uid === cap.uid ||
        row.profile?.uid === cap.uid,
    )
  )
    throw Error("已有相同平台 ID，请核对账号更名后再归档");
  if (
    old &&
    a.followers != null &&
    !a.history.some((h) => h.date === a.date && h.followers === a.followers)
  )
    a.history.push({
      date: a.date,
      followers: a.followers,
      source: "此前档案",
    });
  a.date = date;
  a.url = cap.url;
  a.followers = cap.followers ?? a.followers;
  if (a.niche === "待分类") a.niche = result.niche;
  if (
    !a.history.some((h) => h.date === date && h.followers === cap.followers) &&
    cap.followers != null
  )
    a.history.push({
      date,
      followers: cap.followers,
      source: cap.origin + " / 公开索引",
    });
  a.scans = [cap, ...prior].slice(0, 12);
  for (const p of cap.samples) {
    const match = a.posts.find(
      (row) =>
        row.window === "累计" &&
        (row.id === p.id || row.url.split(/[?#]/)[0].endsWith("/" + p.id)),
    );
    if (match && match.group !== "公开选样") continue;
    const data = {
      id: p.id,
      url: videoUrl(cap, p),
      group: "公开选样",
      window: "累计",
      at: publishedAt(p.published, a.zone),
      checked: date,
      source: cap.origin + (p.detail ? " + TikWM" : "") + " · " + p.caption,
      views: p.views,
      likes: p.likes,
      comments: p.comments,
      shares: p.shares,
      saves: p.saves,
      seconds: p.seconds,
      sku: p.sku,
      format: p.photo ? "图文" : p.detail ? "视频" : "",
      traffic: p.ad ? "广告标记" : "未知",
    };
    if (!match) a.posts.push(data);
    else
      Object.assign(match, {
        ...data,
        id: match.id,
        sku: p.sku || match.sku,
        traffic: p.ad ? "广告标记" : match.traffic,
      });
  }
  const hints = [
    ["top", result.top, "公开观察", "本轮最高播放"],
    ["low", result.low, "公开观察", "本轮低位对照"],
    ["share", result.shareLeader, "公开观察", "本轮最高分享密度"],
  ];
  for (const [key, p, kind, topic] of hints)
    if (p) {
      const e = {
        id: "atlas-" + key,
        date,
        kind,
        topic,
        note: "播放 " + fmt(p.views) + "。" + p.caption,
        url: videoUrl(cap, p),
      };
      a.evidence = [e, ...a.evidence.filter((x) => x.id !== e.id)];
    }
  for (const [id, cond, type, path, url, sku] of [
    [
      "bio",
      cap.link,
      result.path === "社交平台" ? "社交引流" : "待核实",
      "主页 → " + result.route,
      cap.link,
      "",
    ],
    [
      "shop",
      cap.samples.some((x) => x.sku),
      "TikTok Shop",
      "作品 → 商品卡索引",
      cap.samples.find((x) => x.sku)
        ? videoUrl(
            cap,
            cap.samples.find((x) => x.sku),
          )
        : "",
      cap.samples.find((x) => x.sku)?.sku,
    ],
  ]) {
    if (
      !cond ||
      a.routes.some(
        (r) =>
          (r.type === type && type === "TikTok Shop") ||
          r.url === url ||
          r.id === "atlas-" + id,
      )
    )
      continue;
    a.routes.push({
      id: "atlas-" + id,
      type,
      path,
      url,
      status: "文案线索",
      sku,
      date,
      note: "公开字段线索，未验证实际落地与成交。",
    });
  }
  const out = {
    ...db,
    accounts: [a, ...db.accounts.filter((x) => x.id !== a.id)],
  };
  return Workspace.parse(out);
}
