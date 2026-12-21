import { analysis } from "./analysis.js";

const problem = (message, status = 422) =>
  Object.assign(new Error(message), { status });
const linkForReader = (value) => {
  let u;
  try {
    u = new URL(String(value).trim());
  } catch {
    throw problem("请输入完整的 TikTok 主页、作品或分享链接。", 400);
  }
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    u.port ||
    u.href.length > 2048 ||
    !/^(?:(?:www|m|vm|vt)\.)?tiktok\.com$/.test(u.hostname) ||
    !(
      /^\/@[\w.]{1,64}(?:\/(?:video|photo)\/\d{10,25})?\/?$/.test(u.pathname) ||
      /^\/t\/[\w-]{4,100}\/?$/.test(u.pathname) ||
      (/^(vm|vt)\./.test(u.hostname) && /^\/[\w-]{4,100}\/?$/.test(u.pathname))
    )
  )
    throw problem("仅支持 TikTok 官方 HTTPS 主页、作品和分享链接。", 400);
  return u.origin + u.pathname;
};
export async function readPublic(env, link, play = false) {
  const url = env.ATLAS_READER_URL;
  if (
    !/^https:\/\/[a-z0-9-]+\.vercel\.app\/api\/read$/.test(url) ||
    !env.ATLAS_READER_KEY
  )
    throw problem("云端采集服务尚未配置。", 503);
  const result = await fetch(url, {
    method: "POST",
    redirect: "manual",
    headers: {
      "content-type": "application/json",
      "x-atlas-key": env.ATLAS_READER_KEY,
    },
    body: JSON.stringify({ link, play }),
    signal: AbortSignal.timeout(play ? 7500 : 62000),
  });
  if (result.status === 422)
    throw problem(String((await result.json()).error).slice(0, 190));
  if (!result.ok) throw problem("采集服务暂时不可用，原档案已保留。", 502);
  return result.json();
}
function prepare(capture, prior, oldEntry) {
  const { profile, avatar, samples, source, warnings = [] } = capture;
  const known = new Map((oldEntry?.clips || []).map((p) => [p.id, p]));
  const prev = prior && {
    stamp: prior.stamp,
    followers: prior.followers,
    samples: oldEntry.clips.filter((x) => x.featured),
  };
  const stat = analysis({ ...profile, samples }, prev);
  const clips = samples.map(({ tiny, ...post }) => {
    const old = known.get(post.id);
    known.delete(post.id);
    return {
      ...post,
      featured: true,
      pic: post.pic || old?.pic || "",
      photo: post.detail ? post.photo : old?.photo || post.photo,
    };
  });
  for (const p of known.values()) clips.push({ ...p, featured: false });
  const report = {
    n: samples.length,
    source,
    mid: stat.mid,
    trim: stat.trim,
    top: stat.concentration,
    sections: stat.sections,
  };
  if (warnings.length)
    report.sections.push(["采集覆盖范围", warnings.join(" ")]);
  const card = {
    ...profile,
    niche: prior?.niche || stat.niche,
    area: prior?.area || "待核",
    avatar: avatar?.tiny || prior?.avatar || "",
    total: clips.length,
    mid: stat.mid,
    thumbs: samples.slice(0, 3).map((p, i) => ({
      pic:
        p.tiny ||
        (prev?.samples[i]?.id === p.id ? prior.thumbs?.[i]?.pic : "") ||
        "",
      views: p.views,
    })),
  };
  const priv = oldEntry?.privateReview || {
    notes: [],
    routes: [],
    evidence: [],
    captures: [],
  };
  const captures = [...(priv.captures || [])];
  if (
    oldEntry?.report?.sections &&
    !captures.some((c) => c.stamp === prior.stamp)
  )
    captures.unshift({
      stamp: prior.stamp,
      sections: oldEntry.report.sections,
    });
  const entry = {
    uid: profile.uid,
    avatar: avatar?.pic || oldEntry?.avatar || "",
    itemsStamp: profile.stamp,
    clips,
    report,
    previous: prior,
    privateReview: { ...priv, captures: captures.slice(0, 30) },
  };
  return { entry, card, added: clips.length - (oldEntry?.clips.length || 0) };
}
export async function runCollection(env, value, reader = readPublic, record) {
  const link = linkForReader(value);
  const store = env.BUCKET;
  const capture = await reader(env, link, false);
  const { profile: p, samples } = capture;
  const requested = new URL(link).pathname
    .match(/^\/@([\w.]+)/)?.[1]
    ?.toLowerCase();
  if (
    !p ||
    typeof p.uid !== "string" ||
    !/^\d{1,25}$/.test(p.uid) ||
    !/^[\w.]{1,64}$/.test(p.handle) ||
    (requested && requested !== p.handle) ||
    !Number.isFinite(Date.parse(p.stamp)) ||
    !Array.isArray(samples) ||
    !samples.length ||
    samples.length > 12 ||
    samples.some(
      (s) =>
        typeof s.id !== "string" ||
        !/^\d{10,25}$/.test(s.id) ||
        typeof s.caption !== "string" ||
        (!s.detail && !Number.isSafeInteger(s.views)),
    ) ||
    new Set(samples.map((s) => s.id)).size !== samples.length
  )
    throw problem("没有通过账号与作品核验。原有档案保持不变。");
  for (let attempt = 0; attempt < 3; attempt++) {
    const obj = await store.get("data/board");
    if (!obj?.etag) throw problem("未能确认云端索引版本，已停止写入。", 503);
    const board = await obj.json();
    const prior = board.cards.find((x) => x.uid === p.uid);
    if (
      (prior && prior.handle !== p.handle) ||
      board.cards.some((x) => x.handle === p.handle && x.uid !== p.uid)
    )
      throw problem("账号编号与历史用户名不一致，需先核对身份。", 409);
    if (prior && Date.parse(prior.stamp) >= Date.parse(p.stamp))
      throw problem("云端已有更新的快照。", 409);
    const oldEntry =
      prior && (await (await store.get("data/" + prior.key))?.json());
    if (prior && oldEntry?.uid !== prior.uid)
      throw problem("历史档案未能核验，已停止写入。", 409);
    const { entry, card, added } = prepare(capture, prior, oldEntry);
    const bytes = JSON.stringify(entry);
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(bytes),
    );
    card.key = Array.from(new Uint8Array(digest), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
    await store.put("data/" + card.key, bytes);
    board.cards = prior
      ? board.cards.map((c) => (c.uid === p.uid ? card : c))
      : [card, ...board.cards];
    const account =
      record &&
      (board.researchKey || (await store.head?.("research/workspace")))
        ? await record(store, board, capture, entry)
        : undefined;
    board.stamp = new Date().toISOString();
    const saved = await store.put("data/board", JSON.stringify(board), {
      onlyIf: { etagMatches: obj.etag },
    });
    if (saved)
      return {
        account,
        handle: p.handle,
        added,
        total: card.total,
        count: samples.length,
        updated: !!prior,
        warnings: capture.warnings || [],
      };
  }
  throw problem("其他窗口正在更新账号库，请稍后重试。", 409);
}
