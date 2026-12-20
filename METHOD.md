# 研究方法与数据字典

## 先定义决策，再找证据

一次只回答一个决策，例如「这套先露局部再揭晓的开场，换成折叠灯后能增加商品访问吗」。每条判断保留来源、采集日期、适用市场及反证。区分公开事实、第三方索引、授权经营报表和待验证假设。

| 层次 | 最少核查 | 停止外推的条件 |
| --- | --- | --- |
| 账号 | 唯一标识、主页、语言、市场线索、历史快照、首次可见主题 | 旧帖不可见时不判定首次发布或真实起号天数 |
| 样本 | 早期、近期、置顶、对照分离。同一账号同一帖子同一窗口只计一次 | 只有热门样本时不推日常水平 |
| 内容 | 开头 2 秒、镜头、声音、人物、动作、证明、承诺、异议、指引 | 未看视频只写标题和封面能证明的内容 |
| 流量 | 时点、发布频次、标题意图、系列、达人与商业标记，记录缺口 | 广告标记不能推出投放成本、自然占比或因果 |
| 交易 | 每一跳、设备、站点、SKU、变体、价格、运费、支付入口和售后 | 看见结账不等于有订单，核准佣金与 GMV 分列 |
| 延展 | 拆动作，逐一改写受众、场景、证据、购买入口和成本 | 版权、履约、功效证明或当地限制无法满足时暂停 |
| 实验 | 回收同一观察期的 A/B，保留负面结果 | 不以单条爆款代替复现，不混算不同币种和归因窗 |

## 数据关系

工作区版本号为 1。导入完整 JSON 时核验引用与唯一性，失败不写入。单账号 JSON 是 accounts 的一个元素，替换旧记录前应保留稳定 ID。所有长编号均为文本，空数值用 null。字段约束及枚举见 [机器可读结构](workspace.schema.json)。

| 实体 | 关键关系 | 主要字段 |
| --- | --- | --- |
| accounts | 主键 id，平台和 handle 联合去重 | name、platform、handle、area、niche、zone、date、url、followers |
| history / notes | 属于一个账号 | 历史日期、粉丝、来源。定位、起号、内容、流量、成交、留存、反证与下一步 |
| posts | 账号下的作品观测，同链接可有多个不同窗口 | id、url、group、window、at、checked、source、format、traffic、pattern、hook、proof、cta、sku、seconds、views、likes、comments、shares、saves |
| evidence | 可通过 post 关联某次作品观测 | kind、topic、date、url、note。反例也单独登记 |
| routes | 每账号可有多条，第一条为总览主路径 | type、path、status、date、url、sku、events、note |
| flows | account + route 指向实际渠道。每行独立核算 | start、end、campaign、sku、model、currency、source 及下表事件、金额 |
| transfers | account 指向来源账号 | target、keep、change、risk、scores、script |
| tests | account 指向来源账号，transfer 可选 | goal、control、variant、measure、threshold、direction、owner、date、status、a、b、sample、decision |

## 批量对接

早期按旧到新，近期按新到旧。CSV 采用 UTF-8，含逗号的字段用双引号包围，内容较长的编号必须以文本导入表格软件。重复链接按观察窗口校验。发布时刻 at 使用账号时区，采集日 checked 使用 YYYY-MM-DD。不同窗口的同帖使用不同观测 id。置顶和定向样本不混入增长对比。

| 来源 | 映射到经营 CSV | 核查 |
| --- | --- | --- |
| 内容后台 | views 播放、clicks 点击 | 区分广告、自然和总量。标识写在 source |
| 商品、网站或线索报表 | visits 到达、cart 加购或留资、checkout 发起结账 | 保持同一活动和口径，记录跳转流失 |
| 交易与售后 | orders 支付、approved 结算、repeat 复购订单、gmv 支付总额、refund 退款 | 导入前按渠道订单去重，使用相同订单批次。不要导入个人订单明细 |
| 联盟与服务 | revenue 已结佣金或服务费 | 只记实际核准收入，未结算留空 |
| 成本 | cogs 货品、delivery 履约、fees 平台与佣金费用、ads 广告、other 内容及其他成本 | 已在净结算扣除的费用不得再扣，确认无成本才填 0 |

route 使用模板内的路径 id。campaign 填活动或素材编号，source 填报表及归因规则，currency 采用三位大写币种。model 允许「自营」和「佣金 / 服务」。站外按 source、medium、campaign、content 对应渠道、媒介、活动与素材，动态主页按改链时段归因。站内按视频与商品编号匹配卖家明细。不要直接合计多个平台认领的同一订单。[Google Analytics URL 参数](https://support.google.com/analytics/answer/10917952) · [Shopify 与 TikTok 渠道设置](https://help.shopify.com/en/manual/online-sales-channels/social-commerce/tiktok/setup)

## 统计与实验

- 总览中位数取所有符合窗口的近期有效观测。折线按各组样本序位从旧到新取跨账号中位数，每点的账号数可不同。横轴不是时间轴。缺值不补零。头部占比等于最高播放除以样本总播放，去最高只去掉一条。
- 千播互动等于有对应互动与播放记录的互动总数除以匹配播放总数再乘 1000。组间比较使用同组别、同窗口其余有标签样本作为参考。每组至少 3 条仅用于生成研究建议。
- 七项检查包括早期与近期各 16 条累计观测、首屏和证明、流量与频次、落地、反例、复制边界与实验。缺项不会伪造评分。
- 自营净收入为支付额减退款，佣金模式取已结收入。贡献利润为净收入减五类成本。支付转化率为支付订单除以到达，每单广告费为广告额除以支付订单。分母为零或缺项返回空。支付额除以广告费只表示输入范围内的比率，未区分广告归因时不能解释为广告增量。
- 迁移评估对需求、视觉、商品利益、路径、成本分别给 0–4 分。总分为五项和乘 5。任一项为零先补条件，其余按 75、50 分档排序。这是可调整的工作假设。
- 第 1–2 天核验一个商品与一条可用路径。第 3–8 天拍三组配对，只换开头，轮换时段。第 9–11 天复拍第二款。第 12–14 天统一复查 72h 主指标和利润，补记退款及待结算项。改善量为 (B−A)/A，降低型指标反向。A 为零时不判定。门槛不构成统计显著性检验。
