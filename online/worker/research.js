import { shared } from "./contract.js";
const researchError = (message, status = 409) =>
  Object.assign(Error(message), { status });
export async function workspace(store, board) {
  const state = await store.get(board.researchKey || "research/workspace");
  if (!state) throw researchError("尚未初始化私有研究工作区", 503);
  const current = await state.json();
  for (const a of current.db.accounts) {
    const p = a.profile;
    if (!p) continue;
    if (
      a.followers != null &&
      a.followers !== p.followers &&
      !a.history.some((x) => x.date === a.date && x.followers === a.followers)
    )
      a.history.push({
        date: a.date,
        followers: a.followers,
        source: "旧档案",
      });
    const latest = a.scans?.[0],
      comparison = board.health?.[p.uid]?.prev;
    if (latest && latest.stamp === p.stamp && comparison)
      latest.comparison = comparison;
    a.followers = p.followers;
    a.date = p.stamp.slice(0, 10);
  }
  return current;
}
async function publishDB(store, board, current, db) {
  if (!current?.db || db?.mode !== "local")
    throw researchError("仅允许私有工作区", 400);
  const result = shared.Workspace.safeParse(db);
  if (!result.success)
    throw researchError(
      "研究数据未通过校验，请核对账号、作品与路径关联。",
      400,
    );
  const revision = crypto.randomUUID();
  const state = {
    ...current,
    revision,
    db: result.data,
    dirty: true,
    changedAt: new Date().toISOString(),
  };
  delete state.etag;
  const raw = JSON.stringify(state);
  if (new TextEncoder().encode(raw).length > 13000000)
    throw researchError("研究数据过大，请先导出备份。", 413);
  const key = "research/versions/" + revision;
  await store.put(key, raw);
  board.researchKey = key;
  board.researchRev = revision;
  return state;
}
export async function recordCapture(store, board, capture, entry) {
  const current = await workspace(store, board);
  const { profile: p, samples, source, warnings = [] } = capture;
  const cap = {
    ...p,
    url: "https://www.tiktok.com/@" + p.handle,
    comparison: board.health?.[p.uid]?.prev || undefined,
    origin: source,
    warnings,
    samples,
  };
  const db = shared.mergeCapture(current.db, cap);
  const a = db.accounts[0];
  const previous = new Map((a.profile?.archive || []).map((x) => [x.id, x]));
  const archive = entry.clips.slice(0, 3000).map((x) => ({
    ...x,
    observed:
      x.observed ||
      (x.featured
        ? p.stamp
        : previous.get(x.id)?.observed || entry.previous?.stamp || p.stamp),
  }));
  a.profile = {
    ...p,
    itemsStamp: p.stamp,
    items: samples.slice(0, 11).map(({ id, caption, views }) => ({
      id,
      caption,
      views,
      width: null,
      height: null,
    })),
    archive,
  };
  await publishDB(store, board, current, db);
  return a.id;
}
export function attachResearch(entry, state) {
  const a = state.db.accounts.find((x) => x.profile?.uid === entry.uid);
  if (!a)
    return {
      ...entry,
      privateReview: {
        notes: [],
        routes: [],
        evidence: [],
        captures: entry.privateReview?.captures || [],
      },
    };
  return {
    ...entry,
    privateReview: {
      ...entry.privateReview,
      notes: Object.entries(a.notes)
        .filter(([k, v]) => shared.questions[k] && v)
        .map(([k, v]) => [shared.questions[k], v]),
      routes: a.routes.map(({ type, status, path }) => ({
        type,
        status,
        path,
      })),
      evidence: a.evidence.map(({ kind, topic, note }) => ({
        kind,
        topic,
        note,
      })),
    },
  };
}
function ghReady(env) {
  return !!(
    env.ATLAS_GITHUB_TOKEN &&
    /^[\w-]+\/[\w.-]+$/.test(env.ATLAS_PRIVATE_REPO || "")
  );
}
function info(env, state) {
  const connected = ghReady(env);
  return {
    revision: state.revision,
    dirty: !!state.dirty,
    syncedAt: state.syncedAt,
    connected,
    automatic: state.automatic,
    commit: state.commit,
    message: state.dirty
      ? "已保存到私有站点 · GitHub 待备份"
      : "私有站点 · 已备份至 GitHub",
  };
}
async function backup(env, state) {
  if (!ghReady(env)) throw researchError("未配置私库写入凭据。", 503);
  const name = env.ATLAS_PRIVATE_REPO;
  const api = async (path, body) => {
    const r = await fetch("https://api.github.com/repos/" + name + path, {
      method: body ? "PUT" : "GET",
      headers: {
        "user-agent": "Growth-Atlas",
        authorization: "Bearer " + env.ATLAS_GITHUB_TOKEN,
        accept: "application/vnd.github+json",
        "content-type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "manual",
      signal: AbortSignal.timeout(23000),
    });
    if (!r.ok) throw researchError("GitHub 同步失败，请检查权限或版本。", 409);
    return r.json();
  };
  const repo = await api("");
  if (
    !repo.private ||
    repo.visibility !== "private" ||
    repo.full_name !== name ||
    !repo.permissions?.push
  )
    throw researchError("私有仓库身份或权限不匹配。");
  const path = "/contents/atlas.json.gz",
    remote = await api(path);
  if (!state.githubSha || remote.sha !== state.githubSha)
    throw researchError("GitHub 版本已变化，已停止覆盖，请先核对两端档案。");
  if (!state.dirty) return;
  const raw = JSON.stringify(shared.Workspace.parse(state.db));
  const data = await new Response(
    new Response(raw).body.pipeThrough(new CompressionStream("gzip")),
  ).arrayBuffer();
  let bytes = "";
  for (let k = 0; k < data.byteLength; k += 16384)
    bytes += String.fromCharCode(...new Uint8Array(data.slice(k, k + 16384)));
  const saved = await api(path, {
    message: "Sync private research workspace",
    content: btoa(bytes),
    sha: state.githubSha,
  });
  if (!saved.content?.sha) throw researchError("GitHub 未返回版本编号。");
  state.githubSha = saved.content.sha;
  state.dirty = false;
  state.syncedAt = new Date().toISOString();
}
export async function researchRequest(env, action, input) {
  const store = env.BUCKET;
  const manifest = await store.get("data/board");
  if (!manifest?.etag) throw researchError("工作区不可用。", 503);
  const board = await manifest.json();
  let state = await workspace(store, board);
  if (env.ATLAS_JOB_DIGEST) {
    const receipt = await (await store.get("automation/receipt"))?.json();
    state.dirty = receipt?.revision !== manifest.etag;
    state.syncedAt = receipt?.at || state.syncedAt;
    state.automatic = true;
    state.commit = receipt?.commit;
  }
  if (action === "workspace") return { ...info(env, state), db: state.db };
  if (action === "status") return info(env, state);
  if (!["save", "sync"].includes(action)) throw researchError("未知操作", 404);
  if (!input.rev || input.rev !== state.revision)
    throw researchError("另一个窗口已更新研究资料，请刷新后重试。");
  if (action === "save") {
    if (input.db?.mode === "local" && Array.isArray(input.db.accounts)) {
      for (const a of input.db.accounts) {
        const old = state.db.accounts.find((x) => x.id === a.id);
        if (!old?.profile) continue;
        a.profile = old.profile;
        a.scans = old.scans;
        a.followers = old.profile.followers;
        a.date = old.profile.stamp.slice(0, 10);
      }
    }
    state = await publishDB(store, board, state, input.db);
  } else {
    await backup(env, state);
    if (!state.syncedAt || state.dirty) return info(env, state);
    const key = "research/versions/" + crypto.randomUUID();
    await store.put(key, JSON.stringify(state));
    board.researchKey = key;
  }
  const ok = await store.put("data/board", JSON.stringify(board), {
    onlyIf: { etagMatches: manifest.etag },
  });
  if (!ok) throw researchError("工作区发生并发更新，请核对后再保存。");
  return info(env, state);
}
