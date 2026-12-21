import { sum, median, rate } from "../online/worker/metrics.js";
import { z } from "zod";
import LZ from "lz-string";
const str = z.string().max(5000),
  title = z.string().trim().min(1).max(160),
  id = z.string().regex(/^[\w.-]{1,100}$/);
const num = z.number().nonnegative().max(Number.MAX_SAFE_INTEGER);
const count = num.int().nullable().default(null);
const url = z
  .union([z.literal(""), z.url({ protocol: /^https?$/ }).max(2048)])
  .default("");
const day = z.iso.date();
export const types = [
  "独立站",
  "TikTok Shop",
  "联盟分销",
  "社交引流",
  "线索咨询",
  "品牌合作",
  "待核实",
];
export const phases = ["待设计", "验证中", "待复盘", "已归档"];
export const groups = [
  [
    "定位与起号",
    {
      audience: "谁在什么场景遇到什么问题？",
      start: "最早可见内容、首个突破点与缺失期",
      offer: "主推品、价格、差异和购买阻力",
    },
  ],
  [
    "内容与起量",
    {
      hook: "首屏如何抓住注意力？",
      proof: "中段如何演示、建立信任和揭晓结果？",
      cadence: "时长、频次、标题词与系列节奏",
      traffic: "推荐、搜索、达人、投放依据与未知项",
    },
  ],
  [
    "成交与留存",
    {
      cta: "行动指引、评论异议及客服承接",
      retention: "履约、退款、复购和留存机会",
    },
  ],
  [
    "复制与反证",
    {
      mechanism: "最小可复制动作与原因假设",
      limit: "失败对照、资源门槛、不可照搬的条件",
      next: "下一步如何用对照实验推翻假设？",
    },
  ],
];
export const questions = Object.assign({}, ...groups.map((x) => x[1]));
export const metrics = {
  views: "内容播放",
  clicks: "入口点击",
  visits: "有效到达",
  cart: "加购 / 留资",
  checkout: "发起结账",
  orders: "支付订单",
  approved: "结算订单",
  repeat: "复购订单",
};
export const money = {
  gmv: "支付总额",
  refund: "退款金额",
  revenue: "已结佣金 / 服务费",
  cogs: "商品成本",
  delivery: "履约成本",
  fees: "平台及佣金费用",
  ads: "广告花费",
  other: "内容及其他成本",
};
export const dims = [
  "受众需求相似",
  "视觉证据可复现",
  "商品利益匹配",
  "购买路径可用",
  "素材与成本可控",
];
export const Post = z.object({
  id,
  group: z.enum(["早期", "近期", "置顶", "对照", "公开选样"]),
  url,
  at: str.default(""),
  views: count,
  likes: count,
  comments: count,
  shares: count,
  saves: count,
  seconds: count,
  sku: str.default(""),
  pattern: str.default(""),
  format: str.default(""),
  traffic: str.default(""),
  hook: str.default(""),
  proof: str.default(""),
  cta: str.default(""),
  source: str.default(""),
  checked: day.optional(),
  window: str.default("累计"),
});
export const Route = z.object({
  id,
  type: z.enum(types),
  path: title,
  url,
  sku: str.default(""),
  status: z.enum(["待核实", "文案线索", "入口可见", "落地已核", "订单已核"]),
  date: day,
  note: str.default(""),
  events: str.default(""),
});
export const Evidence = z.object({
  id,
  date: day,
  kind: z.enum(["公开观察", "第三方索引", "经营后台", "待验证假设", "反例"]),
  topic: title,
  note: title.or(str.min(1)),
  url,
  post: str.default(""),
});
export const Capture = z.object({
  handle: title,
  uid: id,
  name: title,
  bio: str,
  link: url,
  followers: count,
  likes: count,
  published: count,
  url,
  origin: title,
  comparison: z
    .object({
      since: z.iso.datetime(),
      followers: z.number().nullable(),
      matched: count,
      views: z.number().nullable(),
    })
    .optional(),
  stamp: z.iso.datetime(),
  warnings: z.array(str),
  samples: z
    .array(
      z.object({
        id,
        caption: str,
        views: count,
        likes: count,
        comments: count,
        shares: count,
        saves: count,
        seconds: count,
        published: z.union([z.literal(""), z.iso.datetime()]),
        ad: z.boolean(),
        sku: str,
        photo: z.boolean(),
        region: str,
        detail: z.boolean(),
      }),
    )
    .min(1)
    .max(11),
});
export const Profile = z.object({
  uid: z.string().regex(/^\d+$/),
  handle: title,
  name: title,
  bio: str,
  verified: z.boolean(),
  following: count,
  followers: count,
  likes: count,
  published: count,
  link: url,
  stamp: z.iso.datetime(),
  itemsStamp: z.iso.datetime().optional(),
  archive: z
    .array(
      Capture.shape.samples.element.extend({
        id: z.string().regex(/^\d{10,25}$/),
        observed: z.iso.datetime(),
        detailStamp: z.iso.datetime().optional(),
      }),
    )
    .max(3000)
    .optional(),
  items: z
    .array(
      z.object({
        id: z.string().regex(/^\d{10,25}$/),
        caption: str,
        views: count,
        width: count,
        height: count,
      }),
    )
    .max(11),
});
export const Account = z.object({
  profile: Profile.optional(),
  id,
  name: title,
  handle: title,
  platform: title,
  area: title,
  niche: title,
  date: day,
  followers: count,
  url,
  zone: str.default("PT"),
  notes: z
    .object(
      Object.fromEntries(
        Object.keys(questions).map((k) => [k, str.optional()]),
      ),
    )
    .default({}),
  scans: z.array(Capture).max(12).default([]),
  posts: z.array(Post).default([]),
  routes: z.array(Route).default([]),
  evidence: z.array(Evidence).default([]),
  history: z
    .array(z.object({ date: day, followers: count, source: str }))
    .default([]),
});
export const Flow = z.object({
  id,
  account: id,
  route: id,
  start: day,
  end: day,
  model: z.enum(["自营", "佣金 / 服务"]),
  currency: z.string().regex(/^[A-Z]{3}$/),
  campaign: title,
  source: title,
  sku: str.default(""),
  ...Object.fromEntries(Object.keys(metrics).map((k) => [k, count])),
  ...Object.fromEntries(
    Object.keys(money).map((k) => [k, num.nullable().default(null)]),
  ),
});
export const Transfer = z.object({
  id,
  account: id,
  target: title,
  keep: title.or(str.min(1)),
  change: str.min(1),
  risk: str,
  scores: z.array(z.int().min(0).max(4)).length(5),
  script: str,
});
export const Test = z.object({
  id,
  account: id,
  transfer: str.default(""),
  goal: title,
  control: str,
  variant: str,
  measure: title,
  threshold: num.nullable(),
  direction: z.enum(["提高", "降低"]),
  owner: str,
  date: day,
  status: z.enum(phases),
  a: num.nullable(),
  b: num.nullable(),
  sample: str,
  decision: str,
});
export const Workspace = z
  .object({
    version: z.literal(1),
    mode: z.enum(["demo", "local"]),
    accounts: z.array(Account),
    flows: z.array(Flow),
    transfers: z.array(Transfer),
    tests: z.array(Test),
  })
  .superRefine((db, ctx) => {
    const fail = (message) => ctx.addIssue({ code: "custom", message });
    function unique(rows, key = (x) => x.id) {
      if (new Set(rows.map(key)).size !== rows.length)
        fail("重复记录，请检查账号、帖子或编号");
    }
    const map = new Map(db.accounts.map((a) => [a.id, a]));
    unique(db.accounts);
    unique(db.accounts, (a) =>
      (a.platform + "::" + a.handle.replace(/^@/, "")).toLowerCase(),
    );
    for (const a of db.accounts) {
      if (a.profile) {
        if (
          a.profile.handle !== a.handle.replace(/^@/, "").toLowerCase() ||
          a.platform.toLowerCase() !== "tiktok" ||
          a.scans.some((s) => s.uid !== a.profile.uid)
        )
          fail("主页账号与档案不一致，请核查账号标识");
        unique(a.profile.items);
        unique(a.profile.archive || []);
      }
      unique(a.posts);
      unique(
        a.posts.filter((p) => p.url),
        (p) => {
          const u = new URL(p.url);
          u.hash = "";
          for (const k of [...u.searchParams.keys()])
            if (k.startsWith("utm_") || ["share_id", "_t", "_r"].includes(k))
              u.searchParams.delete(k);
          return u.href + "|" + p.window;
        },
      );
      unique(a.routes);
      unique(a.evidence);
      for (const e of a.evidence)
        if (e.post && !a.posts.some((p) => p.id === e.post))
          fail("找不到证据关联的作品");
    }
    for (const list of [db.flows, db.transfers, db.tests]) {
      unique(list);
      for (const item of list)
        if (!map.has(item.account)) fail("找不到关联账号");
    }
    for (const f of db.flows) {
      if (!map.get(f.account)?.routes.some((r) => r.id === f.route))
        fail("找不到关联路径");
      if (f.start > f.end) fail("请核对起止日期");
      if (f.orders != null && (f.approved > f.orders || f.repeat > f.orders))
        fail("结算或复购订单超过支付订单");
    }
    for (const t of db.tests)
      if (
        t.transfer &&
        !db.transfers.some(
          (x) => x.id === t.transfer && x.account === t.account,
        )
      )
        fail("找不到关联迁移方案");
  });
