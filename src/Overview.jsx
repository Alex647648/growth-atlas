import { Wall, clips } from "./Profile";
import { hosted, live } from "./service";
import { analysis } from "./automatic";
import React, { useState } from "react";
import {
  UsersRound,
  Film,
  ChartNoAxesCombined,
  Layers,
  ArrowDownUp,
  ArrowRight,
  ChevronRight,
  Info,
  SlidersHorizontal,
  TrendingUp,
  Waypoints,
  Target,
} from "lucide-react";
import { stats, gaps, median, sum, rate, types, by } from "./model.js";
import {
  Panel,
  Btn,
  Select,
  Tag,
  Empty,
  Next,
  SearchBox,
  Who,
  colors,
  BG,
  fmt,
  short,
  pct,
} from "./ui.jsx";

function curve(pts) {
  return pts
    .map(([x, y], i) => {
      if (!i) return "M" + x + "," + y;
      const [u, v] = pts[i - 1],
        dx = (x - u) * 0.36;
      return (
        "C" + (u + dx) + "," + v + " " + (x - dx) + "," + y + " " + x + "," + y
      );
    })
    .join(" ");
}
function Spark({ values, i = 0 }) {
  const id = React.useId(),
    top = Math.max(...values),
    bottom = Math.min(...values);
  if (values.length < 2) return <small>待补样本</small>;
  const d = curve(
    values.map((n, j) => [
      (j * 100) / (values.length - 1),
      31 - (26 * (n - bottom)) / (top - bottom || 1),
    ]),
  );
  return (
    <svg className="spark" viewBox="0 0 100 38" preserveAspectRatio="none">
      <defs>
        <linearGradient x1="0" x2="0" y1="0" y2="1" id={id}>
          <stop stopColor={colors[i]} stopOpacity=".22" />
          <stop offset="1" stopColor={colors[i]} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={d + "L100 38H0Z"} fill={"url(#" + id + ")"} />
      <path
        d={d}
        stroke={colors[i]}
        fill="none"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}
function Trend({ rows, n, windowName }) {
  const [metric, set] = useState("views"),
    [focus, hover] = useState(null);
  const labels = { views: "播放量", shares: "分享量", saves: "收藏量" };
  const groups = ["recent", "early"];
  const data = groups.map((k) =>
    Array.from({ length: n }, (_, i) =>
      median(
        rows.map(
          (r) => r.s[k][k === "early" ? i : r.s[k].length - 1 - i]?.[metric],
        ),
      ),
    ),
  );
  const max = Math.max(...data.flat().filter((x) => x != null), 1),
    step = Math.pow(10, Math.floor(Math.log10(max / 4))),
    unit = Math.ceil(max / 4 / step) * step;
  const x = (i) => (i * 600) / (n - 1),
    y = (v) => 194 - (190 * v) / (unit * 4);
  const plot = data.map((v) =>
    v.map((t, i) => (t == null ? null : [x(i), y(t)])),
  );
  const f = focus != null && focus < n ? focus : null;
  return (
    <Panel
      title="作品表现趋势"
      right={
        <div className="seg">
          {Object.entries(labels).map(([k, l]) => (
            <button
              className={metric === k ? "on" : ""}
              key={k}
              onClick={() => set(k)}
            >
              {l}
            </button>
          ))}
        </div>
      }
      className="trend"
    >
      <div className="row legend">
        <span>
          <i />
          近期{" "}
          {
            rows.filter(({ s }) => s.recent.some((p) => p[metric] != null))
              .length
          }
        </span>
        <span>
          <i style={{ background: colors[1] }} />
          早期{" "}
          {
            rows.filter(({ s }) => s.early.some((p) => p[metric] != null))
              .length
          }
        </span>
        <small>同序位中位数 · {windowName}</small>
      </div>
      {!plot.flat().some(Boolean) ? (
        <Empty>该指标暂无样本</Empty>
      ) : (
        <div
          className="chart"
          onMouseLeave={() => hover(null)}
          onPointerMove={(e) => {
            let box = e.currentTarget.getBoundingClientRect();
            hover(
              Math.min(
                n - 1,
                Math.max(
                  0,
                  Math.round(((e.clientX - box.left) / box.width) * (n - 1)),
                ),
              ),
            );
          }}
        >
          {[0, 1, 2, 3, 4].map((j) => (
            <div
              key={j}
              className="axis"
              style={{ top: y(j * unit) / 2 + "%" }}
            >
              <small>{short(j * unit)}</small>
            </div>
          ))}
          {Array.from({ length: n }, (_, i) =>
            i % Math.ceil(n / 6) === 0 ||
            (i === n - 1 && n % Math.ceil(n / 6) !== 1) ? (
              <small
                key={i}
                className="xlabel"
                style={{ left: x(i) / 6 + "%" }}
              >
                {i + 1}
              </small>
            ) : null,
          )}
          <svg viewBox="0 0 600 200" preserveAspectRatio="none">
            {plot.map((pts, i) => {
              const clusters = pts
                .reduce(
                  (acc, t) => {
                    if (!t) acc.push([]);
                    else acc.at(-1).push(t);
                    return acc;
                  },
                  [[]],
                )
                .filter((x) => x.length);
              return (
                <g key={i}>
                  <defs>
                    <linearGradient id={"area" + i} x1="0" x2="0" y1="0" y2="1">
                      <stop
                        stopColor={colors[i]}
                        stopOpacity={i ? 0.1 : 0.21}
                      />
                      <stop offset="1" stopColor={colors[i]} stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  {clusters.map((ps, j) => (
                    <g key={j}>
                      <path
                        d={
                          curve(ps) +
                          "L" +
                          ps.at(-1)[0] +
                          " 194H" +
                          ps[0][0] +
                          "Z"
                        }
                        fill={"url(#area" + i + ")"}
                      />
                      <path
                        d={curve(ps)}
                        stroke={colors[i]}
                        fill="none"
                        strokeWidth={i ? 2.3 : 2.9}
                        vectorEffect="non-scaling-stroke"
                        strokeLinecap="round"
                        strokeDasharray={i ? "6 5" : undefined}
                      />
                      {ps.length === 1 && (
                        <circle
                          cx={ps[0][0]}
                          cy={ps[0][1]}
                          r="4"
                          fill={colors[i]}
                        />
                      )}
                    </g>
                  ))}
                </g>
              );
            })}
          </svg>
          {f != null && (
            <>
              <div className="hair" style={{ left: x(f) / 6 + "%" }} />
              {plot.map(
                (ps, i) =>
                  ps[f] && (
                    <b
                      key={i}
                      className="dot"
                      style={{
                        background: colors[i],
                        left: x(f) / 6 + "%",
                        top: ps[f][1] / 2 + "%",
                      }}
                    />
                  ),
              )}
              <div
                className="tip"
                style={{
                  left: x(f) / 6 + "%",
                  transform:
                    f > n / 2 ? "translateX(-110%)" : "translateX(10%)",
                }}
              >
                第 {f + 1} 条 · {labels[metric]}
                <br />
                近期　{fmt(data[0][f])} (
                {
                  rows.filter(
                    ({ s }) =>
                      s.recent[s.recent.length - 1 - f]?.[metric] != null,
                  ).length
                }{" "}
                号)
                <br />
                早期　{fmt(data[1][f])} (
                {rows.filter(({ s }) => s.early[f]?.[metric] != null).length}{" "}
                号)
              </div>
            </>
          )}
        </div>
      )}
    </Panel>
  );
}
function Donut({ rows, choose }) {
  let data = types
    .map((t, i) => [
      t,
      i,
      rows.filter(({ a }) => (a.routes[0]?.type || "待核实") === t).length,
    ])
    .filter((x) => x[2])
    .sort((a, b) => b[2] - a[2]);
  let off = 0;
  return (
    <Panel
      title="主要变现路径"
      right={<span className="muted">按账号</span>}
      className="donut"
    >
      <div className="ring">
        <div className="circle">
          <svg viewBox="0 0 120 120">
            {data.map(([t, i, c]) => {
              let len = (100 * c) / rows.length,
                o = off;
              off += len;
              return (
                <circle
                  key={i}
                  cx="60"
                  cy="60"
                  r="51"
                  pathLength="100"
                  fill="none"
                  stroke={colors[i]}
                  strokeWidth="15"
                  transform="rotate(-90 60 60)"
                  strokeDasharray={
                    Math.max(
                      0.1,
                      len - (data.length === 1 ? 0 : Math.min(1, len * 0.1)),
                    ) + " 100"
                  }
                  strokeDashoffset={-o}
                  onClick={() => choose(t)}
                />
              );
            })}
          </svg>
          <div>
            <strong>{rows.length}</strong>
            <small>研究账号</small>
          </div>
        </div>
        <div className="breakdown">
          {data.map(([t, i, c]) => (
            <button key={i} onClick={() => choose(t)}>
              <i style={{ background: colors[i] }} />
              {t}
              <b>{c}</b>
              <small>{pct(c / rows.length)}</small>
            </button>
          ))}
        </div>
      </div>
      <div className="note">
        <Info size={14} />
        每个账号按第一条路径归类，点击查看明细
      </div>
    </Panel>
  );
}
export function Overview({
  share,
  db,
  open,
  go,
  page,
  initialType = "",
  n,
  setN,
  windowName,
  setWindow,
}) {
  const [query, Q] = useState(initialType.query || ""),
    [platform, P] = useState(initialType.platform || ""),
    [type, T] = useState(initialType.t || ""),
    [niche, N] = useState(initialType.niche || ""),
    [sort, S] = useState(""),
    [area, A] = useState("");
  const [wall, W] = useState(live && page === 1);
  const home = page === 0,
    deep = page === 3;
  const rows = db.accounts
    .filter(
      (a) =>
        (!platform || a.platform === platform) &&
        (!area || a.area === area) &&
        (!niche || a.niche === niche) &&
        (!type || (a.routes[0]?.type || "待核实") === type) &&
        [
          a.name,
          a.handle,
          a.profile?.bio,
          a.profile?.name,
          a.niche,
          a.notes.mechanism,
          a.notes.offer,
        ]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().replace(/^@/, "").toLowerCase()),
    )
    .map((a) => ({ a, s: stats(a, n, windowName) }));
  const values = rows.flatMap((x) => x.s.v),
    total = rows.reduce((s, x) => s + x.a.posts.length, 0),
    fans = rows.map((x) => x.a.followers).filter((x) => x != null);
  const paths = rows.filter((x) =>
    x.a.routes.some((r) => ["落地已核", "订单已核"].includes(r.status)),
  );
  const mix = [...new Set(rows.map((r) => r.a.niche))].map(
    (t) => rows.filter((r) => r.a.niche === t).length,
  );
  const detail = [
    mix,
    rows.map((x) => x.a.posts.length),
    [],
    types.map((t) => paths.filter((r) => r.a.routes[0]?.type === t).length),
  ];
  const ks = [
    [
      "研究账号",
      fmt(rows.length),
      new Set(rows.map((x) => x.a.niche)).size + " 个垂类",
      UsersRound,
    ],
    [
      hosted ? "归档作品" : live ? "研究样本" : "作品样本",
      fmt(
        hosted
          ? rows.reduce((n, { a }) => n + (a.profile?.archive?.length || 0), 0)
          : total,
      ),
      hosted
        ? "研究样本 " + fmt(total) + " 条 · 近期有效 " + values.length + " 条"
        : live
          ? "归档作品 " +
            fmt(rows.reduce((n, { a }) => n + clips(a).length, 0)) +
            " 条 · 近期有效 " +
            values.length +
            " 条"
          : "近期有效 " + values.length + " 条",
      Film,
    ],
    [
      "近期播放中位数",
      short(median(values)),
      "百万播放 " + values.filter((x) => x >= 1000000).length + " 条",
      ChartNoAxesCombined,
    ],
    [
      "已核落地账号",
      fmt(paths.length),
      "覆盖率 " + pct(rate(paths.length, rows.length)),
      Waypoints,
    ],
  ];
  const opts = (key, t) => [
    ["", "全部" + t],
    ...new Set(db.accounts.map((a) => a[key])),
  ];
  const filter = (
    <>
      <Select
        value={platform}
        label="平台"
        options={opts("platform", "平台")}
        onChange={P}
      />
      <Select
        value={niche}
        label="垂类"
        options={opts("niche", "垂类")}
        onChange={N}
      />
      {!home && (
        <>
          <Select
            value={area}
            label="地区"
            options={opts("area", "地区")}
            onChange={A}
          />
          <Select
            value={type}
            label="路径"
            options={[["", "全部主路径"], ...types]}
            onChange={T}
          />
        </>
      )}
      <Select
        value={n}
        label="样本数"
        options={[8, 16, 32, 64].map((x) => [x, "各 " + x + " 条"])}
        onChange={(x) => setN(+x)}
      />
      <Select
        value={windowName}
        label="观察窗口"
        options={["累计", "24h", "72h", "7d"]}
        onChange={setWindow}
      />
    </>
  );
  const sorted = sort
    ? [...rows].sort(
        (x, y) =>
          ((sort === "fans"
            ? (y.a.profile?.followers ?? y.a.followers)
            : y.s[sort]) ?? -1) -
          ((sort === "fans"
            ? (x.a.profile?.followers ?? x.a.followers)
            : x.s[sort]) ?? -1),
      )
    : rows;
  const per = (key) =>
    Array.from({ length: n }, (_, j) =>
      median(rows.map(({ s }) => s.recent[s.recent.length - 1 - j]?.[key])),
    ).filter((v) => v != null);
  return (
    <>
      <div className="spread pageTitle">
        <div>
          <h1>{home ? "研究总览" : deep ? "增长对比" : "账号库"}</h1>
          <p>
            {home
              ? "跟踪账号表现，识别值得验证的增长打法。"
              : deep
                ? "按样本序位从旧到新对齐。累计播放受作品年龄影响，不代表同期增幅。"
                : "搜索账号、简介或打法，点击账号查看作品和研究档案。"}
          </p>
        </div>
        {home && <div className="row filters">{filter}</div>}
      </div>
      {!home && (
        <div className="row filters">
          <SearchBox
            value={query}
            onChange={Q}
            placeholder="搜索账号、简介、打法"
          />
          {filter}
        </div>
      )}
      {home && (
        <div className="kpis">
          {ks.map(([title, num, sub, I], i) => (
            <Panel key={i}>
              <div className="row kTitle">
                <span
                  className="tile"
                  style={{ background: BG[i], color: colors[i] }}
                >
                  <I size={18} />
                </span>
                {title}
              </div>
              <div className="spread">
                <strong className="big">{num}</strong>
              </div>
              <small>{sub}</small>
              <span
                className="mini"
                title={
                  [
                    "各垂类账号数",
                    "各账号样本数",
                    "近期播放序位中位数",
                    "各主路径已核落地账号数",
                  ][i]
                }
              >
                {i === 2 ? (
                  <Spark i={i} values={per("views")} />
                ) : (
                  <div className="bars">
                    {detail[i].slice(0, 9).map((v, j) => (
                      <b
                        key={j}
                        style={{
                          height:
                            (v / Math.max(...detail[i], 1)) * 90 + 5 + "%",
                          background: colors[i],
                          opacity: v ? 0.72 : 0.16,
                        }}
                      />
                    ))}
                  </div>
                )}
              </span>
            </Panel>
          ))}
        </div>
      )}
      {home && hosted && (
        <div className="serviceLink spread">
          <span>
            公开选样与人工研究分组独立统计。近期中位数采用所选窗口的「近期」组。
          </span>
          <a href="/#monitor">查看账号增长和采集异常</a>
        </div>
      )}
      {home && live && rows.some(({ a }) => a.profile) && (
        <section>
          <div className="spread head">
            <h3>账号速览</h3>
            <Next onClick={() => go(1, { platform, niche, query })}>
              浏览账号库
            </Next>
          </div>
          <Wall
            rows={rows.filter(({ a }) => a.profile).slice(0, 4)}
            open={open}
            share={share}
            compact
          />
        </section>
      )}
      {(home || deep) && (
        <div className="graphs">
          <Trend rows={rows} n={n} windowName={windowName} />
          <Donut
            rows={rows}
            choose={(t) => {
              if (home) go(1, { t, niche, platform, query });
              else T(t);
            }}
          />
        </div>
      )}
      <Panel
        title={
          home
            ? "对标账号"
            : deep
              ? "播放与互动质量"
              : "全部账号 · " + rows.length
        }
        className="tablePanel"
        right={
          <div className="row">
            {page === 1 && (
              <div className="seg">
                <button className={wall ? "on" : ""} onClick={() => W(true)}>
                  图墙
                </button>
                <button className={wall ? "" : "on"} onClick={() => W(false)}>
                  列表
                </button>
              </div>
            )}
            {home ? (
              <>
                <SearchBox value={query} onChange={Q} placeholder="搜索账号" />
                <Next onClick={() => go(1)}>查看全部</Next>
              </>
            ) : (
              <Select
                value={sort}
                options={[
                  ["", "默认排序"],
                  ["fans", "粉丝优先"],
                  ["mid", "中位数优先"],
                  ["top", "集中度优先"],
                  ["share", "分享率优先"],
                ]}
                onChange={S}
              />
            )}
          </div>
        }
      >
        {!rows.length ? (
          <Empty>未找到匹配账号，请调整筛选或新增账号</Empty>
        ) : wall ? (
          <Wall rows={sorted} open={open} share={share} />
        ) : (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {(deep
                    ? [
                        "账号",
                        "早期 / 近期",
                        "早期中位",
                        "近期中位",
                        "去最高后",
                        "头部占比",
                        "千播分享",
                        "千播收藏",
                        "带商品 ID",
                      ]
                    : [
                        "账号",
                        "垂类",
                        "粉丝数",
                        "近期播放中位数",
                        "播放走势",
                        "主路径",
                        "研究进度",
                        "",
                      ]
                  ).map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sorted.slice(0, home ? 6 : undefined).map(({ a, s }, i) => {
                  let t = a.routes[0]?.type || "待核实",
                    g = gaps(a);
                  return (
                    <tr key={a.id} onClick={() => open(a.id)}>
                      <td>
                        <Who a={a} onClick={() => open(a.id)} />
                      </td>
                      {deep ? (
                        <>
                          {[
                            s.early.filter((x) => x.views != null).length +
                              " / " +
                              s.v.length,
                            fmt(s.base),
                            fmt(s.mid),
                            fmt(s.trim),
                            pct(s.top),
                            fmt(s.share == null ? null : s.share * 1000),
                            fmt(s.save == null ? null : s.save * 1000),
                            s.card + " / " + s.recent.length,
                          ].map((x, i) => (
                            <td key={i}>{x}</td>
                          ))}
                        </>
                      ) : (
                        <>
                          <td>{a.niche}</td>
                          <td>{short(a.profile?.followers ?? a.followers)}</td>
                          <td>
                            <b>{short(s.mid)}</b>
                            {a.scans?.length > 0 && (
                              <small style={{ color: "var(--p)" }}>
                                公开选样 {short(analysis(a.scans[0]).mid)}
                              </small>
                            )}
                          </td>
                          <td>
                            <Spark values={[...s.v].reverse()} i={i % 3} />
                          </td>
                          <td>
                            <Tag i={types.indexOf(t)}>{t}</Tag>
                          </td>
                          <td title={g.join(" · ")}>
                            <div className="progress">
                              <span
                                style={{
                                  width: ((7 - g.length) * 100) / 7 + "%",
                                }}
                              />
                            </div>
                            {7 - g.length}/7
                          </td>
                          <td>
                            <ChevronRight size={16} />
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="note">
          {wall
            ? "封面取自公开主页或归档原帖，数字为采样时的播放量。点击账号查看作品。"
            : deep
              ? "头部占比为最高一条占近期总播放的比例。互动只计算分子和播放均有值的样本。"
              : "进度按 7 项研究检查计算。趋势图例为有数据的账号数，各组按样本从旧到新排列。"}
        </div>
      </Panel>
      {deep && (
        <div className="grid">
          {sorted.map(({ a, s }) => (
            <Panel
              key={a.id}
              title={a.name}
              right={<Next onClick={() => open(a.id)}>查样本</Next>}
            >
              <p>
                {s.top == null
                  ? "待补播放数据"
                  : s.top > 0.5
                    ? "单条贡献过半，先复拍第二个商品，检验能否重复。"
                    : "最高一条贡献 " +
                      pct(s.top) +
                      "，继续对比相同观察期的不同开场。"}
              </p>
              <small>{a.notes.cadence || "待核验发布节奏"}</small>
              <p>{a.notes.traffic || "待补流量来源与投放证据"}</p>
            </Panel>
          ))}
        </div>
      )}
    </>
  );
}
