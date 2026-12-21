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
const rate = new Map();
function allowed(ip, n) {
  const slot = Math.floor(Date.now() / 60000);
  if (rate.size > 2000) rate.clear();
  const prev = rate.get(ip);
  if (prev?.slot === slot) return ++prev.calls <= n;
  rate.set(ip, { slot, calls: 1 });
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
async function play(card, clip) {
  try {
    const target =
      "https://www.tiktok.com/@" + card.handle + "/video/" + clip.id;
    const r = await fetch(
      "https://www.tikwm.com/api/?url=" + encodeURIComponent(target),
      { redirect: "error", signal: AbortSignal.timeout(8000) },
    );
    const d = (await r.json()).data;
    if (
      !r.ok ||
      !d ||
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
  await env.BUCKET.put("data/" + key, raw);
  return reply({ saved: true });
}
async function handler(request, env) {
  const url = new URL(request.url),
    p = url.pathname;
  if (request.method === "GET") {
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
  if (p.startsWith("/ingest/")) return ingest(request, env, p.slice(8));
  if (
    request.headers.get("x-atlas-view") !== "1" ||
    request.headers.get("origin") !== url.origin ||
    request.headers.get("content-type") !== "application/json"
  )
    return deny();
  const ip = request.headers.get("cf-connecting-ip") || "shared";
  if (!allowed(ip, 150)) return deny(429);
  const text = await request.text();
  if (text.length > 4096) return deny(413);
  const input = JSON.parse(text);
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
  const board = await read(store, "data/board");
  if (!board) return reply({ error: "正在等待首批云端档案" }, 503);
  const cards = grant
    ? board.cards.filter((x) => x.uid === grant.uid && x.key === grant.version)
    : board.cards;
  if (!cards.length) return deny();
  if (grant && grant.cardHash !== (await hash(JSON.stringify(cards[0]))))
    return deny();
  if (p === "/api/check") return reply({ ok: true });
  if (p === "/api/board")
    return reply({
      owner: !grant && owner,
      expires: grant?.expires,
      stamp: board.stamp,

      cards: cards.map(({ key, ...rest }) => rest),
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
    const recipient = String(input.email || "")
      .trim()
      .toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(recipient) || recipient.length > 180)
      return reply({ error: "请填写获邀访客的登录邮箱" }, 400);
    const ticket = rand(),
      created = Date.now();
    const v = {
      uid: card.uid,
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
        scope: v.report ? "report" : "profile",
        recipient: encodeURIComponent(recipient),
      },
    });
    return reply({ ticket, expires: v.expires });
  }
  const entry = await read(store, "data/" + card.key);
  if (!entry || entry.uid !== card.uid) return deny(404);
  if (p === "/api/account") {
    if (!grant) return reply(entry);
    return reply({
      uid: entry.uid,
      itemsStamp: entry.itemsStamp,
      avatar: entry.avatar,
      clips: entry.clips.map(({ sku, ...x }) => ({ ...x, product: !!sku })),
      report: grant.report ? entry.report : undefined,
    });
  }
  if (p === "/api/play") {
    const clip = entry.clips.find((x) => x.id === input.clip);
    if (!clip) return deny();
    if (!allowed(ip + "-movie", 30)) return deny(429);
    return reply(await play(card, clip));
  }
  return deny(404);
}
export default {
  async fetch(request, env) {
    try {
      return await handler(request, env);
    } catch {
      return reply({ error: "请求未完成，请稍后重试" }, 503);
    }
  },
};