export const today = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
export const uid = () => crypto.randomUUID();
export const empty = () => ({
  version: 1,
  mode: "local",
  accounts: [],
  tests: [],
  flows: [],
  transfers: [],
});
export { sum, median, rate };
export const by = (a, g) => a.posts.filter((p) => p.group === g);
export function stats(a, n = 16, w = "累计") {
  let cohort = (g) =>
    by(a, g)
      .filter((p) => p.window === w)
      .slice(0, n);
  let recent = cohort("近期"),
    early = cohort("早期"),
    v = recent.map((p) => p.views).filter((x) => x != null);
  function density(k) {
    const valid = recent.filter((p) => p[k] != null && p.views != null);
    return rate(sum(valid.map((x) => x[k])), sum(valid.map((x) => x.views)));
  }
  return {
    recent,
    early,
    v,
    base: median(early.map((x) => x.views)),
    mid: median(v),
    total: sum(v),
    share: density("shares"),
    save: density("saves"),
    top: v.length ? rate(Math.max(...v), sum(v)) : null,
    trim: median([...v].sort((x, y) => y - x).slice(1)),
    card: recent.filter((x) => x.sku).length,
    hits: v.filter((x) => x >= 1000000).length,
  };
}
export function finance(f) {
  const costs = ["cogs", "delivery", "fees", "ads", "other"].map((k) => f[k]);
  const net =
    f.model === "自营"
      ? f.gmv == null || f.refund == null
        ? null
        : f.gmv - f.refund
      : f.revenue;
  const profit =
    net == null || costs.some((x) => x == null) ? null : net - sum(costs);
  return {
    net,
    profit,
    cvr: rate(f.orders, f.visits),
    roas: rate(f.gmv, f.ads),
    cpp: rate(f.ads, f.orders),
    aov: rate(f.gmv, f.orders),
    rpm: rate(profit, f.views),
  };
}
export const score = (t) => sum(t.scores) * 5;
export const fit = (t) =>
  t.scores.some((x) => x === 0)
    ? "先补条件"
    : score(t) >= 75
      ? "优先测试"
      : score(t) >= 50
        ? "小样验证"
        : "暂缓";
