import { runCollection } from "./collect.js";
import { workspace, recordCapture, researchRequest } from "./research.js";
import { shared } from "./contract.js";

export async function trackCollection(env, link, expected) {
  try {
    return await runCollection(env, link, undefined, recordCapture);
  } catch (e) {
    const handle =
      expected?.handle ||
      String(link)
        .match(
          /^https:\/\/(?:www\.|m\.)?tiktok\.com\/@([\w.]+)(?:[/?#]|$)/i,
        )?.[1]
        ?.toLowerCase();
    if (handle)
      for (let i = 0; i < 3; i++) {
        const obj = await env.BUCKET.get("data/board");
        if (!obj?.etag) break;
        const b = await obj.json(),
          c = b.cards.find((c) => c.handle === handle);
        if (
          !c ||
          (expected && c.key !== expected.key) ||
          (e.status === 409 && e.message.includes("更新的快照"))
        )
          break;
        b.failures ??= {};
        b.failures[c.uid] = {
          stamp: new Date().toISOString(),
          reason: e.status ? e.message.slice(0, 180) : "来源超时或暂不可用",
        };
        if (
          await env.BUCKET.put("data/board", JSON.stringify(b), {
            onlyIf: { etagMatches: obj.etag },
          })
        )
          break;
      }
    throw e;
  }
}
const dueForRefresh = (b, c) =>
  (!!b.failures?.[c.uid] || Date.now() - Date.parse(c.stamp) >= 23 * 3600000) &&
  (!b.failures?.[c.uid] ||
    Date.now() - Date.parse(b.failures[c.uid].stamp) > 3 * 3600000);
export async function jobRequest(env, op, input) {
  const store = env.BUCKET;
  const manifest = await store.get("data/board"),
    b = await manifest.json();
  const receipt = await (await store.get("automation/receipt"))?.json();
  if (op === "plan") {
    const todo = b.cards
      .filter(
        (c) =>
          dueForRefresh(b, c) ||
          (input.initial === true &&
            !b.health?.[c.uid] &&
            !b.failures?.[c.uid]),
      )
      .sort((x, y) => Date.parse(x.stamp) - Date.parse(y.stamp));
    return {
      revision: manifest.etag,
      ids: todo.map((c) => c.uid),
      count: b.cards.length,
      backed: receipt?.revision === manifest.etag,
      expected: receipt?.sha || (await workspace(store, b)).githubSha,
    };
  }
  if (op === "refresh") {
    const c = b.cards.find((x) => x.uid === input.uid);
    if (!c) throw Object.assign(Error("未找到账号"), { status: 404 });
    if (
      !dueForRefresh(b, c) &&
      !(input.initial === true && !b.health?.[c.uid] && !b.failures?.[c.uid])
    )
      return { skipped: true };
    return trackCollection(env, "https://www.tiktok.com/@" + c.handle, c);
  }
  if (op === "submit") return trackCollection(env, input.link);
  if (op === "commerce") {
    const s = await workspace(store, b);
    if (
      !Array.isArray(input.rows) ||
      !input.rows.length ||
      input.rows.length > 500
    )
      throw Error();
    if (new Set(input.rows.map((x) => x.id)).size !== input.rows.length)
      throw Error();
    const flows = new Map(s.db.flows.map((f) => [f.id, f]));
    const key = (f) =>
      JSON.stringify([
        f.account,
        f.route,
        f.start,
        f.end,
        f.campaign,
        f.sku || "",
        f.currency,
        f.model,
      ]);
    for (const row of input.rows) {
      if (
        !/^feed-[\w.-]{1,90}$/.test(row.id) ||
        row.orders == null ||
        row.gmv == null ||
        !row.source?.trim() ||
        !row.route
      )
        throw Error();
      const prior = flows.get(row.id);
      if (prior && (key(prior) !== key(row) || prior.source !== row.source))
        throw Error();
      flows.set(row.id, row);
    }
    const db = shared.Workspace.parse({ ...s.db, flows: [...flows.values()] });
    if (new Set(db.flows.map(key)).size !== db.flows.length) throw Error();
    if (JSON.stringify(db.flows) !== JSON.stringify(s.db.flows))
      await researchRequest(env, "save", { rev: s.revision, db });
    return { count: input.rows.length };
  }
  if (op === "snapshot") {
    const s = await workspace(store, b);
    return {
      board: b,
      db: s.db,
      revision: manifest.etag,
      expected: receipt?.sha || s.githubSha,
    };
  }
  if (op === "object") {
    if (
      !/^[0-9a-f]{64}$/.test(input.key) ||
      !b.cards.some((c) => c.key === input.key)
    )
      throw Error();
    return { raw: await (await store.get("data/" + input.key)).text() };
  }
  if (op === "ack") {
    if (
      !/^[0-9a-f]{40}$/.test(input.sha) ||
      !/^[0-9a-f]{40}$/.test(input.commit) ||
      !input.revision
    )
      throw Error();
    if (receipt && receipt.sha !== input.expected && receipt.sha !== input.sha)
      throw Error();
    const current = input.revision === manifest.etag;
    await store.put(
      "automation/receipt",
      JSON.stringify({
        revision: input.revision,
        sha: input.sha,
        commit: input.commit,
        at: new Date().toISOString(),
      }),
    );
    return { current };
  }
  throw Error();
}
