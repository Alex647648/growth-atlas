import { atlasMcp } from "./mcp.js";
import { jobRequest, trackCollection } from "./jobs.js";
import {
  workspace,
  recordCapture,
  attachResearch,
  researchRequest,
} from "./research.js";
import { readPublic, runCollection } from "./collect.js";
const html = "__PAGE__";
const headers = {
  "cache-control": "private, no-store, max-age=0",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-robots-tag": "noindex, nofollow, noarchive",
  "content-security-policy":
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: https://*.tiktokcdn.com https://*.tiktokcdn-us.com https://*.tiktokcdn-eu.com; frame-src https://www.tiktok.com; media-src https://*.tiktokcdn.com https://*.tiktokcdn-us.com https://*.tiktokcdn-eu.com https://*.tiktokv.com https://*.tiktokv-us.com; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "x-frame-options": "DENY",
};
const reply = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, "content-type": "application/json; charset=utf-8" },
  });
const deny = (status = 403) =>
  reply({ error: "访问未获授权、链接已撤销或已到期" }, status);
const enc = new TextEncoder();
const rand = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
const hash = async (text) =>
  Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text))),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
const valid = (x) => typeof x === "string" && /^[0-9a-f]{64}$/.test(x);
const uid = (x) => typeof x === "string" && /^\d{1,25}$/.test(x);
const read = async (bucket, key) => (await bucket.get(key))?.json();
const counters = new Map();
function allowed(ip, n) {
  const slot = Math.floor(Date.now() / 60000);
  if (counters.size > 2000) counters.clear();
  const prev = counters.get(ip);
  if (prev?.slot === slot) return ++prev.calls <= n;
  counters.set(ip, { slot, calls: 1 });
  return true;
}
function cdn(v) {
  try {
    const u = new URL(v);
    return u.protocol === "https:" &&
      /\.(?:tiktokcdn(-us|-eu)?|tiktokv(-us)?)\.com$/.test(u.hostname) &&
      !u.username &&
      !u.password &&
      !u.port
      ? u.href
      : "";
  } catch {
    return "";
  }
}
async function play(env, card, clip) {
  const target = "https://www.tiktok.com/@" + card.handle + "/video/" + clip.id;
  try {
    const media = await readPublic(env, target, true);
    if (media.id !== clip.id || media.uid !== card.uid) return {};
    const photos = (media.photos || []).slice(0, 40).map(cdn).filter(Boolean);
    const src = cdn(media.src);
    if (src || photos.length) return { src, photos, music: media.music };
  } catch {}

  try {
    const r = await fetch(
      "https://www.tikwm.com/api/?url=" + encodeURIComponent(target),
      { redirect: "manual", signal: AbortSignal.timeout(8000) },
    );
    const d = (await r.json()).data;
    if (
      !r.ok ||
      !d ||
      d.privateItem ||
      d.private_item ||
      d.id !== clip.id ||
      String(d.author?.id) !== card.uid ||
      d.author.unique_id?.toLowerCase() !== card.handle
    )
      return {};
    return {
      src: cdn(d.wmplay) || cdn(d.play),
      photos: (d.images || []).slice(0, 40).map(cdn).filter(Boolean),
      music: String(d.music_info?.title || "").slice(0, 180),
    };
  } catch {
    return {};
  }
}
async function ingest(request, env, key) {
  const token = request.headers.get("x-atlas-upload");
  if (
    !valid(token) ||
    !valid(env.ATLAS_UPLOAD_DIGEST) ||
    (await hash(token)) !== env.ATLAS_UPLOAD_DIGEST
  )
    return deny();
  if (key === "verify") {
    const keys = await request.json();
    if (
      !Array.isArray(keys) ||
      keys.length > 9 ||
      !keys.every((x) => valid(x) || x === "board")
    )
      return deny(400);
    const results = [];
    for (const name of keys) {
      const v = await env.BUCKET.get("data/" + name);
      results.push(v ? await hash(await v.text()) : null);
    }
    return reply({ results });
  }
  if (!valid(key) && key !== "board") return deny(400);
  const raw = await request.text();
  if (raw.length > 6000000) return deny(413);
  const obj = JSON.parse(raw);
  if (key === "board") {
    if (await env.BUCKET.head("data/board"))
      return reply({ error: "已有在线索引，禁止整库覆盖。" }, 409);
    if (
      !obj.cards?.length ||
      !obj.cards.every(
        (x) => uid(x.uid) && valid(x.key) && /^[\w.]{1,64}$/.test(x.handle),
      )
    )
      return deny(400);
  } else if (
    !uid(obj.uid) ||
    !Array.isArray(obj.clips) ||
    (await hash(raw)) !== key
  )
    return deny(400);
  if (key === "board") {
    if (
      !(await env.BUCKET.put("data/board", raw, {
        onlyIf: { etagDoesNotMatch: "*" },
      }))
    )
      return deny(409);
  } else await env.BUCKET.put("data/" + key, raw);
  return reply({ saved: true });
}
async function handler(request, env, ctx) {
  const url = new URL(request.url),
    p = url.pathname;
  const id = request.headers.get("oai-authenticated-user-id");
  const email = request.headers
    .get("oai-authenticated-user-email")
    ?.trim()
    .toLowerCase();
  const owner = !!(
    id &&
    email &&
    env.ATLAS_OWNER &&
    email === env.ATLAS_OWNER.toLowerCase()
  );
  const store = env.BUCKET;
  if (request.method === "GET") {
    if (p.startsWith("/studio") || p.startsWith("/media/")) {
      if (!owner) return deny();
      if (p.startsWith("/media/")) {
        const match = p.match(
          /^\/media\/([\w.]{1,64})\/(avatar|\d{10,25})\/picture$/,
        );
        if (!match) return deny(404);
        const board = await read(store, "data/board");
        const card = board?.cards.find((x) => x.handle === match[1]);
        if (!card) return deny(404);
        const item = await read(store, "data/" + card.key);
        if (item?.uid !== card.uid) return deny(404);
        const src =
          match[2] === "avatar"
            ? item.avatar
            : item.clips.find((x) => x.id === match[2])?.pic;
        if (!src?.startsWith("data:image/jpeg;base64,")) return deny(404);
        return new Response(
          Uint8Array.from(atob(src.split(",")[1]), (c) => c.charCodeAt(0)),
          { headers: { ...headers, "content-type": "image/jpeg" } },
        );
      }
      const asset = {
        "/studio": ["__STUDIO_HTML__", "text/html"],
        "/studio.js": ["__STUDIO_JS__", "text/javascript"],
        "/studio.css": ["__STUDIO_CSS__", "text/css"],
      }[p];
      if (!asset) return deny(404);
      return new Response(asset[0], {
        headers: {
          ...headers,
          "content-type": asset[1] + "; charset=utf-8",
          "content-security-policy": headers["content-security-policy"].replace(
            "style-src 'self'",
            "style-src 'self' 'unsafe-inline'",
          ),
        },
      });
    }

    const file = {
      "/": [html, "text/html"],
      "/app.js": ["__SCRIPT__", "text/javascript"],
      "/app.css": ["__STYLE__", "text/css"],
    }[p];
    if (file)
      return new Response(file[0], {
        headers: { ...headers, "content-type": file[1] + "; charset=utf-8" },
      });
    return deny(404);
  }
  if (request.method !== "POST") return deny(405);
  if (p === "/mcp")
    return atlasMcp(request, env, owner, () => allowed("owner-mcp", 6));
  if (p.startsWith("/jobs/")) {
    const secret = request.headers.get("x-atlas-job");
    if (
      id ||
      email ||
      request.headers.has("origin") ||
      !valid(secret) ||
      !valid(env.ATLAS_JOB_DIGEST) ||
      (await hash(secret)) !== env.ATLAS_JOB_DIGEST
    )
      return deny();
    try {
      const payload = await request.text();
      if (payload.length > 1000000) return deny(413);
      return reply(await jobRequest(env, p.slice(6), JSON.parse(payload)));
    } catch (e) {
      return reply({ error: "后台任务未完成" }, e.status || 503);
    }
  }
  if (p.startsWith("/ingest/")) return ingest(request, env, p.slice(8));
  if (
    request.headers.get("x-atlas-view") !== "1" ||
    request.headers.get("origin") !== url.origin ||
    request.headers.get("content-type") !== "application/json"
  )
    return deny();
  const ip = request.headers.get("cf-connecting-ip") || "shared";
  if (!allowed(ip, 150))
    return reply({ error: "访问频率过高，请稍后重试。" }, 429);
  if (p.startsWith("/api/studio/") && !owner) return deny();
  const text = await request.text();
  if (text.length > (p === "/api/studio/save" ? 13000000 : 4096))
    return deny(413);
  const input = JSON.parse(text);
  let grant = null;
  if (input.ticket !== undefined) {
    if (!id || !email || !valid(input.ticket)) return deny();
    grant = await read(store, "grants/" + (await hash(input.ticket)));
    if (
      !grant ||
      grant.expires <= Date.now() ||
      !grant.email ||
      email !== grant.email
    )
      return deny();
  } else if (!owner) return deny();
  if (p.startsWith("/api/studio/")) {
    if (!owner || grant) return deny();
    try {
      return reply(
        await researchRequest(env, p.slice("/api/studio/".length), input),
      );
    } catch (e) {
      return reply(
        { error: e.status ? e.message : "工作区暂时不可用，请稍后重试。" },
        e.status || 503,
      );
    }
  }
  if (p === "/api/revoke" || p === "/api/grants") {
    if (grant || !owner) return deny();
    if (p === "/api/revoke") {
      if (!valid(input.key)) return deny(400);
      await store.delete("grants/" + input.key);
      return reply({ ok: true });
    }
    const list = [];
    let cursor;
    do {
      const page = await store.list({
        prefix: "grants/",
        include: ["customMetadata"],
        cursor,
      });
      for (const o of page.objects)
        list.push({
          key: o.key.slice(7),
          ...o.customMetadata,
          recipient: decodeURIComponent(o.customMetadata.recipient || ""),
        });
      cursor = page.truncated ? page.cursor : null;
    } while (cursor);
    return reply({ list });
  }
  if (p === "/api/collect") {
    if (!owner || grant) return deny();
    if (!allowed(ip + "-collect", 6))
      return reply({ error: "采集过于频繁，请稍后重试。" }, 429);
    const task = trackCollection(env, input.link)
      .then((result) => reply(result))
      .catch((e) =>
        e.status
          ? reply({ error: e.message }, e.status)
          : reply(
              { error: "暂时无法完成采集。请检查账号库的更新时间后重试。" },
              503,
            ),
      );
    ctx?.waitUntil?.(task.then(() => undefined));
    return task;
  }
  if (p === "/api/check" && !grant && store.head) {
    const current = await store.head("data/board");
    if (!current) return deny();
    const receipt =
      env.ATLAS_JOB_DIGEST && input.monitor === true
        ? await read(store, "automation/receipt")
        : null;
    return reply({
      ok: true,
      revision: current.etag,
      backup: receipt && {
        syncedAt: receipt.at,
        dirty: receipt.revision !== current.etag,
      },
    });
  }
  const manifest = await store.get("data/board");
  if (!manifest) return reply({ error: "正在等待首批云端档案" }, 503);
  const board = await manifest.json();
  let cards = board.cards;
  if (!grant && p === "/api/board" && board.researchKey) {
    const state = await workspace(store, board);
    const labels = new Map(
      state.db.accounts.filter((a) => a.profile).map((a) => [a.profile.uid, a]),
    );
    cards = cards.map((c) => {
      const a = labels.get(c.uid);
      return a ? { ...c, niche: a.niche, area: a.area } : c;
    });
  }
  if (grant) {
    const current = cards.find((x) => x.uid === grant.uid);
    if (!current) return deny();
    const selected = grant.snapshot || current;
    if (
      selected.uid !== grant.uid ||
      (!grant.live &&
        (selected.key !== grant.version ||
          grant.cardHash !== (await hash(JSON.stringify(selected)))))
    )
      return deny();
    cards = [selected];
  }
  const revision = grant ? await hash(cards[0].key) : manifest.etag;
  if (p === "/api/check") return reply({ ok: true, revision });
  if (p === "/api/board")
    return reply({
      owner: !grant && owner,
      health: !grant ? board.health : undefined,
      failures: !grant ? board.failures : undefined,
      expires: grant?.expires,
      live: grant?.live === true,
      revision,
      stamp: grant ? cards[0].stamp : board.stamp,
      cards: cards.map(({ key, ...rest }) => {
        if (!grant) return rest;
        const {
          uid,
          handle,
          name,
          bio,
          stamp,
          avatar,
          thumbs,
          total,
          mid,
          niche,
          area,
          link,
          published,
          verified,
          likes,
          followers,
          following,
        } = rest;
        return {
          uid,
          handle,
          name,
          bio,
          stamp,
          avatar,
          thumbs: thumbs?.map(({ pic, views }) => ({ pic, views })),
          total,
          mid,
          niche,
          area,
          link,
          published,
          verified,
          likes,
          followers,
          following,
        };
      }),
    });
  const card = cards.find((x) => x.uid === input.uid);
  if (!card) return deny();
  if (p === "/api/grant") {
    if (
      !owner ||
      grant ||
      ![1, 3, 7, 14, 30].includes(input.days) ||
      typeof input.report !== "boolean"
    )
      return deny();
    if (
      input.live === false &&
      input.stamp !== undefined &&
      input.stamp !== card.stamp
    )
      return reply(
        { error: "账号已更新，请关闭弹窗并核对最新版本后再分享。" },
        409,
      );
    const recipient = String(input.email || "")
      .trim()
      .toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(recipient) || recipient.length > 180)
      return reply({ error: "请填写获邀访客的登录邮箱" }, 400);
    const ticket = rand(),
      created = Date.now();
    const v = {
      uid: card.uid,
      live: input.live === true,
      snapshot: input.live === false ? card : undefined,
      version: card.key,
      cardHash: await hash(JSON.stringify(card)),
      expires: created + input.days * 86400000,
      created,
      report: input.report,
      email: recipient,
    };
    await store.put("grants/" + (await hash(ticket)), JSON.stringify(v), {
      customMetadata: {
        handle: card.handle,
        created: String(created),
        expires: String(v.expires),
        mode: v.live ? "live" : v.snapshot ? "fixed" : "legacy",
        scope: v.report ? "report" : "profile",
        recipient: encodeURIComponent(recipient),
      },
    });
    return reply({ ticket, expires: v.expires });
  }
  const entry = await read(store, "data/" + card.key);
  if (!entry || entry.uid !== card.uid) return deny(404);
  if (p === "/api/account") {
    if (input.stamp && input.stamp !== card.stamp)
      return reply({ error: "账号已有更新，请重新打开。" }, 409);
    if (!grant) {
      if (board.researchKey)
        return reply(attachResearch(entry, await workspace(store, board)));
      return reply(entry);
    }
    return reply({
      uid: entry.uid,
      itemsStamp: entry.itemsStamp,
      avatar: entry.avatar,
      clips: entry.clips.map(
        ({
          id,
          caption,
          views,
          photo,
          seconds,
          likes,
          comments,
          shares,
          saves,
          published,
          region,
          featured,
          detailStamp,
          observed,
          pic,
          sku,
        }) => ({
          id,
          caption,
          views,
          photo,
          seconds,
          likes,
          comments,
          shares,
          saves,
          published,
          region,
          featured,
          detailStamp,
          observed,
          pic,
          product: !!sku,
        }),
      ),
      report: grant.report ? entry.report : undefined,
    });
  }
  if (p === "/api/play") {
    const clip = entry.clips.find((x) => x.id === input.clip);
    if (!clip) return deny();
    if (!allowed(ip + "-movie", 30)) return deny(429);
    return reply(await play(env, card, clip));
  }
  return deny(404);
}
export default {
  async fetch(request, env, ctx) {
    try {
      return await handler(request, env, ctx);
    } catch {
      return reply({ error: "请求未完成，请稍后重试" }, 503);
    }
  },
};