export const lift = (t) =>
  t.a && t.b != null
    ? ((t.b - t.a) / t.a) * (t.direction === "提高" ? 1 : -1)
    : null;
export function gaps(a) {
  let s = stats(a);
  return [
    [s.early.filter((x) => x.views != null).length >= 16, "补足早期 16 条"],
    [s.v.length >= 16, "补足近期 16 条"],
    [a.notes.hook && a.notes.proof, "拆开场与证据"],
    [a.notes.traffic && a.notes.cadence, "记录流量依据"],
    [
      a.routes.some((r) => ["落地已核", "订单已核"].includes(r.status)),
      "核验落地",
    ],
    [a.evidence.some((e) => e.kind === "反例"), "找失败对照"],
    [a.notes.limit && a.notes.next, "明确复制边界"],
  ]
    .filter((x) => !x[0])
    .map((x) => x[1]);
}
export const Public = z.object({
  name: title,
  platform: title,
  niche: title,
  date: day,
  followers: count,
  base: num.nullable(),
  mid: num.nullable(),
  n: count,
  top: num.nullable(),
  paths: z.array(z.enum(types)).max(30),
  insight: str.max(600),
  batch: z
    .object({
      n: count,
      mid: num.nullable(),
      top: num.nullable(),
      checked: day,
      facts: z.array(z.string().max(850)).max(3),
    })
    .optional(),
});
export function snapshot(a, insight = "") {
  let s = stats(a);
  return Public.parse({
    ...a,
    base: s.base,
    mid: s.mid,
    n: s.v.length,
    top: s.top,
    paths: [...new Set(a.routes.map((r) => r.type))],
    insight,
  });
}
export const encode = (data) =>
  LZ.compressToEncodedURIComponent(JSON.stringify(Public.parse(data)));
export function decode(text) {
  if (!text || text.length > 3500) throw Error();
  return Public.parse(JSON.parse(LZ.decompressFromEncodedURIComponent(text)));
}
