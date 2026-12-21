import { Account, Workspace, median, sum, rate } from "./model.js";
const categories = [
  [
    "美妆个护",
    /nails?|gelpolish|makeup|beauty|móng|美甲|美妆/i,
    "先看成品效果，再展示使用过程与色号",
    "首饰",
    "在同一光线下切换佩戴角度，展示尺寸参照",
  ],
  [
    "礼品玩具",
    /plush|stuffed|teddy|dolls?|toys?|毛绒|玩偶/i,
    "局部特征引出角色，再用同场换款引导比较",
    "家居灯具",
    "先露轮廓，随后开灯比较同一房间的两种效果",
  ],
  [
    "服饰穿搭",
    /fashion|ootd|outfit|váy|đầm|thời trang|quần|áo |穿搭|dress/i,
    "同一动作展示外观与购买顾虑相关的细节",
    "通勤包",
    "先给背负比例，再展示内部分区与容量",
  ],
  [
    "家庭工具",
    /repair|diy|tools?|fixing|维修|plumb|cleaning/i,
    "先展示具体问题，再在同一画面验证解决结果",
    "厨房收纳",
    "先拍取物受阻，再原机位复现整理后的取物过程",
  ],
  [
    "数码科技",
    /gadget|tech|phone|charger|charging|数码|充电/i,
    "把兼容性问题变成同场实物测试",
    "旅行用品",
    "把尺寸或适配限制变成装箱测试",
  ],
  [
    "食品饮品",
    /cooking|recipe|food|coffee|美食|料理/i,
    "先展示结果，再拆解步骤和关键差异",
    "手工材料",
    "先给成品，再复现关键工序和耗材用量",
  ],
  [
    "宠物",
    /puppy|pets?|kitten|doglife|萌宠/i,
    "拍摄真实使用情境，保留自然反应",
    "互动玩具",
    "展示一次完整互动和实际使用限制",
  ],
  [
    "内容创作",
    /(?:)/,
    "以一个可验证的承诺开场，用连续动作兑现",
    "日常用品",
    "同机位展示使用前后与适用边界",
  ],
];
const fmt = (x) =>
  x == null ? "待核" : x.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
const per = (a, b) => (rate(a, b) == null ? "待核" : fmt((1000 * a) / b));
const videoUrl = (a, p) => a.url + (p.photo ? "/photo/" : "/video/") + p.id;

