import React, { useState } from "react";
import { Panel, Select, Tag, fmt, pct, short, Empty } from "./ui";
import { median, sum, rate } from "./model";
export function patterns(posts, key) {
  const buckets = new Map();
  for (const p of posts) {
    let title =
      key === "hasSku"
        ? p.sku
          ? "已记录商品 ID"
          : "未记录商品 ID"
        : p[key]?.trim();
    if (!title) continue;
    const k = JSON.stringify([p.group, p.window, title]);
    if (!buckets.has(k))
      buckets.set(k, { title, group: p.group, window: p.window, items: [] });
    buckets.get(k).items.push(p);
  }
  return [...buckets.values()]
    .map((b) => {
      const xs = b.items
        .map((p) => p.views)
        .filter((v) => v != null)
        .sort((x, y) => y - x);
      const pool = posts.filter(
        (p) =>
          p.group === b.group &&
          p.window === b.window &&
          !b.items.includes(p) &&
          p.views != null &&
          (key === "hasSku" || p[key]?.trim()),
      );
      const ref = median(pool.map((p) => p.views));
      return {
        ...b,
        n: xs.length,
        mid: median(xs),
        trim: median(xs.slice(1)),
        ref,
        refN: pool.length,
        wins: ref == null ? null : xs.filter((x) => x > ref).length,
        share: rate(xs[0], sum(xs)),
      };
    })
    .sort((a, b) => b.n - a.n);
}
export function Insights({ posts }) {
  const [key, K] = useState("hasSku");
  const rows = patterns(posts, key);
  return (
    <Panel
      className="tablePanel"
      title="打法复现检查"
      right={
        <Select
          label="分组口径"
          value={key}
          onChange={K}
          options={[
            ["hasSku", "商品 ID 记录"],
            ["pattern", "开场结构"],
            ["format", "内容形式"],
            ["traffic", "流量标识"],
            ["sku", "具体商品"],
            ["hook", "相同首句"],
          ]}
        />
      }
    >
      {!rows.length ? (
        <Empty>为作品补充相应字段后再对比</Empty>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "样本",
                  "分组",
                  "有效数",
                  "中位播放",
                  "去最高后",
                  "头部占比",
                  "其他组中位",
                  "超出对照",
                  "研究建议",
                ].map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td>
                    {r.group} · {r.window}
                  </td>
                  <td className="wrap">{r.title}</td>
                  <td>{r.n}</td>
                  <td>{short(r.mid)}</td>
                  <td>{short(r.trim)}</td>
                  <td>{pct(r.share)}</td>
                  <td>
                    {short(r.ref)} ({r.refN})
                  </td>
                  <td>{r.wins == null ? "—" : r.wins + " / " + r.n}</td>
                  <td>
                    <Tag i={r.n < 3 || r.refN < 3 ? 6 : r.share > 0.5 ? 3 : 1}>
                      {r.n < 3 || r.refN < 3
                        ? "补同口径对照"
                        : r.share > 0.5
                          ? "排查单帖依赖"
                          : r.trim > r.ref
                            ? "换品复测"
                            : "重查适用条件"}
                    </Tag>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="note">
        按当前筛选、同组别与观察窗口分层，对照为其余有标签作品。双方各 3
        条仅作初筛，仍需控制时段、价格和投放。商品 ID 缺失不代表未挂车。
      </div>
    </Panel>
  );
}
