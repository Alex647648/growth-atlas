import React, { useState } from "react";
import {
  CheckCircle2,
  ChevronRight,
  Copy,
  FlaskConical,
  ArrowRight,
  Link2,
  Plus,
} from "lucide-react";
import {
  types,
  today,
  uid,
  Flow,
  metrics,
  money,
  finance,
  rate,
  score,
  fit,
  dims,
  phases,
  lift,
} from "./model";
import {
  Panel,
  Btn,
  Add,
  Pen,
  Select,
  Empty,
  Field,
  Next,
  External,
  fmt,
  pct,
  Tag,
  colors,
} from "./ui";
import { routeEditor } from "./Research";
const guides = [
  [
    "自有网站",
    "校验手机端落地、SKU 变体、价格、库存与支付。按素材生成 UTM，核对会话、商品、加购、支付和退款。",
    "https://support.google.com/analytics/answer/10917952",
  ],
  [
    "TikTok Shop",
    "检查站点资格、商品同步、库存、订单和售后状态。用视频 ID、商品 ID 和卖家订单报表核对站内归因。",
    "https://help.shopify.com/en/manual/online-sales-channels/social-commerce/tiktok/setup",
  ],
  [
    "联盟与社交",
    "先验证活动页是否仍能找到同款，再以渠道分码核对有效点击、核准订单、撤销和佣金。跨平台关注单独记录。",
    "",
  ],
  [
    "线索与商单",
    "记录入口、有效询盘、报价、签约、到账与续约。只录入聚合数字，保留各报表自己的时间窗口。",
    "",
  ],
];
function Builder({ c }) {
  const [params, set] = useState({
    source: "tiktok",
    medium: "organic_social",
  });
  let link = "";
  try {
    let u = new URL(params.url);
    if (
      ["https:", "http:"].includes(u.protocol) &&
      !u.username &&
      !u.password
    ) {
      for (let k of ["source", "medium", "campaign", "content"])
        if (params[k]) u.searchParams.set("utm_" + k, params[k]);
      link = u.href;
    }
  } catch {}
  return (
    <Panel title="生成站外追踪链接">
      <p>
        用于获准的自有网站活动。商品卡使用站内路径。已有同名 UTM
        将被覆盖，请勿填写个人信息。
      </p>
      <div className="grid">
        {Object.entries({
          url: "落地地址",
          source: "来源",
          medium: "媒介",
          campaign: "活动编号",
          content: "素材版本",
        }).map(([k, label]) => (
          <Field
            key={k}
            label={label}
            wide={k === "url"}
            value={params[k] || ""}
            onChange={(e) => set({ ...params, [k]: e.target.value })}
          />
        ))}
      </div>
      {link && <p className="hint">{link}</p>}
      <Btn
        icon={Copy}
        disabled={!link || !params.campaign}
        onClick={() => c.copy(link)}
      >
        复制追踪链接
      </Btn>
    </Panel>
  );
}
export function Routes({ a, c }) {
  return (
    <>
      <Panel
        title="跳转路径"
        right={<Add onClick={() => routeEditor(c, a)}>新增路径</Add>}
      >
        {!a.routes.length && <Empty>从实际可见入口开始，逐跳核查</Empty>}
        {a.routes.map((r, i) => (
          <div key={r.id} className="entry">
            <div className="spread">
              <div className="row">
                <Tag i={types.indexOf(r.type)}>{r.type}</Tag>
                <b>{r.status}</b>
                <small>
                  {r.date} {i === 0 ? "· 主路径" : ""}
                </small>
              </div>
              <div className="row">
                {i > 0 && (
                  <Btn
                    onClick={() =>
                      c.account({
                        ...a,
                        routes: [r, ...a.routes.filter((x) => x.id !== r.id)],
                      })
                    }
                  >
                    设为主路径
                  </Btn>
                )}
                <Pen onClick={() => routeEditor(c, a, r)} />
              </div>
            </div>
            <div className="row path">
              {r.path.split(/→|->/).map((x, j) => (
                <React.Fragment key={j}>
                  {j > 0 && <ArrowRight size={16} />}
                  <b>{x}</b>
                </React.Fragment>
              ))}
            </div>
            <p>{r.note}</p>
            <small>
              {r.events || "归因方式待核"}　{r.sku}
            </small>
            <div className="spread">
              {r.url ? (
                <External url={r.url}>核查落地页</External>
              ) : (
                <small>无落地链接</small>
              )}
              <Next onClick={() => flowEditor(c, a, null, r.id)}>
                录入经营数据
              </Next>
            </div>
          </div>
        ))}
      </Panel>
      <div className="grid">
        <Builder c={c} />
        <Panel title="平台对接核对单">
          {guides.map(([t, v, url]) => (
            <div key={t} className="entry">
              <b>
                <External url={url}>{t}</External>
              </b>
              <p>{v}</p>
            </div>
          ))}
          <small>本页记录核验结果与追踪参数，未授权访问平台后台。</small>
        </Panel>
      </div>
    </>
  );
}
function flowEditor(c, a, f, rid) {
  if (!a.routes.length) return routeEditor(c, a);
  c.edit(
    "经营数据 · 同一归因窗口",
    f || {
      id: uid(),
      account: a.id,
      route: rid || a.routes[0].id,
      start: today(),
      end: today(),
      model: "自营",
      currency: "USD",
    },
    [
      ["route", "路径", a.routes.map((r) => [r.id, r.type + " · " + r.path])],
      ["model", "收入模式", ["自营", "佣金 / 服务"]],
      ["start", "起始日", "date", true],
      ["end", "截止日", "date", true],
      ["campaign", "活动 / 素材编号", null, true],
      ["sku", "SKU"],
      ["currency", "币种（三位大写）", null, true],
      ["source", "来源与归因窗口", null, true],
      "事件量",
      ...Object.entries(metrics).map(([k, v]) => [k, v, "count"]),
      "金额 · 统一使用主币单位",
      ...Object.entries(money).map(([k, v]) => [k, v, "number"]),
    ],
    (v) => c.save("flows", v),
    f ? () => c.drop(null, "flows", f) : null,
    null,
    "缺项留空，确认没有费用才填 0。自营以支付额减退款计收入，佣金模式以已结佣金或服务费计。成本填本期实际承担额，避免重复扣除。",
  );
}
export function Flows({ a, c }) {
  const records = c.db.flows.filter((f) => f.account === a.id);
  const [id, set] = useState(""),
    f = records.find((x) => x.id === id) || records[0],
    m = f && finance(f);
  let keys = Object.keys(metrics);
  return (
    <>
      <div className="spread">
        <h3>按路径与归因期复盘</h3>
        <div className="row">
          {f && (
            <>
              <Select
                label="经营记录"
                value={f.id}
                onChange={set}
                options={records.map((x) => [
                  x.id,
                  x.campaign + " · " + x.start + " 至 " + x.end,
                ])}
              />
              <Pen onClick={() => flowEditor(c, a, f)} />
            </>
          )}
          <Add onClick={() => flowEditor(c, a)}>
            {a.routes.length ? "录入经营数据" : "先建立路径"}
          </Add>
        </div>
      </div>
      {!f ? (
        <Panel>
          <Empty>
            当前账号没有经营数据。请用获授权的后台汇总，逐个渠道录入。
          </Empty>
        </Panel>
      ) : (
        <>
          <div className="row">
            <Tag>{f.model}</Tag>
            {a.routes.find((r) => r.id === f.route).path}　{f.sku}
            <small>
              {f.source} · {f.currency}
            </small>
          </div>
          <div className="kpis">
            {[
              ["支付转化率", pct(m.cvr)],
              ["每单广告费", fmt(m.cpp)],
              ["支付额 / 广告费", fmt(m.roas)],
              ["贡献利润", fmt(m.profit)],
            ].map(([t, v]) => (
              <Panel key={t}>
                <small>{t}</small>
                <strong className="big">{v}</strong>
              </Panel>
            ))}
          </div>
          <div className="grid">
            <Panel title="转化漏斗" right={<small>相邻事件比</small>}>
              {keys.map((k, i) => {
                let prev = k === "repeat" ? "orders" : keys[i - 1],
                  ratio = rate(f[k], f[prev]);
                return (
                  <div key={k} className="step">
                    <span>{metrics[k]}</span>
                    <div>
                      <div
                        style={{
                          width:
                            Math.min(1, rate(f[k], f.views) || 0) * 100 + "%",
                          background: colors[i % 4],
                        }}
                      />
                    </div>
                    <b>{fmt(f[k])}</b>
                    <small>{pct(ratio)}</small>
                  </div>
                );
              })}
              <p className="hint">
                条长相对播放量，复购订单与支付订单比。事件未去重或跨期可能导致比例超过
                100%。
              </p>
            </Panel>
            <Panel title={"单位经济 · " + f.currency}>
              {Object.entries(money)
                .filter(([k]) => f.model !== "自营" || k !== "revenue")
                .map(([k, v]) => (
                  <div className="spread line" key={k}>
                    {v}
                    <b>{fmt(f[k])}</b>
                  </div>
                ))}
              <div className="spread line">
                净收入<b>{fmt(m.net)}</b>
              </div>
              <div className="spread line">
                每千播放贡献<b>{fmt(m.rpm == null ? null : m.rpm * 1000)}</b>
              </div>
              <p className="hint">
                {m.profit == null
                  ? "收入或成本未填齐，暂无法核算。"
                  : m.profit <= 0
                    ? "贡献未转正，核查退款、广告与履约。"
                    : "核对重复成交、结算与退款后，再决定是否扩大投放。"}{" "}
                每单广告费按全部支付订单分摊。
              </p>
            </Panel>
          </div>
        </>
      )}
    </>
  );
}
function transferEditor(c, a, t) {
  c.edit(
    "跨垂类迁移",
    t || {
      id: uid(),
      account: a.id,
      keep: a.notes.mechanism || "",
      risk: a.notes.limit || "",
      scores: [0, 0, 0, 0, 0],
      script: "",
    },
    [
      ["target", "目标行业 / 产品", "wide", true],
      ["keep", "保留什么机制，为什么", "text", true],
      ["change", "要替换的人群、道具、承诺和路径", "text", true],
      ["risk", "不适用场景与风险", "text"],
      ["script", "首屏 → 过程证据 → 结果 → 下一步", "text"],
    ],
    (v) => c.save("transfers", v),
    t ? () => c.drop(null, "transfers", t) : null,
    (v, set) => (
      <>
        <h4>
          迁移条件 · {score(v)} / 100 · {fit(v)}
        </h4>
        <p>
          0 缺失，1 弱，2 待验证，3 有依据，4 已复现。等权评估，任一项为 0
          先补条件。
        </p>
        {dims.map((d, i) => (
          <div className="spread line" key={d}>
            {d}
            <input
              aria-label={d}
              type="range"
              min="0"
              max="4"
              value={v.scores[i]}
              onChange={(e) =>
                set({
                  ...v,
                  scores: v.scores.map((x, j) =>
                    j === i ? +e.target.value : x,
                  ),
                })
              }
            />
            <b>{v.scores[i]}</b>
          </div>
        ))}
      </>
    ),
  );
}
export function Transfers({ a, c }) {
  let ts = c.db.transfers
    .filter((x) => x.account === a.id)
    .sort((x, y) => score(y) - score(x));
  return (
    <>
      <Panel
        title="提炼可复用动作"
        right={<Add onClick={() => transferEditor(c, a)}>设计迁移</Add>}
      >
        <p>
          {a.notes.mechanism ||
            "先写出原账号做了什么，再区分可以复制的动作和必须重建的条件。"}
        </p>
        <small>{a.notes.limit || "需核验独有资源、授权与交付条件。"}</small>
      </Panel>
      <div className="grid">
        {ts.map((t) => (
          <Panel
            key={t.id}
            title={t.target}
            right={<Pen onClick={() => transferEditor(c, a, t)} />}
          >
            <div className="row">
              <Tag>{fit(t)}</Tag>
              <b>{score(t)} / 100</b>
            </div>
            {dims.map((d, i) => (
              <div className="step" key={d}>
                <span>{d}</span>
                <div>
                  <div
                    style={{
                      width: t.scores[i] * 25 + "%",
                      background: colors[i],
                    }}
                  />
                </div>
                <b>{t.scores[i]}/4</b>
              </div>
            ))}
            {[
              ["保留", t.keep],
              ["改写", t.change],
              ["风险", t.risk],
              ["分镜", t.script],
            ].map(([l, v]) => (
              <p key={l}>
                <b>{l}　</b>
                {v || "待补"}
              </p>
            ))}
            <Btn icon={FlaskConical} onClick={() => trial(c, a, null, t)}>
              转为实验
            </Btn>
          </Panel>
        ))}
      </div>
      {!ts.length && <Empty>从一个目标产品开始，记录可复用动作与证据</Empty>}
    </>
  );
}
export function trial(c, a, x, t) {
  c.edit(
    "实验与复盘",
    x || {
      id: uid(),
      account: a.id,
      transfer: t?.id || "",
      goal: t?.target || "",
      control: t?.control || "",
      variant: t?.script || t?.keep || "",
      measure: t?.metric || "72h 商品点击率 (%)",
      threshold: 10,
      direction: "提高",
      owner: "",
      date: today(),
      status: phases[0],
      a: null,
      b: null,
      sample: "",
      decision: "",
    },
    [
      ["goal", "实验假设", "wide", true],
      ["control", "对照组 A", "text"],
      ["variant", "实验组 B · 只改变一个变量", "text"],
      ["owner", "负责人"],
      ["date", "复盘日", "date", true],
      ["status", "状态", phases],
      ["measure", "主指标与窗口", null, true],
      ["direction", "目标方向", ["提高", "降低"]],
      ["threshold", "相对改善门槛 (%)", "number"],
      ["a", "A 组指标值", "number"],
      ["b", "B 组指标值", "number"],
      ["sample", "样本量、控制变量与证据", "text"],
      ["decision", "结论、反证与下一轮动作", "text"],
    ],
    (v) => c.save("tests", v),
    x ? () => c.drop(null, "tests", x) : null,
  );
}
export function Board({ a, c }) {
  const [all, set] = useState(true),
    db = c.db;
  return (
    <>
      <div className="spread">
        <Select
          options={["全部账号", "当前账号"]}
          value={all ? "全部账号" : "当前账号"}
          onChange={(v) => set(v === "全部账号")}
        />
        <Add onClick={() => trial(c, a)}>新增实验</Add>
      </div>
      <div className="board">
        {phases.map((stage, i) => {
          let ts = db.tests.filter(
            (t) => t.status === stage && (all || t.account === a.id),
          );
          return (
            <div key={stage}>
              <h4>
                <i style={{ background: colors[i] }} />
                {stage}　{ts.length}
              </h4>
              {ts.map((t) => {
                let acc = db.accounts.find((a) => a.id === t.account),
                  l = lift(t);
                return (
                  <Panel key={t.id}>
                    <div className="spread">
                      <small>{acc.name}</small>
                      <Pen onClick={() => trial(c, acc, t)} />
                    </div>
                    <h4>{t.goal}</h4>
                    <p>
                      {t.measure} · {t.direction} {t.threshold ?? "—"}%
                    </p>
                    <small>
                      {t.owner || "未分派"} · {t.date}
                    </small>
                    {l != null && (
                      <p>
                        <Tag
                          i={
                            t.threshold != null && l * 100 >= t.threshold
                              ? 1
                              : 3
                          }
                        >
                          相对改善 {pct(l)}
                        </Tag>
                      </p>
                    )}
                    <p>{t.decision}</p>
                    <Select
                      label="更改阶段"
                      value={t.status}
                      options={phases}
                      onChange={(v) => c.save("tests", { ...t, status: v })}
                    />
                  </Panel>
                );
              })}
              {!ts.length && <small>暂无实验</small>}
            </div>
          );
        })}
      </div>
      <p>
        改善按目标方向计算相对差异，A 为 0
        时不计算。门槛是决策参考，需另查样本量与不确定性。
      </p>
    </>
  );
}
