import { Gallery, ProfileHeader, PostPreview } from "./Profile";
import { live, privateSite } from "./service";
import { ScanReport } from "./Collector";
import { Insights } from "./Insights";
import { brief } from "./data";
import React, { useState } from "react";
import {
  Link2,
  Share2,
  ArrowRight,
  FileDown,
  ChevronRight,
  CheckCircle2,
  Plus,
  ArrowUpRight,
} from "lucide-react";
import {
  stats,
  gaps,
  groups,
  questions,
  types,
  today,
  uid,
  rate,
  Post,
  Account,
  Route,
  median,
} from "./model";
import {
  Btn,
  Panel,
  Field,
  Pen,
  Add,
  Select,
  SearchBox,
  Empty,
  Tag,
  Who,
  External,
  Next,
  short,
  fmt,
  pct,
} from "./ui";
export const af = [
  ["name", "账号名称", "wide", true],
  ["handle", "账号唯一标识（不含 @）", null, true],
  ["platform", "发布平台", null, true],
  ["niche", "垂类", null, true],
  ["area", "市场 / 语言", null, true],
  ["url", "主页或待查短链", "url"],
  ["zone", "发布时间时区", null, true],
  ["date", "采集日", "date", true],
  ["followers", "粉丝数", "count"],
];
export const postFields = [
  ["url", "原帖链接", "url"],
  ["group", "样本分组", ["早期", "近期", "置顶", "对照", "公开选样"]],
  ["window", "观察窗口", ["累计", "24h", "72h", "7d"]],
  ["at", "原帖时间（账号时区）", null, false, "YYYY-MM-DD HH:mm"],
  ["checked", "采集日", "date", true],
  ...Object.entries({
    seconds: "时长（秒）",
    views: "播放",
    likes: "点赞",
    comments: "评论",
    shares: "分享",
    saves: "收藏",
    sku: "商品 ID / SKU",
    source: "口径与证据来源",
  }).map(([k, l]) => [
    k,
    l,
    ["sku", "source"].includes(k) ? undefined : "count",
  ]),
  ["pattern", "开场结构", null, false, "如 局部揭晓、痛点演示"],
  ["format", "形式", ["", "视频", "图文", "直播切片", "其他"]],
  [
    "traffic",
    "流量标识（公开线索）",
    ["", "未知", "商业披露", "广告标记", "自有后台自然", "自有后台付费"],
  ],
  ["hook", "0–2 秒 · 视觉、声音与承诺", "text"],
  ["proof", "过程 · 动作、镜头、卖点与可信证据", "text"],
  ["cta", "结尾 · 购买指引、评论意图、反例", "text"],
];
export function postEditor(c, a, p) {
  c.edit(
    "作品拆解",
    p || Post.parse({ id: uid(), group: "近期", checked: today() }),
    postFields,
    (v) => c.nest(a, "posts", v),
    p ? () => c.drop(a, "posts", p) : null,
    null,
    "近期按新到旧，早期按旧到新。新增近期作品置顶于该组。未知数字留空。",
  );
}
export function routeEditor(c, a, r) {
  c.edit(
    "平台与跳转路径",
    r || { id: uid(), type: types[0], date: today(), status: "待核实" },
    [
      ["type", "变现类型", types],
      [
        "status",
        "核验程度",
        ["待核实", "文案线索", "入口可见", "落地已核", "订单已核"],
      ],
      [
        "path",
        "每一跳的实际去向",
        "wide",
        true,
        "视频 → 主页 → 集合页 → 商品 → 支付",
      ],
      ["url", "可回查的落地页", "url"],
      ["date", "核验日期", "date", true],
      ["sku", "SKU / 商品编号"],
      ["events", "账号、素材、事件、归因窗口与对账键", "text"],
      ["note", "证据 / 失败节点 / 地区与设备限制", "text"],
    ],
    (v) => c.nest(a, "routes", v),
    r ? () => c.drop(a, "routes", r) : null,
  );
}
function Notes({ a, c }) {
  const [notes, set] = useState(a.notes);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        c.account({ ...a, notes });
      }}
    >
      <div className="grid">
        {groups.map(([title, qs], i) => (
          <Panel key={title} title={i + 1 + "　" + title}>
            {Object.entries(qs).map(([k, q]) => (
              <Field
                key={k}
                label={q}
                as="text"
                value={notes[k] || ""}
                onBlur={() => {
                  if (JSON.stringify(notes) !== JSON.stringify(a.notes))
                    c.account({ ...a, notes });
                }}
                onChange={(e) => set({ ...notes, [k]: e.target.value })}
              />
            ))}
          </Panel>
        ))}
      </div>
      <div className="actions">
        <button className="btn primary">保存研究笔记</button>
      </div>
    </form>
  );
}
function Evidence({ a, c }) {
  function edit(e) {
    c.edit(
      "研究证据",
      e || { id: uid(), date: today(), kind: "公开观察" },
      [
        [
          "kind",
          "证据类别",
          ["公开观察", "第三方索引", "经营后台", "待验证假设", "反例"],
        ],
        ["date", "核查日期", "date", true],
        ["topic", "待回答的问题", "wide", true],
        [
          "post",
          "关联作品",
          [
            ["", "不指定"],
            ...a.posts.map((p, i) => [
              p.id,
              p.group + " · " + (p.at || i + 1) + " · " + short(p.views),
            ]),
          ],
        ],
        ["url", "回查来源", "url"],
        ["note", "可见事实、覆盖范围与推论限制", "text", true],
      ],
      (v) => c.nest(a, "evidence", v),
      e ? () => c.drop(a, "evidence", e) : null,
    );
  }
  return (
    <Panel title="证据与反例" right={<Add onClick={() => edit()}>补证据</Add>}>
      {!a.evidence.length && <Empty>添加原帖、商品页或失败样本</Empty>}
      {a.evidence.map((e) => {
        let p = a.posts.find((x) => x.id === e.post);
        return (
          <div key={e.id} className="entry">
            <div className="spread">
              <div className="row">
                <Tag i={e.kind === "反例" ? 3 : 1}>{e.kind}</Tag>
                <b>{e.topic}</b>
              </div>
              <Pen onClick={() => edit(e)} />
            </div>
            <p>{e.note}</p>
            <small>
              {e.date}　
              <External url={e.url}>{e.url ? "核查来源" : ""}</External>　
              {p && <External url={p.url}>关联作品 {p.at}</External>}
            </small>
          </div>
        );
      })}
    </Panel>
  );
}
export function Posts({ a, c }) {
  let [g, G] = useState(""),
    [q, Q] = useState(""),
    [sort, S] = useState(""),
    [w, W] = useState("");
  let ps = a.posts.filter(
    (p) =>
      (!g || p.group === g) &&
      (!w || p.window === w) &&
      [
        p.sku,
        p.pattern,
        p.format,
        p.traffic,
        p.hook,
        p.proof,
        p.cta,
        p.at,
        p.url,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  if (sort) ps.sort((a, b) => (b[sort] ?? -1) - (a[sort] ?? -1));
  const mid = median(ps.map((p) => p.views));
  return (
    <>
      <Insights posts={ps} />
      <Panel
        className="tablePanel"
        title={"作品样本 · " + ps.length}
        right={
          <div className="row">
            <Btn icon={FileDown} onClick={() => c.csv(a)}>
              CSV
            </Btn>
            <Add onClick={() => postEditor(c, a)}>录入作品</Add>
          </div>
        }
      >
        <div className="row inner">
          <SearchBox
            value={q}
            onChange={Q}
            placeholder="搜索开头、商品 ID、时间"
          />
          <Select
            value={g}
            onChange={G}
            options={[
              ["", "全部组别"],
              "早期",
              "近期",
              "置顶",
              "对照",
              "公开选样",
            ]}
          />
          <Select
            value={w}
            onChange={W}
            options={[["", "全部窗口"], "累计", "24h", "72h", "7d"]}
          />
          <Select
            value={sort}
            onChange={S}
            options={[
              ["", "样本顺序"],
              ["views", "播放最高"],
              ["shares", "分享最高"],
              ["saves", "收藏最高"],
            ]}
          />
          <small>中位播放 {fmt(mid)}</small>
        </div>
        {ps.length ? (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "样本 / " + a.zone,
                    "开场与动作",
                    "播放",
                    "分享",
                    "收藏",
                    "秒",
                    "商品 ID",
                    "原帖",
                    "",
                  ].map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ps.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Tag i={p.group === "近期" ? 0 : 1}>
                        {p.group} · {p.window}
                      </Tag>
                      <small>{p.at || "时间待核"}</small>
                    </td>
                    <td className="wrap">
                      {p.hook || "待拆解"}
                      <small>{p.proof}</small>
                    </td>
                    <td>{fmt(p.views)}</td>
                    <td>{fmt(p.shares)}</td>
                    <td>{fmt(p.saves)}</td>
                    <td>{fmt(p.seconds)}</td>
                    <td>{p.sku || "—"}</td>
                    <td>
                      {live && a.platform.toLowerCase() === "tiktok" && (
                        <PostPreview a={a} p={p} />
                      )}
                      {p.url ? <External url={p.url}>查看</External> : "—"}
                    </td>
                    <td>
                      <Pen onClick={() => postEditor(c, a, p)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>可逐条录入，或从数据中心批量导入 CSV</Empty>
        )}
        <div className="note">
          按实际记录显示，空值代表未知。点击编辑可查看完整内容、来源与结尾指引。
        </div>
      </Panel>
    </>
  );
}
export function Research({ a, c }) {
  const p = a.profile;
  const visible = p?.archive?.filter(
    (x) => !p.items.length || p.items.some((i) => i.id === x.id),
  );
  if (!a.scans.length && visible?.length) {
    const adapted = {
      ...a,
      scans: [
        {
          ...p,
          stamp: p.itemsStamp || p.stamp,
          url: a.url,
          samples: visible,
          origin: p.items.length ? "公开主页选样" : "历史归档原帖",
          warnings: [],
        },
      ],
    };
    return <AccountResearch a={a} c={c} reportAccount={adapted} />;
  }
  return <AccountResearch a={a} c={c} reportAccount={a} />;
}
function AccountResearch({ a, c, reportAccount }) {
  const visual = live && a.platform.toLowerCase() === "tiktok";
  const [tab, T] = useState(
      c.view === "report"
        ? reportAccount.scans.length
          ? 5
          : 0
        : c.view === "archive" && visual
          ? 6
          : visual && a.profile
            ? 6
            : a.scans?.length
              ? 5
              : visual
                ? 6
                : 0,
    ),
    s = stats(a);
  const tabs = [
    "研究摘要",
    "拆解笔记",
    "原帖样本",
    "证据与反例",
    "追踪快照",
    ...(reportAccount.scans?.length ? ["自动研究"] : []),
  ];
  const gs = gaps(a);
  const actions = (
    <div className="row">
      {!visual && a.url && <External url={a.url}>查看主页</External>}
      <Btn onClick={() => c.copy(brief(a))}>复制深研任务</Btn>
      <Btn onClick={() => c.editAccount(a)}>编辑账号</Btn>
      <Btn icon={FileDown} onClick={() => c.report(a)}>
        报告
      </Btn>
      <Btn className="primary" icon={Share2} onClick={() => c.share(a)}>
        {privateSite ? "限时分享" : "分享摘要"}
      </Btn>
    </div>
  );
  return (
    <>
      {visual ? (
        <ProfileHeader a={a} c={c}>
          {actions}
        </ProfileHeader>
      ) : (
        <>
          <div className="spread">
            <Who a={a} />
            {actions}
          </div>
          <small>
            {a.platform}　{a.area}　{a.niche}　采集于 {a.date}
            {a.scans?.length ? " UTC" : ""}　粉丝 {fmt(a.followers)}
          </small>
        </>
      )}
      <div className="tabs">
        {visual && (
          <button className={tab === 6 ? "active" : ""} onClick={() => T(6)}>
            作品预览
          </button>
        )}
        {tabs.map((v, i) => (
          <button
            key={v}
            className={tab === i ? "active" : ""}
            onClick={() => T(i)}
          >
            {v}
          </button>
        ))}
      </div>
      {tab === 6 && visual && (
        <Gallery
          a={a}
          archive={c.view === "archive"}
          analyze={() => T(reportAccount.scans.length ? 5 : 0)}
        />
      )}
      {tab === 5 && reportAccount.scans?.length > 0 && (
        <ScanReport a={reportAccount} c={c} />
      )}
      {tab === 0 && (
        <>
          <div className="kpis">
            {[
              ["早期中位", short(s.base)],
              ["近期中位", short(s.mid)],
              ["头部占比", pct(s.top)],
              ["去最高后", short(s.trim)],
            ].map(([t, v]) => (
              <Panel key={t}>
                <small>{t}</small>
                <strong className="big">{v}</strong>
              </Panel>
            ))}
          </div>
          <div className="grid">
            <Panel title="研究进度" right={<Tag>{7 - gs.length} / 7</Tag>}>
              <p>
                {gs.join(" · ") || "七项检查已完成，继续验证结论与商业结果。"}
              </p>
              <div className="row">
                <Next onClick={() => T(2)}>补样本</Next>
                <Next onClick={() => T(3)}>查证据</Next>
                <Next onClick={() => T(1)}>写笔记</Next>
              </div>
            </Panel>
            <Panel
              title="变现路径"
              right={<Next onClick={() => c.go(4)}>平台对接</Next>}
            >
              {a.routes.map((r) => (
                <p key={r.id}>
                  <Tag>{r.status}</Tag>　{r.path}
                </p>
              ))}
              {!a.routes.length && (
                <Btn onClick={() => routeEditor(c, a)}>建立第一条路径</Btn>
              )}
            </Panel>
          </div>
          <div className="grid">
            {groups.map(([title, qs]) => (
              <Panel
                key={title}
                title={title}
                right={<Next onClick={() => T(1)}>编辑</Next>}
              >
                {Object.keys(qs).map(
                  (k) => a.notes[k] && <p key={k}>{a.notes[k]}</p>,
                )}
                {!Object.keys(qs).some((k) => a.notes[k]) && (
                  <small>待研究 · {Object.values(qs)[0]}</small>
                )}
              </Panel>
            ))}
          </div>
          <div className="row">
            <Btn className="primary" onClick={() => c.go(6)}>
              设计跨类迁移
            </Btn>
            <Btn onClick={() => c.go(7)}>加入实验看板</Btn>
          </div>
        </>
      )}
      {tab === 1 && <Notes a={a} c={c} />}
      {tab === 2 && <Posts a={a} c={c} />}
      {tab === 3 && <Evidence a={a} c={c} />}
      {tab === 4 && (
        <Panel
          title="粉丝变化"
          right={
            <Add
              onClick={() =>
                c.edit(
                  "新增追踪快照",
                  { date: today(), followers: null, source: "" },
                  [
                    ["date", "日期", "date", true],
                    ["followers", "粉丝", "count", true],
                    ["source", "数据来源与口径", "wide", true],
                  ],
                  (v) => c.account({ ...a, history: [...a.history, v] }),
                )
              }
            >
              记录快照
            </Add>
          }
        >
          {[
            { date: a.date, followers: a.followers, source: "账号档案" },
            ...a.history.filter(
              (x) => x.date !== a.date || x.followers !== a.followers,
            ),
          ]
            .sort((x, y) => y.date.localeCompare(x.date))
            .map((v, i) => (
              <div key={i} className="entry spread">
                <span>
                  {v.date}　{v.source}
                </span>
                <b>{fmt(v.followers)}</b>
              </div>
            ))}
          <p className="hint">
            只比较同源快照。手动追踪点独立保留，已采集的账号以公开主页的最新快照为准。
          </p>
        </Panel>
      )}
    </>
  );
}
