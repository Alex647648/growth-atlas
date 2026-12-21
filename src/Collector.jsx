import React, { useState } from "react";
import {
  CloudCheck,
  LoaderCircle,
  RefreshCw,
  Link2,
  ClipboardList,
  Download,
  Share2,
} from "lucide-react";
import {
  Avatar,
  Btn,
  Panel,
  Tag,
  Select,
  fmt,
  short,
  pct,
  External,
} from "./ui";
import { hosted, live, localURL, request } from "./service";
import { trial } from "./Business";
import { analysis } from "./automatic";
import { download } from "./data";
export function Collector({ c }) {
  const [url, U] = useState(""),
    [busy, B] = useState(false),
    [err, E] = useState("");
  async function submit(link) {
    if (busy || c.blocked || c.status?.task?.state === "busy") return;
    B(true);
    E("");
    try {
      await c.collect(link.trim());
      U("");
    } catch (e) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  const latest = c.db.accounts
    .filter((a) => a.scans?.length)
    .sort((a, b) => b.scans[0].stamp.localeCompare(a.scans[0].stamp))
    .slice(0, 4);
  const job = c.status?.task,
    working = busy || job?.state === "busy";
  if (!live)
    return (
      <div className="serviceLink spread">
        <div className="row">
          <Link2 size={17} />
          <b>自动采集与私有云同步</b>
          <span>使用已启动的本机服务处理真实账号。</span>
        </div>
        <a href={localURL} target="_blank" rel="noopener noreferrer">
          打开本机工作区
        </a>
      </div>
    );
  return (
    <section className="collector">
      <div className="spread">
        <h3>从 TikTok 链接开始研究</h3>
        <span className="syncState">
          <CloudCheck size={16} />
          {c.status?.message}
        </span>
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await submit(url);
        }}
      >
        <label>
          <Link2 size={19} />
          <input
            aria-label="TikTok 账号链接"
            placeholder="粘贴 TikTok 主页、分享短链或作品链接"
            type="url"
            required
            maxLength={2048}
            value={url}
            disabled={working}
            onPaste={(e) => {
              if (!hosted) return;
              const links = e.clipboardData
                .getData("text")
                .match(/https:\/\/(?:[\w-]+\.)?tiktok\.com\/[^\s，。]+/gi);
              if (links?.length === 1) {
                e.preventDefault();
                U(links[0]);
                submit(links[0]);
              }
            }}
            onChange={(e) => U(e.target.value)}
          />
        </label>
        <button className="btn primary" disabled={working || c.blocked}>
          {working ? (
            <LoaderCircle size={17} className="spin" />
          ) : (
            <ClipboardList size={17} />
          )}
          {working ? "采集中" : "采集并分析"}
        </button>
      </form>
      <div className="smallNote">
        {err ||
          job?.message ||
          (hosted
            ? "粘贴单个 TikTok 链接即自动采集，手动输入后按回车。"
            : "自动核验公开身份、作品与商品线索，归档后更新看板。由本机请求公开来源。")}
      </div>
      {latest.length > 0 && (
        <div className="row lastScans">
          <small>最近归档</small>
          {latest.map((a) => (
            <button key={a.id} onClick={() => c.open(a.id)}>
              <Avatar a={a} />
              {a.name}　{a.scans[0].samples.length} 条
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
export function SyncPanel({ c }) {
  const [busy, B] = useState(false);
  const s = c.status;
  if (!live) return null;
  async function run(pull) {
    if (
      pull &&
      !confirm("将本机冲突版本备份到 private 目录，再载入云端，继续吗？")
    )
      return;
    B(true);
    try {
      await c.sync(pull);
    } catch (e) {
      alert(e.message);
    } finally {
      B(false);
    }
  }
  if (hosted)
    return (
      <Panel title="云端与 GitHub 私有备份">
        <p>{s.message}</p>
        <small>
          {s.syncedAt
            ? "最近一次工作区备份 " + new Date(s.syncedAt).toLocaleString()
            : "尚未确认备份"}
        </small>
        <p>采集与编辑自动写入私有站点。GitHub 备份不含访客邮箱和分享凭据。</p>
        {s.automatic ? (
          <p className="hint">
            私库每小时检查变更，推送成功后确认版本。
            {s.commit && " 最近提交 " + s.commit.slice(0, 8)}　
            <a href="/#monitor">查看增长监控</a>
          </p>
        ) : s.connected ? (
          <Btn disabled={busy} onClick={() => run(false)} icon={RefreshCw}>
            同步工作区到 GitHub
          </Btn>
        ) : (
          <p className="hint">
            站点未绑定长期写入凭据。可导出 JSON 备份，或由所有者发起私库同步。
          </p>
        )}
      </Panel>
    );
  return (
    <Panel title="GitHub 私有云">
      <p>{s.message}</p>
      <small>
        {s.syncedAt
          ? "上次校验 " + new Date(s.syncedAt).toLocaleString()
          : "尚未完成同步"}{" "}
        · 每两分钟检查更新
      </small>
      <p>
        数据先写入本机，联网后按版本上传到已配置的私有仓库。发现冲突时优先导出
        JSON。
      </p>
      <div className="row">
        <Btn
          icon={RefreshCw}
          disabled={busy || !s.connected}
          onClick={() => run(false)}
        >
          立即同步
        </Btn>
        {s.conflict && (
          <Btn disabled={busy} onClick={() => run(true)}>
            备份本机并取云端
          </Btn>
        )}
      </div>
    </Panel>
  );
}
export function ScanReport({ a, c }) {
  const [idx, I] = useState(0);
  const cap = a.scans[idx],
    r = analysis(cap, a.scans[idx + 1]);
  return (
    <>
      <Panel
        title="自动研究报告"
        right={
          <div className="row">
            <Select
              label="采集批次"
              options={a.scans.map((s, i) => [
                i,
                s.stamp.slice(0, 19).replace("T", " ") + " UTC",
              ])}
              value={idx}
              onChange={(x) => I(+x)}
            />
            {live && (
              <Btn
                onClick={() => c.collect(a.url).catch(c.error)}
                disabled={c.blocked || c.status?.task?.state === "busy"}
                icon={RefreshCw}
              >
                重新采集
              </Btn>
            )}
          </div>
        }
      >
        <div className="row">
          <Tag i={1}>公开选样 · {cap.samples.length} 条</Tag>
          <span>
            {cap.origin} · 详情 {r.details} 条
          </span>
          <External url={"https://www.tiktok.com/embed/@" + cap.handle}>
            核对嵌入页
          </External>
        </div>
        <p>{cap.bio}</p>
        <small>
          公开获赞 {fmt(cap.likes)}　作品总数 {fmt(cap.published)}　
          {cap.link && <External url={cap.link}>查看简介入口</External>}
        </small>
        {cap.warnings.map((x) => (
          <p className="hint" key={x}>
            {x}
          </p>
        ))}
        <p className="hint">
          本批次可能含置顶或历史作品，独立于早期与近期样本。分析基于公开数据和规则，未做音视频逐帧识别。
        </p>
        <div className="row">
          <Btn
            icon={ClipboardList}
            onClick={() =>
              trial(c, a, null, {
                target: r.target + " · " + r.action,
                script: r.script,
                control: "先展示成品，再呈现相同使用步骤",
                metric: "72h " + r.conversion.split("和")[0],
              })
            }
          >
            建立对照实验
          </Btn>
          <Btn
            icon={Download}
            onClick={() =>
              download(
                a.handle + "-capture.json",
                JSON.stringify(cap, null, 2),
                "application/json",
              )
            }
          >
            导出本批证据
          </Btn>
          {idx === 0 && (
            <Btn icon={Share2} onClick={() => c.share(a)}>
              分享报告摘要
            </Btn>
          )}
        </div>
      </Panel>
      <div className="kpis">
        {[
          ["粉丝", short(cap.followers)],
          ["样本中位", short(r.mid)],
          ["去最高后", short(r.trim)],
          ["头部占比", pct(r.concentration)],
        ].map(([label, v]) => (
          <Panel key={label}>
            <small>{label}</small>
            <strong className="big">{v}</strong>
          </Panel>
        ))}
      </div>
      <div className="grid">
        {r.sections.map(([title, text]) => (
          <Panel key={title} title={title}>
            <p>{text}</p>
          </Panel>
        ))}
      </div>
      <Panel className="tablePanel" title="本批作品与商品证据">
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "文案与原帖",
                  "发布时间 · UTC",
                  "播放",
                  "点赞",
                  "评论",
                  "分享",
                  "收藏",
                  "时长",
                  "商品 ID",
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cap.samples.map((p) => (
                <tr key={p.id}>
                  <td className="wrap">
                    <External
                      url={cap.url + (p.photo ? "/photo/" : "/video/") + p.id}
                    >
                      {p.caption.slice(0, 110) || "查看原帖"}
                    </External>
                    <small>
                      {p.detail ? "TikWM 详情" : "嵌入页约数"}
                      {p.ad ? " · 广告字段为真" : ""}
                    </small>
                  </td>
                  <td>{p.published.slice(0, 16).replace("T", " ") || "—"}</td>
                  {[
                    p.views,
                    p.likes,
                    p.comments,
                    p.shares,
                    p.saves,
                    p.seconds,
                  ].map((v, i) => (
                    <td key={i}>{fmt(v)}</td>
                  ))}
                  <td>{p.sku || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}
