import { hosted, privateSite, live, request } from "./service";
import { Collector, SyncPanel } from "./Collector";
import { analysis } from "./automatic";
import React, { useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  UsersRound,
  Clapperboard,
  ChartSpline,
  Waypoints,
  ChartNoAxesCombined,
  Workflow,
  FlaskConical,
  Database,
  BookOpen,
  Share2,
  Plus,
  Menu,
  ChevronRight,
  Upload,
  Download,
  Copy,
  Check,
  ArrowLeft,
  ChevronDown,
  HardDrive,
  PanelLeft,
  Layers,
  Compass,
  FolderOpen,
  CircleHelp,
  ArrowUpRight,
  Archive,
  X,
  CloudCheck,
  Link2,
} from "lucide-react";
import {
  Workspace,
  Account,
  empty,
  today,
  uid,
  snapshot,
  encode,
  decode,
  stats,
} from "./model";
import { demo } from "./demo";
import {
  flowSheet,
  flowKey,
  readFlows,
  csv,
  readCSV,
  report,
  download,
} from "./data";
import {
  Btn,
  Panel,
  Modal,
  Edit,
  Field,
  Select,
  Empty,
  Tag,
  Next,
  Who,
  short,
  fmt,
  pct,
  Add,
  External,
} from "./ui";
import { Overview } from "./Overview";
import { af, Research, Posts } from "./Research";
import { Routes, Flows, Transfers, Board } from "./Business";
import "./style.css";
const site = "https://alex647648.github.io/growth-atlas/";
const nav = [
  ["研究总览", LayoutDashboard],
  ["账号库", UsersRound],
  ["内容拆解", Clapperboard],
  ["增长对比", ChartSpline],
  ["平台对接", Waypoints],
  ["变现漏斗", ChartNoAxesCombined],
  ["跨类迁移", Workflow],
  ["实验看板", FlaskConical],
  ["数据中心", Database],
  ["研究指南", BookOpen],
  ["账号详情", UsersRound],
];
const intros = [
  "",
  "",
  "逐帖回查开场、演示、结尾与商品证据。",
  "",
  "分开核验内容入口、落地页和实际成交。",
  "从播放到结算，以同一活动和币种核算真实回报。",
  "把原账号的有效动作转化为目标行业的可测方案。",
  "按阶段跟进假设、单一变量和复盘结果。",
  hosted
    ? "私有站点保存研究数据，访客无法读取工作区。"
    : live
      ? "修改写入本机，并同步到独立 GitHub 私有仓库。"
      : "浏览器工作区。定期导出完整备份。",
  "从一条线索形成可反复核验的研究档案。",
];
const seed = JSON.parse(document.querySelector("#initial").textContent);
const key = "growthAtlas.v1." + (seed ? "offline" : "online");
function Logo() {
  return (
    <div className="brand">
      <svg width="34" height="34" viewBox="0 0 36 36" fill="none">
        <rect width="36" height="36" rx="11" fill="#6951ee" />
        <path d="M6 25L15 9L19 16L14 25Z" fill="#fff" />
        <path d="M16 25L24 10L30 25H25L23.3 20.5L21 25Z" fill="#c6c1ff" />
      </svg>
      Growth Atlas
    </div>
  );
}
function Preview({ v }) {
  return (
    <div className="preview">
      <div className="spread">
        <Tag>{v.platform}</Tag>
        <small>只读摘要 · {v.date}</small>
      </div>
      <h2>{v.name}</h2>
      <p>
        {v.niche}　粉丝 {fmt(v.followers)}
      </p>
      <div className="grid">
        {[
          ["早期中位播放", short(v.base)],
          ["近期中位播放", short(v.mid)],
          ["近期有效样本", v.n],
          ["最高单帖占比", pct(v.top)],
        ].map(([k, x]) => (
          <div key={k}>
            <small>{k}</small>
            <b>{x}</b>
          </div>
        ))}
      </div>
      <p>路径类型　{v.paths.join(" / ") || "待核"}</p>
      {v.batch && (
        <>
          <h3>自动研究 · {v.batch.checked}</h3>
          <p>
            公开选样 {v.batch.n} 条 · 中位 {short(v.batch.mid)} · 头部{" "}
            {pct(v.batch.top)}
          </p>
          {v.batch.facts.map((x) => (
            <p key={x}>{x}</p>
          ))}
          <small>
            可能含置顶，仅代表本批公开内容。迁移方案属于待验证假设。
          </small>
        </>
      )}
      <p>{v.insight}</p>
      <small>
        累计窗口各取最多 16 条，观测周期可能不同。由分享者提供，未经平台认证。
      </small>
    </div>
  );
}
function ReadOnly() {
  let v;
  try {
    v = decode(location.hash.slice(7));
  } catch {}
  return (
    <main className="shared">
      <Logo />
      <Panel>
        {v ? <Preview v={v} /> : <Empty>摘要链接无效或已被截断</Empty>}
        <a href={location.href.split("#")[0]}>
          打开我的研究台 <ArrowUpRight size={15} />
        </a>
      </Panel>
    </main>
  );
}
function Share({ a, c }) {
  const [id, set] = useState(a?.id || ""),
    [insight, I] = useState("");
  const selected = c.db.accounts.find((x) => x.id === id);
  let v =
    selected &&
    snapshot(
      selected,
      (c.db.mode === "demo" ? "【含模拟数据】" : "") + insight,
    );
  if (selected?.scans?.length) {
    const cap = selected.scans[0],
      r = analysis(cap);
    v.batch = {
      n: cap.samples.length,
      mid: r.mid,
      top: r.concentration,
      checked: cap.stamp.slice(0, 10),
      facts: [r.sections[1][1], r.sections[4][1], r.test],
    };
  }
  const base =
    live || location.protocol === "file:" ? site : location.href.split("#")[0];
  const link = base + (v ? "#share=" + encode(v) : "");
  return (
    <>
      <Field
        label="选择分享范围"
        options={[
          ["", "公开应用 · 不含本地数据"],
          ...c.db.accounts.map((x) => [x.id, x.name + " · 只读摘要"]),
        ]}
        value={id}
        onChange={(e) => {
          set(e.target.value);
          I("");
        }}
      />
      {v && (
        <>
          <Field
            label="可选公开结论"
            maxLength="560"
            as="text"
            value={insight}
            onChange={(e) => I(e.target.value)}
          />
          <Preview v={v} />
        </>
      )}
      <p className="hint">
        {v
          ? "链接包含上方摘要。任何持链人都可读取和转发，内容未加密，无法撤回。不会带出原帖清单、私有笔记、成本或订单。"
          : "接收方打开公开应用时会看到自己的工作区或示例数据。"}
      </p>
      <Field
        label="分享链接"
        readOnly
        value={link}
        onFocus={(e) => e.target.select()}
      />
      <div className="actions">
        <Btn
          className="primary"
          icon={Copy}
          disabled={link.length > 3500}
          onClick={() => c.copy(link)}
        >
          {link.length > 3500 ? "摘要过长，请缩短结论" : "复制链接"}
        </Btn>
      </div>
    </>
  );
}
function Data({ a, c }) {
  const db = c.db;
  async function upload(e, kind) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      if (file.size > 5e6) throw Error("文件超过 5MB，请拆分");
      const raw = await file.text();
      if (kind === "single") {
        const row = Account.parse(JSON.parse(raw));
        const old = db.accounts.find(
          (x) =>
            x.id === row.id ||
            (x.platform.toLowerCase() === row.platform.toLowerCase() &&
              x.handle.toLowerCase() === row.handle.toLowerCase()),
        );
        if (old && old.id !== row.id)
          throw Error("该账号已存在，请先导出原档并保留相同 id");
        if (
          confirm(
            (old
              ? "将替换此账号的原样本与研究档案，请先备份。"
              : "将新增账号。") +
              "确认导入 " +
              row.name +
              "？",
          )
        )
          c.account(row);
      } else if (kind === "flow") {
        const rows = readFlows(raw, a);
        const flows = [...rows, ...db.flows];
        if (new Set(flows.map(flowKey)).size !== flows.length)
          throw Error("存在重复经营记录，请按活动、周期和 SKU 核对。");
        if (confirm("为 " + a.name + " 追加 " + rows.length + " 条经营汇总？"))
          c.change({ ...db, flows });
      } else if (kind === "csv") {
        let ps = readCSV(raw);
        if (
          confirm(
            "为 " +
              a.name +
              " 追加 " +
              ps.length +
              " 条样本？近期新批次将排在最前。",
          )
        )
          c.account({
            ...a,
            posts: [
              ...ps.filter((x) => x.group === "近期"),
              ...a.posts,
              ...ps.filter((x) => x.group !== "近期"),
            ],
          });
      } else {
        let next = Workspace.parse(JSON.parse(raw));
        if (
          confirm(
            "用 " +
              next.accounts.length +
              " 个账号的备份替换当前工作区？请确认已导出旧数据。",
          )
        )
          c.replace(next);
      }
    } catch (err) {
      c.error(err);
    }
  }
  return (
    <div className="grid">
      <SyncPanel c={c} />
      <Panel title="工作区备份">
        <p>
          完整 JSON
          包含研究证据、经营数据和实验。请安全保存，清除浏览器数据前先备份。
        </p>
        <div className="row">
          <Btn
            icon={Download}
            onClick={() =>
              download(
                "atlas-" + today() + ".json",
                JSON.stringify(db, null, 2),
                "application/json",
              )
            }
          >
            导出 JSON
          </Btn>
          <label className="btn">
            <Upload size={16} />
            恢复 JSON
            <input
              hidden
              type="file"
              accept=".json"
              onChange={(e) => upload(e, "json")}
            />
          </label>
        </div>
      </Panel>
      <Panel title="批量导入作品">
        {a ? (
          <>
            <Field
              label="归属账号"
              value={a.id}
              onChange={(e) => c.select(e.target.value)}
              options={db.accounts.map((x) => [x.id, x.name])}
            />
            <p>
              早期从旧到新，近期从新到旧。使用
              UTF-8，长编号按文本保存。同窗口重复链接或重复 ID 会拒绝整批。
            </p>
            <div className="row">
              <Btn
                onClick={() =>
                  download(
                    "posts.csv",
                    csv([
                      {
                        group: "近期",
                        window: "累计",
                        checked: today(),
                        views: 1000,
                        hook: "示例行，请替换",
                      },
                    ]),
                    "text/csv",
                  )
                }
              >
                作品模板
              </Btn>
              <label className="btn">
                <Upload size={16} />
                导入 CSV
                <input
                  hidden
                  type="file"
                  accept=".csv"
                  onChange={(e) => upload(e, "csv")}
                />
              </label>
            </div>
          </>
        ) : (
          <Empty>请先添加账号</Empty>
        )}
      </Panel>
      <Panel title="单账号交换">
        <p>
          导出当前账号的完整研究底稿，供下一次深研更新。单账号文件不包含经营表、实验和迁移方案。同编号导入将替换该档案。
        </p>
        <div className="row">
          {a && (
            <Btn
              onClick={() =>
                download(
                  a.handle + ".json",
                  JSON.stringify(a, null, 2),
                  "application/json",
                )
              }
            >
              导出 {a.name}
            </Btn>
          )}
          <label className="btn">
            导入账号 JSON
            <input
              hidden
              type="file"
              accept=".json"
              onChange={(e) => upload(e, "single")}
            />
          </label>
        </div>
      </Panel>
      <Panel title="渠道报表对接">
        {hosted && (
          <>
            <Field
              label="关联账号"
              value={a?.id || ""}
              onChange={(e) => c.select(e.target.value)}
              options={db.accounts.map((x) => [x.id, x.name])}
            />
            <p>
              {db.flows.filter((x) => x.account === a?.id).length
                ? "本账号已记录 " +
                  db.flows.filter((x) => x.account === a?.id).length +
                  " 条经营汇总。"
                : "未接入此账号的授权交易数据，订单和成交额未知。"}{" "}
              私库 inbox 中的 JSON
              会自动导入，更新同一记录时请保留原编号。仅使用已授权的汇总数据，不含买家信息。
            </p>
          </>
        )}
        {a?.routes.length ? (
          <>
            <p>
              当前账号 {a.name}
              。将已授权的店铺或联盟报表按模板映射，每条路径一行示例。只保留需要的路径，金额按主币单位，未知留空。
            </p>
            {a.routes.map((r) => (
              <small key={r.id}>
                {r.id} · {r.type} · {r.path}
              </small>
            ))}
            <div className="row actions">
              <Btn
                onClick={() =>
                  download("channels.csv", flowSheet(a), "text/csv")
                }
              >
                经营模板
              </Btn>
              {hosted && (
                <Btn
                  onClick={() =>
                    download(
                      "channels.json",
                      JSON.stringify(
                        a.routes.map((r) => ({
                          id: "feed-" + crypto.randomUUID(),
                          account: a.id,
                          route: r.id,
                          start: today(),
                          end: today(),
                          campaign: "",
                          source: "",
                          model: "自营",
                          currency: "USD",
                          sku: r.sku || "",
                          orders: null,
                          gmv: null,
                          visits: null,
                          clicks: null,
                          approved: null,
                          refund: null,
                        })),
                        null,
                        2,
                      ),
                      "application/json",
                    )
                  }
                >
                  私库自动导入模板
                </Btn>
              )}
              <label className="btn">
                导入经营 CSV
                <input
                  hidden
                  type="file"
                  accept=".csv"
                  onChange={(e) => upload(e, "flow")}
                />
              </label>
            </div>
          </>
        ) : (
          <Next onClick={() => c.go(4)}>先建立账号路径</Next>
        )}
      </Panel>
      <Panel title="工作区管理">
        <p>
          {db.accounts.length} 个账号 · {db.transfers.length} 个迁移方案 ·{" "}
          {db.flows.length} 份经营记录 · {db.tests.length} 个实验
        </p>
        <p>切换将覆盖本浏览器的当前工作区。请先备份。</p>
        <div className="row">
          {[
            ["新建空白工作区", empty],
            ...(!live ? [["恢复模拟示例", demo]] : []),
            ...(seed ? [["恢复内置档案", () => seed]] : []),
          ].map(([t, fn]) => (
            <Btn
              key={t}
              onClick={() =>
                confirm(t + "将替换当前工作区，确认已备份？") && c.replace(fn())
              }
            >
              {t}
            </Btn>
          ))}
        </div>
      </Panel>
      <Panel title="可移植数据结构">
        <p>
          账号关联样本、跳转路径、证据及快照。路径关联经营记录，迁移方案关联实验。全部导入先校验再保存。
        </p>
        <External url="https://github.com/Alex647648/growth-atlas">
          GitHub 项目与字段说明
        </External>
      </Panel>
    </div>
  );
}
const guide = [
  [
    "登记研究问题",
    "先选市场和目标产品。记录平台账号、采集日期、时区、主页和原始短链。研究总览支持粘贴短链自动采集。",
    1,
  ],
  [
    "构建可比样本",
    "先采最早可见与近期非置顶各 16 条。置顶、异常高值与失败样本另标，补 24h / 72h / 7d 同龄窗口。",
    2,
  ],
  [
    "区分普遍表现和偶发爆款",
    "比较中位、去最高、头部占比、千播分享和收藏。保留发布时间、流量来源和商业标识，不能从播放认定自然分发。",
    3,
  ],
  [
    "追到最后一跳",
    "核对商品卡、主页、聚合页、SKU、支付及地区限制。文案提示不能替代真实入口，订单必须有后台依据。",
    4,
  ],
  [
    "拆解真实回报",
    "用相同归因期的聚合数。自营收入扣退款，佣金看结算。不同渠道不直接求和，以免重复归因。",
    5,
  ],
  [
    "迁移机制",
    "拆成受众动机、可见动作、实物证据、购买入口、生产成本。写出不能迁移的条件，再测试邻近垂类。",
    6,
  ],
  [
    "跑一次反证实验",
    "同商品、同价格、相同时段轮换 A/B，每轮只换一个变量。先登记指标门槛，再回填结果和不支持假设的证据。",
    7,
  ],
  [
    "归档决策",
    "下载 Markdown 研究报告，定期导出 JSON。公开分享前只选可披露信息。请勿录入密码、个人订单明细等敏感内容。",
    8,
  ],
];
function Connected() {
  const [boot, set] = useState(null),
    [failure, F] = useState("");
  useEffect(() => {
    request("workspace")
      .then(set)
      .catch((e) => F(e.message));
  }, []);
  return boot ? (
    <App boot={boot} />
  ) : (
    <main className="shared">
      <Logo />
      <p>{failure || "正在读取私有研究档案…"}</p>
      {failure && <Btn onClick={() => location.reload()}>重试</Btn>}
    </main>
  );
}
function App({ boot }) {
  const [db, D] = useState(() => {
    if (live) return Workspace.parse(boot.db);
    try {
      return Workspace.parse(
        JSON.parse(localStorage.getItem(key)) || seed || demo(),
      );
    } catch {
      return Workspace.parse(seed || demo());
    }
  });
  const target =
    live &&
    db.accounts.find(
      (x) => location.hash === "#account=" + encodeURIComponent(x.handle),
    );
  const [id, select] = useState(target?.id || db.accounts[0]?.id),
    a = db.accounts.find((x) => x.id === id) || db.accounts[0];
  const [page, P] = useState(
      target
        ? 10
        : live && location.hash === "#library"
          ? 1
          : hosted && /^#page=[0-9]$/.test(location.hash)
            ? Number(location.hash.slice(-1))
            : 0,
    ),
    [type, T] = useState(""),
    [modal, M] = useState(null),
    [msg, toast] = useState(""),
    [collapsed, C] = useState(false),
    [menu, U] = useState(false),
    [n, setN] = useState(16),
    [windowName, setWindow] = useState("累计");
  const [status, S] = useState(boot || {}),
    [problem, F] = useState("");
  const revision = useRef(boot?.revision),
    pending = useRef(0),
    queue = useRef(Promise.resolve()),
    active = useRef(""),
    polling = useRef(false),
    halt = useRef(false);
  useEffect(() => {
    if (!live) return;
    const hash =
      page === 10 && a
        ? "#account=" + encodeURIComponent(a.handle)
        : page === 1
          ? "#library"
          : hosted && page > 0
            ? "#page=" + page
            : "";
    if (location.hash !== hash && !location.hash.startsWith("#share="))
      history.replaceState(null, "", location.pathname + hash);
  }, [page, a?.handle]);
  async function reloadData(task) {
    const data = await request("workspace");
    if (pending.current || halt.current) return;
    revision.current = data.revision;
    D(Workspace.parse(data.db));
    S({ ...data, task });
    if (task?.state === "done" && task.id === active.current) {
      active.current = "";
      open(task.account);
      notify(task.message);
    }
  }
  function failSave(e) {
    halt.current = true;
    F(e.message + "。本页修改未确认写入，请先导出备份再刷新。");
  }
  async function poll() {
    if (polling.current || halt.current || pending.current) return;
    polling.current = true;
    try {
      const data = await request("status");
      if (pending.current) return;
      const task = data.task;
      if (
        data.revision !== revision.current ||
        (task?.state === "done" && task.id === active.current)
      )
        await reloadData(task);
      else S(data);
      if (task?.state === "error" && active.current === task.id) {
        active.current = "";
        notify(task.message);
      }
    } catch (e) {
      S((s) => ({ ...s, message: "未连接工作区服务，请检查并刷新" }));
    } finally {
      polling.current = false;
    }
  }
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(
      () => {
        if (!document.hidden && !(hosted && status?.task?.state === "busy"))
          poll();
      },
      status?.task?.state === "busy" ? 950 : 4500,
    );
    const before = (e) => {
      if (pending.current || halt.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", before);
    return () => {
      clearInterval(timer);
      window.removeEventListener("beforeunload", before);
    };
  }, [status?.task?.state]);
  async function collect(link) {
    await queue.current;
    if (halt.current) throw Error("请先解决工作区保存错误");
    if (hosted) {
      S((s) => ({
        ...s,
        task: { state: "busy", message: "云端正在核验账号、采集作品并归档…" },
      }));
      try {
        const result = await request("collect", { link });
        const task = {
          id: crypto.randomUUID(),
          state: "done",
          account: result.account,
          message:
            "已分析 " +
            result.count +
            " 条，新增 " +
            result.added +
            " 条，累计归档 " +
            result.total +
            " 条。",
        };
        active.current = task.id;
        await reloadData(task);
        if (!result.account) location.assign("/#account=" + result.handle);
      } catch (e) {
        S((s) => ({ ...s, task: { state: "error", message: e.message } }));
        throw e;
      }
      return;
    }
    const task = await request("collect", { link, rev: revision.current });
    active.current = task.id;
    S((s) => ({ ...s, task }));
    go(0);
  }
  async function sync(pull = false) {
    await queue.current;
    await request("sync", { pull, rev: revision.current });
    await poll();
  }
  const tm = useRef(),
    stale = useRef(false);
  useEffect(() => {
    if (live) return;
    const sync = (e) => {
      if (e.key === key) {
        stale.current = true;
        notify("其他窗口已更新。请刷新后再编辑。");
      }
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  function notify(s) {
    toast(s);
    clearTimeout(tm.current);
    tm.current = setTimeout(() => toast(""), 3200);
  }
  function error(e) {
    alert(
      e.issues
        ? e.issues[0].path.join(".") + " " + e.issues[0].message
        : e.message || "操作失败",
    );
  }
  function go(i, t = "") {
    P(i);
    U(false);
    T(t);
    window.scrollTo(0, 0);
  }
  function change(v) {
    try {
      if (stale.current) throw Error("工作区已在另一窗口更新。请刷新后重试。");
      let next = Workspace.parse(v);
      if (live) {
        if (next.mode !== "local")
          throw Error("请使用真实工作区备份。模拟示例可在公开版查看。");
        if (halt.current || status.task?.state === "busy")
          throw Error("采集或保存尚未完成，请稍后再试。");
        pending.current++;
        queue.current = queue.current.then(async () => {
          try {
            if (halt.current) return;
            const r = await request("save", {
              db: next,
              rev: revision.current,
            });
            revision.current = r.revision;
            S(r);
            notify(hosted ? "已保存到私有站点" : "已写入本机");
          } catch (e) {
            failSave(e);
          } finally {
            pending.current--;
          }
        });
      } else localStorage.setItem(key, JSON.stringify(next));
      D(next);
      M(null);
      if (!live) notify("已保存到此浏览器");
      return true;
    } catch (e) {
      error(e);
      return false;
    }
  }
  function save(k, v) {
    let list = db[k],
      exists = list.some((x) => x.id === v.id);
    return change({
      ...db,
      [k]: exists ? list.map((x) => (x.id === v.id ? v : x)) : [v, ...list],
    });
  }
  function account(a) {
    return save("accounts", a);
  }
  function nest(a, k, v) {
    let list = a[k],
      exists = list.some((x) => x.id === v.id);
    return account({
      ...a,
      [k]: exists
        ? list.map((x) => (x.id === v.id ? v : x))
        : k === "posts" && v.group === "近期"
          ? [v, ...list]
          : [...list, v],
    });
  }
  function drop(a, k, v) {
    if (!confirm("删除这条记录？已关联的路径或迁移方案需先解除关联。")) return;
    if (a && k === "posts" && a.evidence.some((e) => e.post === v.id))
      return alert("先修改关联的证据");
    if (a) account({ ...a, [k]: a[k].filter((x) => x.id !== v.id) });
    else change({ ...db, [k]: db[k].filter((x) => x.id !== v.id) });
  }
  function edit(title, value, fields, save, remove, after, info) {
    M({
      title,
      content: <Edit {...{ value, fields, save, remove, after, info }} />,
    });
  }
  function open(id, view) {
    select(id);
    go(10, typeof view === "string" ? view : "");
  }
  function editAccount(v) {
    edit(
      v ? "编辑账号" : "新增账号",
      v || {
        id: uid(),
        platform: "TikTok",
        area: "待核",
        niche: "待分类",
        date: today(),
        zone: "PT",
        followers: null,
      },
      hosted && v?.profile
        ? af.filter(
            ([k]) => !["date", "followers", "handle", "platform"].includes(k),
          )
        : af,
      (x) => {
        let y = { ...x, handle: x.handle.trim().replace(/^@/, "") };
        if (account(y)) open(x.id);
      },
      v
        ? () => {
            if (
              confirm(
                hosted && v.profile
                  ? "将删除研究台中的样本、笔记、路径、实验和经营记录。云端采集快照和分享链接独立保留，撤销授权请前往分享管理。确定删除研究记录？"
                  : "将同时删除本账号的所有样本、路径、实验和经营记录，确认删除？",
              )
            ) {
              let next = {
                ...db,
                accounts: db.accounts.filter((a) => a.id !== v.id),
              };
              for (let k of ["flows", "transfers", "tests"])
                next[k] = db[k].filter((x) => x.account !== v.id);
              if (change(next)) go(1);
            }
          }
        : null,
      null,
      "按平台和账号标识去重。此处手动建档，自动采集请使用研究总览。",
    );
  }
  async function copy(link) {
    try {
      await navigator.clipboard.writeText(link);
      notify("已复制到剪贴板");
    } catch {
      prompt("请手动复制链接", link);
    }
  }
  function share(a) {
    if (privateSite) {
      if (a && !a.profile) {
        notify("请先采集并核验该账号，再创建限时分享。");
        return;
      }
      window.open(
        privateSite +
          (a
            ? "/#invite=" + encodeURIComponent(a.profile.handle)
            : "/#permissions"),
        "_blank",
        "noopener,noreferrer",
      );
      return;
    }
    M({ title: "分享研究", content: <Share a={a} c={c} /> });
  }
  const c = {
    status,
    collect,
    sync,
    open,
    blocked: !!problem,
    db,
    view: type,
    change,
    go,
    edit,
    save,
    drop,
    nest,
    account,
    editAccount,
    share,
    copy,
    error,
    select,
    replace: (v) => {
      if (change(v)) {
        select(v.accounts[0]?.id);
        go(0);
      }
    },
    csv: (a) => download(a.handle + ".csv", csv(a.posts), "text/csv"),
    report: (a) => download(a.handle + ".md", report(db, a), "text/markdown"),
  };
  const Page = [
    null,
    null,
    Posts,
    null,
    Routes,
    Flows,
    Transfers,
    Board,
    Data,
    null,
    Research,
  ][page];
  return (
    <div
      className={
        "app " + (collapsed ? "collapsed " : "") + (menu ? "menu" : "")
      }
    >
      {menu && (
        <button
          aria-label="关闭菜单"
          className="shade"
          onClick={() => U(false)}
        />
      )}
      <aside>
        <Logo />
        <nav>
          {nav.slice(0, 10).map(([title, I], i) => (
            <React.Fragment key={i}>
              {[0, 4, 8].includes(i) && (
                <small>
                  {i === 0 ? "研究工作台" : i === 4 ? "增长与变现" : "工作区"}
                </small>
              )}
              <button
                title={title}
                className={(page === 10 ? 1 : page) === i ? "selected" : ""}
                onClick={() => go(i)}
              >
                <I size={18} />
                <span>{title}</span>
                {i === 1 && <em>{db.accounts.length}</em>}
              </button>
            </React.Fragment>
          ))}
        </nav>
        <div className="asideBottom">
          {hosted && (
            <a className="cloudHome" href="/#monitor">
              <UsersRound size={17} />
              <span>增长监控</span>
            </a>
          )}
          {privateSite && (
            <a
              className="cloudHome"
              href={privateSite + "/#library"}
              target={hosted ? "_self" : "_blank"}
              rel="noreferrer"
            >
              <UsersRound size={17} />
              <span>云端账号看板</span>
            </a>
          )}
          <button onClick={() => go(8)}>
            <HardDrive size={18} />
            <span>
              {live ? "私有工作区" : "本地工作区"}
              <small>
                {db.mode === "demo" ? "含模拟示例" : "研究数据"} ·{" "}
                {hosted ? "云端工作区" : live ? "本机 + GitHub" : "浏览器存储"}
              </small>
            </span>
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header>
          <div className="row crumbs">
            <Btn
              className="ghost"
              aria-label="导航菜单"
              icon={PanelLeft}
              onClick={() =>
                window.innerWidth < 900 ? U(!menu) : C(!collapsed)
              }
            />
            <span>工作台</span>
            <ChevronRight size={14} />
            <b>{nav[page][0]}</b>
          </div>
          <div className="row">
            <button className="status" onClick={() => go(8)}>
              <i />
              {live
                ? status.conflict
                  ? "同步冲突"
                  : status.dirty
                    ? "待同步"
                    : "私有工作区"
                : db.mode === "demo"
                  ? "含模拟数据"
                  : "本地数据"}
            </button>
            <Btn icon={Share2} onClick={() => share(page === 10 ? a : null)}>
              分享
            </Btn>
            <Add onClick={() => editAccount()}>新增账号</Add>
          </div>
        </header>
        <main>
          {problem && (
            <div className="syncBanner">
              {problem}
              <Btn
                onClick={() =>
                  download(
                    "backup.json",
                    JSON.stringify(db),
                    "application/json",
                  )
                }
              >
                导出备份
              </Btn>
            </div>
          )}
          {live && status.conflict && (
            <div className="syncBanner">
              本机和云端存在不同修改。
              <Btn onClick={() => go(8)}>处理同步冲突</Btn>
            </div>
          )}
          {page === 0 && <Collector c={c} />}
          {[0, 1, 3].includes(page) ? (
            <Overview
              key={page}
              {...{
                db,
                open,
                go,
                page,
                share,
                initialType: type,
                n,
                setN,
                windowName,
                setWindow,
              }}
            />
          ) : (
            <>
              {page === 10 ? (
                <button className="link" onClick={() => go(1)}>
                  <ArrowLeft size={15} />
                  返回账号库
                </button>
              ) : (
                <div className="spread pageTitle">
                  <div>
                    <h1>{nav[page][0]}</h1>
                    <p>{intros[page]}</p>
                  </div>
                  {a && page < 8 && (
                    <Select
                      label="当前账号"
                      value={a.id}
                      options={db.accounts.map((x) => [x.id, x.name])}
                      onChange={select}
                    />
                  )}
                </div>
              )}
              {page === 9 ? (
                <div className="grid">
                  {guide.map(([t, v, i]) => (
                    <Panel key={t} title={"0" + i + "　" + t}>
                      <p>{v}</p>
                      <Next onClick={() => go(i)}>{nav[i][0]}</Next>
                    </Panel>
                  ))}
                </div>
              ) : !a && page !== 8 ? (
                <Empty>请先新增账号</Empty>
              ) : (
                <Page key={a?.id} a={a} c={c} />
              )}
            </>
          )}
        </main>
      </div>
      {modal && (
        <Modal title={modal.title} close={() => M(null)}>
          {modal.content}
        </Modal>
      )}
      {msg && (
        <div role="status" className="toast">
          {msg}
        </div>
      )}
    </div>
  );
}
function render() {
  root.render(
    location.hash.startsWith("#share=") ? (
      <ReadOnly />
    ) : live ? (
      <Connected />
    ) : (
      <App />
    ),
  );
}
const root = createRoot(document.getElementById("root"));
render();
window.addEventListener("hashchange", render);
