import { Workspace, types, phases } from "./model.js";
const rows = [
  [
    "Mori Studio",
    "家居好物",
    "美国",
    286000,
    0,
    "先拍乱桌，再展示折叠收纳",
    "一镜到底展示桌面恢复可用",
    "用结果前置替代产品空镜",
    "厨房收纳",
  ],
  [
    "Lumi Nails",
    "美妆个护",
    "美国",
    158000,
    1,
    "双手入画，转腕让甲片反光",
    "包装、上手、色号按同一顺序展示",
    "每个色号停留一秒",
    "饰品配搭",
  ],
  [
    "Paw Parade",
    "宠物用品",
    "英国",
    425000,
    0,
    "仅露出毛绒耳朵",
    "不同动物轮流从相同袋子里出现",
    "用局部特征制造悬念",
    "礼品玩具",
  ],
  [
    "Tech Daily",
    "数码科技",
    "美国",
    93200,
    2,
    "桌面上同时出现三根缠绕的线",
    "同一位置展示接入后的设备状态",
    "把线材数量变成可见对比",
    "旅行收纳",
  ],
  [
    "Field Notes",
    "户外运动",
    "德国",
    214000,
    3,
    "一条背带扣不上",
    "在同一景别完成拆装",
    "让用户看到可验证的结果",
    "家用工具",
  ],
  [
    "Bloom Lab",
    "美妆个护",
    "英国",
    76800,
    1,
    "冷暖两侧光线照同一产品",
    "不加滤镜展示颜色变化",
    "正面回应色差顾虑",
    "服饰穿搭",
  ],
  [
    "Room Edit",
    "家居好物",
    "美国",
    129000,
    0,
    "先给一秒成品全景",
    "逐层揭开搭配过程",
    "按摆放顺序列出同款",
    "露营装备",
  ],
  [
    "Pocket Kit",
    "数码科技",
    "德国",
    55200,
    4,
    "一个小包能装下多少件？",
    "边装边计数，拉上拉链",
    "用容量问题引出规格咨询",
    "办公文具",
  ],
];
const date = "2026-12-19";
export function demo() {
  const accounts = rows.map(
    ([name, niche, area, followers, k, hook, proof, mechanism, target], i) => {
      const id = "demo" + i;
      const posts = ["早期", "近期"].flatMap((group, g) =>
        Array.from({ length: 16 }, (_, j) => {
          let pos = g ? 15 - j : j;
          let wave = (
            g
              ? [
                  24, 32, 29, 42, 39, 56, 51, 46, 65, 71, 60, 76, 88, 79, 84,
                  102,
                ]
              : [12, 20, 16, 25, 19, 28, 36, 31, 42, 35, 29, 41, 45, 38, 53, 49]
          )[pos];
          const views =
            Math.round(
              wave * (1400 + i * 420) * (1 + 0.19 * Math.sin(pos * 3 + i * 19)),
            ) * (pos === i + 4 && i % 3 === 1 ? 12 : 1);
          return {
            id: id + g + j,
            group,
            views,
            at:
              "2026-" +
              (g ? "12" : "06") +
              "-" +
              String(2 + pos).padStart(2, "0"),
            seconds: 8 + ((i + j) % 9),
            shares: Math.round(views * 0.008 * (1 + (j % 4))),
            saves: Math.round(views * 0.012),
            sku: k === 1 && j % 3 === 0 ? "SKU-0" + j : "",
            format: "视频",
            pattern: j % 3 === 0 ? "场景演示" : "成品先行",
            hook: j % 3 === 0 ? hook : "先展示成品",
            proof,
            cta: "查看对应款式",
            source: "模拟样本",
          };
        }),
      );
      const path = [
        "主页 → 系列页 → 商品详情 → 结账",
        "视频 → 商品卡 → 店内支付",
        "主页 → 联盟活动 → 商户",
        "主页 → 社交专页",
        "评论 → 咨询 → 报价",
      ][k];
      return {
        id,
        name,
        niche,
        area,
        followers,
        platform: i === 5 ? "Instagram" : i === 7 ? "YouTube" : "TikTok",
        handle: name.toLowerCase().replace(" ", "."),
        date,
        posts,
        notes: {
          hook,
          proof,
          mechanism,
          start: "先锁定一个日常任务，以固定景别拍摄三个不同款式",
          cadence: "单条约 8–16 秒，每日一条，按使用场景连载",
          offer: niche + "系列，减少选错规格的顾虑",
          audience: "需要快速比较款式的" + niche + "买家",
          traffic: "标题突出具体用途。流量来源待查后台。",
          cta: path,
          limit: "需要实物、稳定光线与有库存的同款，注意观察期不同",
          next: "固定价格、时长与结尾，仅替换前两秒，比较 72 小时点击率",
        },
        routes: [
          {
            id: "r" + i,
            type: types[k],
            date,
            path,
            status: i < 2 ? "订单已核" : i === 3 ? "文案线索" : "落地已核",
            note: "演示路径 · 仅用于学习记录方式",
            events: "按素材编号与款式对账",
          },
        ],
        evidence: [
          {
            id: "e" + i,
            date,
            kind: "公开观察",
            topic: "首屏观察",
            note: hook + "（模拟）",
          },
          ...(i < 4
            ? [
                {
                  id: "contra",
                  date,
                  kind: "反例",
                  topic: "同款低播放样本",
                  note: "开头相同但展示顺序不同，暂不能单独归因（模拟）",
                },
              ]
            : []),
        ],
      };
    },
  );
  const transfers = accounts
    .slice(0, 4)
    .map((a, i) => ({
      id: "tr" + i,
      account: a.id,
      target: rows[i][7],
      keep: a.notes.mechanism,
      change: "替换为" + rows[i][7] + "的日常使用场景",
      risk: "确认库存与实物效果，避免过度承诺",
      scores: [4, 4, 3, 3 - i, 3],
      script: "0–2 秒提出问题，2–8 秒实物展示，8–12 秒展示对应款式",
    }));
  return Workspace.parse({
    version: 1,
    mode: "demo",
    accounts,
    transfers,
    tests: transfers.map((x, i) => ({
      id: "t" + i,
      transfer: x.id,
      account: x.account,
      goal: x.target + " · " + x.keep,
      control: "成品正面开场",
      variant: x.keep,
      measure: "72h 商品点击率 (%)",
      threshold: 10,
      direction: "提高",
      owner: "研究组",
      date,
      status: phases[i],
      a: i > 1 ? 2.8 : null,
      b: i > 1 ? 3.4 : null,
      sample: "同一商品，三组配对发布",
      decision: i === 3 ? "再测第二款，观察净订单" : "待回收数据",
    })),
    flows: accounts
      .slice(0, 2)
      .map((a, i) => ({
        id: "f" + i,
        account: a.id,
        route: "r" + i,
        start: "2026-12-01",
        end: date,
        currency: "USD",
        campaign: i ? "冬季色号" : "折叠系列",
        source: "模拟店铺汇总",
        model: "自营",
        views: 180000 - i * 25000,
        clicks: 7500,
        visits: 6100,
        cart: 973,
        checkout: 480,
        orders: 325 - i * 50,
        approved: 278 - i * 50,
        repeat: 32,
        gmv: 15925 - i * 2200,
        refund: 1020,
        cogs: 5290,
        delivery: 1300,
        fees: 1030,
        ads: 2800,
        other: 400,
      })),
  });
}