const tags = (p) => [
  ...new Set(
    (p.caption.match(/#[\p{L}\p{N}_]+/gu) || []).map((t) => t.toLowerCase()),
  ),
];
function tagStats(posts) {
  const all = new Map();
  for (const p of posts)
    for (const t of tags(p)) all.set(t, (all.get(t) || 0) + 1);
  return [...all].sort((a, b) => b[1] - a[1]).slice(0, 6);
}
export function analysis(cap, prev) {
  const ps = cap.samples,
    v = ps.filter((x) => x.views != null).sort((a, b) => b.views - a.views);
  const vals = v.map((p) => p.views),
    top = v[0],
    low = v.at(-1),
    mid = median(vals),
    trim = median(vals.slice(1)),
    concentration = rate(top?.views, sum(vals));
  const tagsRank = tagStats(ps);
  const body = cap.bio + " " + ps.map((x) => x.caption).join(" ");
  const [niche, , action, target, script] = categories.find((x) =>
    x[1].test(body),
  );
  const dates = ps
    .filter((p) => p.published)
    .map((p) => p.published)
    .sort();
  const days = new Set(dates.map((x) => x.slice(0, 10)));
  const hours = dates.map((x) => x.slice(11, 13));
  const duration = median(ps.map((p) => p.seconds).filter((n) => n > 0));
  const cards = ps.filter((p) => p.sku),
    skus = new Set(cards.flatMap((p) => p.sku.split(", ")));
  const details = ps.filter((p) => p.detail).length,
    commercial = ps.filter((p) => p.ad).length;
  const clicks = ps.filter((p) =>
    /shop|bio|order|link|cart|mua|giỏ hàng|购买|下单|橱窗|私信/i.test(
      p.caption,
    ),
  );
  const route = cap.link ? new URL(cap.link).hostname : null;
  const path = route
    ? /shopee|amazon|lazada|tiktok\.com/i.test(route)
      ? "电商平台"
      : /instagram|facebook|youtu|pinterest/i.test(route)
        ? "社交平台"
        : /linktree|linktr\.ee|beacons.ai/i.test(route)
          ? "聚合页"
          : "站外网站"
    : null;
  const dense = (k) => {
    let valid = v.filter((p) => p[k] != null && p.views > 0);
    return (
      per(sum(valid.map((p) => p[k])), sum(valid.map((p) => p.views))) +
      "（" +
      valid.length +
      " 条）"
    );
  };
  const first = top?.caption.split(/#|\n/)[0].trim().slice(0, 85);
  const priority =
    concentration == null
      ? "先补充有效播放。"
      : concentration > 0.5
        ? "单帖贡献过半，先核查置顶、时效和偶发曝光，再复测第二款。"
        : "头部未过半，仍需在同龄样本中验证可复制性。";
  const common = prev
    ? ps.filter(
        (p) =>
          prev.samples.some((x) => x.id === p.id && x.views != null) &&
          p.views != null,
      )
    : [];
  const delta = common.length
    ? sum(
        common.map(
          (p) => p.views - prev.samples.find((x) => x.id === p.id).views,
        ),
      )
    : null;
  const freq = dates.length
    ? "已知 " +
      dates.length +
      " 条，分布在 " +
      days.size +
      " 个 UTC 发布日，" +
      dates[0].slice(0, 10) +
      " 至 " +
      dates.at(-1).slice(0, 10) +
      "。" +
      (hours.length >= 3
        ? "分时段样本量（0 / 6 / 12 / 18 点起）为 " +
          [0, 6, 12, 18]
            .map((t) => hours.filter((h) => +h >= t && +h < t + 6).length)
            .join(" / ") +
          "。"
        : "")
    : "无可靠发布时间。";
  const observed =
    tagsRank.map(([t, n]) => t + " × " + n).join("，") ||
    "没有可归纳的重复标签";
  const repeated = tagsRank.find(
    ([t, n]) =>
      n >= 3 &&
      v.filter((p) => !tags(p).includes(t)).length >= 3 &&
      v.filter((p) => tags(p).includes(t)).length >= 3,
  );
  const group = repeated
    ? repeated[0] +
      " 组与其他作品的播放中位数分别为 " +
      [true, false]
        .map((k) =>
          fmt(
            median(
              v
                .filter((p) => tags(p).includes(repeated[0]) === k)
                .map((p) => p.views),
            ),
          ),
        )
        .join(" 和 ") +
      "。属样本关联，时长和存续期未控制。"
    : "标签对照未达到每组 3 条的初筛要求。";
  const shareLeader = v
    .filter((p) => p.views > 0 && p.shares != null)
    .sort((a, b) => b.shares / b.views - a.shares / a.views)[0];
  const change = prev
    ? "对比 " +
      prev.stamp.slice(0, 10) +
      "，粉丝差 " +
      fmt(
        cap.followers != null && prev.followers != null
          ? cap.followers - prev.followers
          : null,
      ) +
      "，重合 " +
      common.length +
      " 帖累计播放差 " +
      fmt(delta) +
      "。仅为两次读数变化。"
    : "首次自动采集。后续复查将按相同作品编号计算差值。";
  const conversion = cards.length
    ? "商品卡点击率和结算订单"
    : route
      ? "主页访问率和落地页有效到达率"
      : "每千播放收藏和有效询问";
  const test =
    "将「" +
    action +
    "」迁移至" +
    target +
    "。A 先给成品，B " +
    script +
    "。固定价格、商品、片长和结尾，轮换时段做三组，72 小时核查" +
    conversion +
    "。若仅播放上升，暂停扩量。";
  const aged = v.filter(
    (p) => p.published && Date.parse(cap.stamp) >= Date.parse(p.published),
  );
  const ageHours = (p) =>
    (Date.parse(cap.stamp) - Date.parse(p.published)) / 3600000;
  const bands = [
    [0, 72, "不足 72 小时"],
    [72, 168, "3–7 天"],
    [168, Infinity, "满 7 天"],
  ]
    .map(([lo, hi, text]) => {
      const xs = aged.filter((p) => ageHours(p) >= lo && ageHours(p) < hi);
      return xs.length
        ? text +
            " " +
            xs.length +
            " 条，中位播放 " +
            fmt(median(xs.map((p) => p.views)))
        : "";
    })
    .filter(Boolean);
  const age = aged.length
    ? bands.join("。") +
      "。" +
      (top?.published && ageHours(top) > 168
        ? "最高播放帖子已积累超过一周，需单查新帖 72 小时数据。"
        : "需保留同龄窗口复测。")
    : "缺发布时间，不能估计发布效率。";
  const withCard = v.filter((p) => p.sku),
    without = v.filter((p) => p.detail && !p.sku);
  const cardCompare =
    withCard.length && without.length
      ? "有 ID 的 " +
        withCard.length +
        " 条播放中位 " +
        fmt(median(withCard.map((p) => p.views))) +
        "，其余有详情的 " +
        without.length +
        " 条中位 " +
        fmt(median(without.map((p) => p.views))) +
        "。先复核款式、发布时点和作品年龄，不能以此断定商品卡对流量的影响。"
      : "缺少两组可比的商品记录，先逐条检查商品 ID、购买入口和用户所在地区。";
  const durationGroups = v.filter((p) => p.seconds > 0);
  const shorter = durationGroups.filter((p) => p.seconds <= duration),
    longer = durationGroups.filter((p) => p.seconds > duration);
  const durCompare =
    shorter.length >= 3 && longer.length >= 3
      ? "时长不超过 " +
        fmt(duration) +
        " 秒和更长组播放中位分别为 " +
        fmt(median(shorter.map((p) => p.views))) +
        " 和 " +
        fmt(median(longer.map((p) => p.views))) +
        "。下轮固定题材，仅改变演示节奏。"
      : "时长分组样本不足，暂不能推荐最优秒数。";
  const sections = [
    [
      "定位与起号线索",
      "按简介及文案推测为" +
        niche +
        "。" +
        observed +
        "。公开选样可能包含置顶，最早可见时间不能证明真实起号日。",
    ],
    [
      "起量与稳定性",
      "有效播放 " +
        v.length +
        " 条，中位 " +
        fmt(mid) +
        "，去掉最高后 " +
        fmt(trim) +
        "，头部占比 " +
        (concentration == null ? "未知" : fmt(concentration * 100) + "%") +
        "。" +
        priority,
    ],
    [
      "内容与节奏",
      freq +
        "时长中位 " +
        fmt(duration) +
        " 秒。" +
        (first ? "最高播放文案开头为「" + first + "」。" : "") +
        "仅分析可读文案，未核听或逐帧观看。",
    ],
    [
      "互动与反证",
      "千播分享 " +
        dense("shares") +
        "，千播收藏 " +
        dense("saves") +
        "。" +
        (shareLeader
          ? "最高分享密度为 " +
            per(shareLeader.shares, shareLeader.views) +
            "‰，" +
            (shareLeader.id === top?.id
              ? "与最高播放为同一帖。"
              : "和最高播放是不同作品。")
          : "") +
        group,
    ],
    [
      "流量与带货",
      "详情覆盖 " +
        details +
        "/" +
        ps.length +
        "。广告字段为真 " +
        commercial +
        " 条，出现购买或跳转相关词 " +
        clicks.length +
        " 条。商品 ID 记录 " +
        cards.length +
        " 条，共 " +
        skus.size +
        " 个编号。未返回字段不代表无挂车或纯自然流量。",
    ],
    [
      "平台与成交边界",
      (route
        ? "简介指向" + path + " " + route + "，实际同款与结账仍待核查。"
        : "未读到可核验的简介链接。") +
        (cards.length ? "对照视频、商品 ID 和变体核查站内到达。" : "") +
        "仅凭公开数据不能推断支付、佣金和复购。",
    ],
    ["商品卡对照", cardCompare],
    ["曝光时间偏差", age],
    ["片长与反证", durCompare],
    ["复查变化", change],
    ["跨类验证方案", test],
  ];
  return {
    sections,
    niche,
    mid,
    trim,
    concentration,
    top,
    low,
    shareLeader,
    target,
    script,
    action,
    route,
    path,
    priority,
    test,
    details,
    conversion,
  };
}
function publishedAt(iso, zone) {
  if (!iso) return "";
  const tz =
    { PT: "America/Los_Angeles", ICT: "Asia/Ho_Chi_Minh", UTC: "UTC" }[zone] ||
    zone;
  try {
    return new Intl.DateTimeFormat("sv-SE", {
      timeZone: tz,
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
export function mergeCapture(db, cap) {
  const old = db.accounts.find(
    (a) =>
      a.platform.toLowerCase() === "tiktok" &&
      a.handle.replace(/^@/, "").toLowerCase() === cap.handle,
  );
  if (
    (old?.profile?.uid && old.profile.uid !== cap.uid) ||
    (old?.scans?.[0]?.uid && old.scans[0].uid !== cap.uid)
  )
    throw Error("同名账号的稳定 ID 已改变，请先核查改名或转手情况");
  const prior = old?.scans || [],
    result = analysis(cap, prior[0]),
    date = cap.stamp.slice(0, 10);
  const a = old
    ? Account.parse(old)
    : Account.parse({
        id: "tk-" + cap.uid,
        name: cap.name,
        handle: cap.handle,
        platform: "TikTok",
        area: "待核",
        niche: result.niche,
        date,
        url: cap.url,
        zone: "UTC",
      });
  if (
    !old &&
    db.accounts.some(
      (row) =>
        row.id === a.id ||
        row.scans?.[0]?.uid === cap.uid ||
        row.profile?.uid === cap.uid,
    )
  )
    throw Error("已有相同平台 ID，请核对账号更名后再归档");
  if (
    old &&
    a.followers != null &&
    !a.history.some((h) => h.date === a.date && h.followers === a.followers)
  )
    a.history.push({
      date: a.date,
      followers: a.followers,
      source: "此前档案",
    });
  a.date = date;
  a.url = cap.url;
  a.followers = cap.followers ?? a.followers;
  if (a.niche === "待分类") a.niche = result.niche;
  if (
    !a.history.some((h) => h.date === date && h.followers === cap.followers) &&
    cap.followers != null
  )
    a.history.push({
      date,
      followers: cap.followers,
      source: cap.origin + " / 公开索引",
    });
  a.scans = [cap, ...prior].slice(0, 12);
  for (const p of cap.samples) {
    const match = a.posts.find(
      (row) =>
        row.window === "累计" &&
        (row.id === p.id || row.url.split(/[?#]/)[0].endsWith("/" + p.id)),
    );
    if (match && match.group !== "公开选样") continue;
    const data = {
      id: p.id,
      url: videoUrl(cap, p),
      group: "公开选样",
      window: "累计",
      at: publishedAt(p.published, a.zone),
      checked: date,
      source: cap.origin + (p.detail ? " + TikWM" : "") + " · " + p.caption,
      views: p.views,
      likes: p.likes,
      comments: p.comments,
      shares: p.shares,
      saves: p.saves,
      seconds: p.seconds,
      sku: p.sku,
      format: p.photo ? "图文" : p.detail ? "视频" : "",
      traffic: p.ad ? "广告标记" : "未知",
    };
    if (!match) a.posts.push(data);
    else
      Object.assign(match, {
        ...data,
        id: match.id,
        sku: p.sku || match.sku,
        traffic: p.ad ? "广告标记" : match.traffic,
      });
  }
  const hints = [
    ["top", result.top, "公开观察", "本轮最高播放"],
    ["low", result.low, "公开观察", "本轮低位对照"],
    ["share", result.shareLeader, "公开观察", "本轮最高分享密度"],
  ];
  for (const [key, p, kind, topic] of hints)
    if (p) {
      const e = {
        id: "atlas-" + key,
        date,
        kind,
        topic,
        note: "播放 " + fmt(p.views) + "。" + p.caption,
        url: videoUrl(cap, p),
      };
      a.evidence = [e, ...a.evidence.filter((x) => x.id !== e.id)];
    }
  for (const [id, cond, type, path, url, sku] of [
    [
      "bio",
      cap.link,
      result.path === "社交平台" ? "社交引流" : "待核实",
      "主页 → " + result.route,
      cap.link,
      "",
    ],
    [
      "shop",
      cap.samples.some((x) => x.sku),
      "TikTok Shop",
      "作品 → 商品卡索引",
      cap.samples.find((x) => x.sku)
        ? videoUrl(
            cap,
            cap.samples.find((x) => x.sku),
          )
        : "",
      cap.samples.find((x) => x.sku)?.sku,
    ],
  ]) {
    if (
      !cond ||
      a.routes.some(
        (r) =>
          (r.type === type && type === "TikTok Shop") ||
          r.url === url ||
          r.id === "atlas-" + id,
      )
    )
      continue;
    a.routes.push({
      id: "atlas-" + id,
      type,
      path,
      url,
      status: "文案线索",
      sku,
      date,
      note: "公开字段线索，未验证实际落地与成交。",
    });
  }
  const out = {
    ...db,
    accounts: [a, ...db.accounts.filter((x) => x.id !== a.id)],
  };
  return Workspace.parse(out);
}
