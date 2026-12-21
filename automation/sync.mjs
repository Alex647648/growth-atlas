import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import assert from "node:assert/strict";

const e = process.env;
const repo = JSON.parse(fs.readFileSync(e.GITHUB_EVENT_PATH)).repository;
assert(
  repo.private &&
    repo.full_name === e.GITHUB_REPOSITORY &&
    e.GITHUB_REF === "refs/heads/main",
);
assert(/^https:\/\/[a-z0-9.-]+\.chatgpt\.site$/.test(e.ATLAS_SITE));
assert(e.ATLAS_JOB_KEY && e.ATLAS_DISPATCH);
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const dest = "private-board/";
const hash = (s) => createHash("sha256").update(s).digest("hex");
const exists = fs.existsSync;
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const write = (f, v) => fs.writeFileSync(f, JSON.stringify(v, null, 2) + "\n");
async function request(op, body = {}) {
  const res = await fetch(e.ATLAS_SITE + "/jobs/" + op, {
    method: "POST",
    redirect: "error",
    headers: {
      "content-type": "application/json",
      "OAI-Sites-Authorization": "Bearer " + e.ATLAS_DISPATCH,
      "x-atlas-job": e.ATLAS_JOB_KEY,
    },
    signal: AbortSignal.timeout(85000),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw Error(op + " failed (" + res.status + ")");
  return res.json();
}
const marker = ".atlas-state.json";
const receipt = exists(marker) ? read(marker) : {};
const remoteSha = git("rev-parse", "HEAD:atlas.json.gz");
const tree = git("rev-parse", "HEAD:private-board");
const initial = e.INITIAL === "true";
const plan = await request("plan", { initial });
if (receipt.sha)
  assert(
    receipt.sha === remoteSha && receipt.tree === tree,
    "Unrecognized change to the private backup. Review before retrying.",
  );
if (plan.expected !== remoteSha) {
  assert(
    receipt.expected === plan.expected && receipt.sha === remoteSha,
    "Conflicting workspace version",
  );
  await request("ack", { ...receipt, commit: git("rev-parse", "HEAD") });
}
let errors = 0,
  completed = 0,
  added = 0;
const done = { ...(receipt.done || {}) };
async function processItem(key, run) {
  if (done[key]) return;
  try {
    const v = await run();
    done[key] = true;
    completed++;
    added += v.added || 0;
  } catch {
    errors++;
    console.warn("One inbox submission failed; retained for retry.");
  }
}
if (exists("inbox")) {
  for (const name of fs
    .readdirSync("inbox")
    .filter((n) => /^[\w-]+\.(txt|json)$/.test(n))) {
    const file = "inbox/" + name;
    if (!fs.lstatSync(file).isFile() || fs.statSync(file).size > 950000) {
      errors++;
      continue;
    }
    const raw = fs.readFileSync(file, "utf8");
    if (name.endsWith(".txt")) {
      for (const link of new Set(
        raw
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean),
      ))
        await processItem(hash(name + "\n" + link), () =>
          request("submit", { link }),
        );
    } else
      await processItem(hash(name + "\n" + raw), () =>
        request("commerce", { rows: JSON.parse(raw) }),
      );
  }
}
const inboxErrors = errors;
const begin = Date.now();
const ids = e.GITHUB_EVENT_NAME === "push" ? [] : plan.ids;
async function refreshDue() {
  while (ids.length && Date.now() - begin < 24 * 60 * 1000) {
    const uid = ids.shift();
    try {
      const data = await request("refresh", { uid, initial });
      if (!data.skipped) completed++;
      added += data.added || 0;
    } catch {
      errors++;
      console.warn(
        "A profile could not be refreshed. Last good capture retained.",
      );
    }
  }
}
await Promise.all([refreshDue(), refreshDue()]);
if (ids.length) console.warn("Deferred to next run:", ids.length);
console.log(
  "Profiles tracked:",
  plan.count,
  "tasks saved:",
  completed,
  "new works:",
  added,
  "failed:",
  errors,
);
if (
  !errors &&
  !completed &&
  plan.backed &&
  receipt.revision === plan.revision &&
  exists("monitor.json")
) {
  console.log("Backup current. Nothing to transfer.");
  process.exit(0);
}
const snapshot = await request("snapshot");
const { board, db, revision, expected } = snapshot;
assert(
  db.mode === "local" && board.cards.length > 0 && expected === remoteSha,
  "Workspace version mismatch",
);
assert(!board.grants && !board.tickets);
const previous = JSON.parse(
  gunzipSync(fs.readFileSync(dest + "board.json.gz")),
);
const keys = new Set(board.cards.map((c) => c.key));
assert(
  previous.cards.every((old) => board.cards.some((c) => c.uid === old.uid)),
  "Missing archive, stopped",
);
for (const c of board.cards) {
  assert(/^[a-f0-9]{64}$/.test(c.key));
  const path = dest + c.key + ".json.gz";
  const raw = exists(path)
    ? gunzipSync(fs.readFileSync(path)).toString("utf8")
    : (await request("object", { key: c.key })).raw;
  assert(
    hash(raw) === c.key && JSON.parse(raw).uid === c.uid,
    "Snapshot verification failed",
  );
  if (!exists(path)) fs.writeFileSync(path, gzipSync(raw));
}
for (const c of previous.cards) {
  if (
    !keys.has(c.key) &&
    /^[a-f0-9]{64}$/.test(c.key) &&
    exists(dest + c.key + ".json.gz")
  ) {
    // The previous immutable version remains recoverable from its original commit.
    git("rm", "--quiet", "--", dest + c.key + ".json.gz");
  }
}
fs.writeFileSync(dest + "board.json.gz", gzipSync(JSON.stringify(board)));
fs.writeFileSync("atlas.json.gz", gzipSync(JSON.stringify(db)));
git("add", "--", "atlas.json.gz", dest);
const updated = {
  revision,
  sha: git("rev-parse", ":atlas.json.gz"),
  tree: git("rev-parse", git("write-tree") + ":private-board"),
  expected,
  done,
};
if (
  updated.sha === receipt.sha &&
  updated.tree === receipt.tree &&
  revision === receipt.revision
)
  updated.expected = receipt.expected;
const summary = {
  captured: board.stamp,
  revision,
  accounts: board.cards.length,
  works: board.cards.reduce((n, c) => n + c.total, 0),
  rows: board.cards.map((c) => {
    const h = board.health?.[c.uid];
    return {
      handle: c.handle,
      stamp: c.stamp,
      followers: c.followers,
      change: h?.windows?.[1] || null,
      last: h?.prev || null,
      alerts: h?.alerts || [],
      failedAt: board.failures?.[c.uid]?.stamp || null,
    };
  }),
};
write("monitor.json", summary);
git("add", "--", "monitor.json");
write(marker, updated);
git("add", "--", marker);
if (git("status", "--short")) {
  git("config", "user.name", "growth-atlas[bot]");
  git("config", "user.email", "github-actions[bot]@users.noreply.github.com");
  git("commit", "-m", "Save verified private Growth Atlas snapshot");
  git("push", "origin", "HEAD:main");
}
const commit = git("rev-parse", "HEAD");
assert(git("ls-remote", "origin", "refs/heads/main").split(/\s/)[0] === commit);
if (
  revision !== receipt.revision ||
  !plan.backed ||
  updated.sha !== receipt.sha
) {
  const ack = await request("ack", {
    revision,
    sha: updated.sha,
    commit,
    expected,
  });
  console.log(
    ack.current
      ? "Snapshot confirmed"
      : "Concurrent change queued for next run",
  );
}
if (errors) console.log("Consult the private monitor for details.");
if (inboxErrors) process.exitCode = 1;
