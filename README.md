# Growth Atlas 2.0 · 增长研究台

[打开在线工作台](https://alex647648.github.io/growth-atlas/) · [研究方法与数据字典](METHOD.md) · [JSON Schema](workspace.schema.json)

用同一套记录连接账号证据、作品表现、平台路径、经营结果与跨行业实验。中文界面，支持手机和桌面。公开版内置虚构账号，浏览器本地存储，无需登录。真实研究在本机服务完成，可自动同步到独立的 GitHub 私有仓库。

## 链接采集与跨设备同步

已有配置的 Mac 双击「启动增长研究台.command」，或执行 `npm start`。打开 [本机工作区](http://127.0.0.1:46197/)，粘贴 TikTok 主页、vm / vt 分享短链或带账号的作品链接，点「采集并分析」。任务在本机进程中执行。关掉浏览器仍可完成，停止服务后不再采集或同步。

新设备使用 Node.js 22.12+ 或 24，并安装 GitHub CLI。先用 `gh auth login` 登录拥有该私有仓库写权限的账号，再于全新目录执行以下步骤。OWNER/PRIVATE_REPO 替换为已有的专用私有数据仓库，首次使用时请确保仓库已有初始提交。不要把令牌写入 URL、源码或表单。

```sh
git clone https://github.com/Alex647648/growth-atlas.git
cd growth-atlas
npm ci
npm run connect -- OWNER/PRIVATE_REPO
npm start
```

- **采集范围**。首先验证 HTTPS 域名、账号标识与跳转。读取 [TikTok 创作者公开嵌入页](https://developers.tiktok.com/doc/embed-creator-profiles/) 的选样，通常至多 10 条。指定作品可额外复查。向 TikWM 查询公开主页及单帖元数据，详情不可用时保留可读的主页值。若无可确认作品则保留旧档，报告失败。不会绕过验证码或登录。公开来源和页面结构可能变化。
- **自动分析**。分析标签、发布时段、片长、头部依赖、去最高后表现、互动密度、商品卡对照、外链、作品存续期、重复观察与跨类实验。结果由可检查的统计和规则生成，未做视频逐帧、音频或后台分析。属于参考样本的作品不混入早期和近期两组。
- **归档**。private/archive/ 按稳定账号编号和 UTC 时刻保存规范化 JSON 与 Markdown。私有工作区 private/workspace.json 包含完整业务数据和每账号最近 12 批采集记录。旧版的 private/atlas.json 仅首次初始化时读取。原浏览器中未导出的改动需先导出，核对后再恢复 JSON。
- **同步**。本机保存后自动推送，启动时和运行中约每 2 分钟检查版本。私有仓库中 atlas.json.gz 是工作区的压缩 JSON，版本由 Git 提交保留。可在空目录执行 connect 恢复。原始本机 Markdown 文件不单独上传，恢复后可重新导出。断网重试，双方有未同步修改时暂停覆盖，先备份，再在数据中心选择恢复云端，手工合并差异。请勿把私有仓库改为公开。当前单工作区未压缩限制为 13 MB。同步使用 [GitHub 文件 API](https://docs.github.com/en/rest/repos/contents)，只在本机调用 gh。
- **分享**。点「分享摘要」预览可见数据。只读快照通过公开 Pages 链接打开，无需访问本机或仓库，后续更新需重新复制链接。URL 不会自动包含原始作品、完整笔记或金额。压缩不是加密，不可撤回。完整工作区不要对外分享。

## 跑通第一次研究

1. **数据中心** 先查看模拟样本。开始正式工作时，在备份后新建空白工作区，或导入已保存的工作区 JSON。
2. **新增账号** 填写账号唯一标识、平台、市场与主页。在详情页点「复制深研任务」获得针对当前缺口的调研说明。可以交给研究人员或具备浏览能力的工具，回收单账号 JSON。
3. **内容拆解** 逐条录入或按 CSV 模板采样。保留原帖、观察窗口、首屏、演示、评论、商品 ID 与反例。对照相同观察期，检查去掉头部后能否复现。
4. **平台对接** 每条实际路径各存一条记录，逐跳确认到达情况。允许的站外活动可复制带 UTM 的链接。站内商品使用平台商品 ID。
5. **变现漏斗** 可直接录入，或在数据中心下载该账号的经营模板，将授权报表映射为各活动汇总并导入。结果按路径、币种与周期单独计算。
6. **跨类迁移** 记录原动作、改写、边界、分镜和条件评分。点「转为实验」，在实验看板里推进、回填和复盘。
7. **归档和分享** 从账号详情导出 Markdown 和 CSV。分享前预览，选公开应用或单账号只读摘要。完整 JSON 用于恢复。

## 数据边界

- 静态 Pages 和单文件版不运行本机采集器。服务版只监听回环地址，适合可信任的单用户设备。对外仅共享摘要。平台对接提供路径核验、追踪参数与汇总文件接口，未登录店铺。
- 静态演示和单文件版本使用 localStorage。浏览器、站点和离线文件之间不会自动同步，多人同时编辑不合并。清站点数据、更换文件路径或隐私窗口退出都可能导致记录不可见。请定期将 JSON 备份到受控位置。单文件导入上限 5 MB，浏览器配额可能更小。
- 只读链接将预览字段压缩放入 URL 片段，默认不包含研究笔记、商品编号、原帖、订单和成本。任何持链人都可读取、修改或转发，链接没有加密、认证、撤销或到期功能。不要填写客户信息、密钥或未公开商业内容。
- 私有工作区文件放在 private/ 下。不要把包含内置工作区的 HTML 当公开演示上传。线上只发布 docs/。

## 开发与发布

使用 Node.js 22.12+ 或 24，项目已包含锁文件。

```sh
npm ci
npm run dev
npm test
npm run schema
npm run build
node scripts/verify.mjs
npx playwright install chromium
npm run e2e
```

已有 Chrome 可用 `CHROME_CHANNEL=chrome npm run e2e`。指定 `ATLAS_URL` 可对真实站点的模拟工作区验收。Playwright 使用独立上下文。

- `src/model.js` 管理 Zod 校验、指标公式和分享字段。结构变更后重建 schema。
- `src/data.js` 负责 CSV、Markdown、深研任务。`src/demo.js` 仅生成虚构数据。
- `src/Overview.jsx`、`Research.jsx`、`Insights.jsx`、`Business.jsx` 分别承载统计、档案、分组对照和经营实验。
- `npm run build` 把 JS 与 CSS 内联到 docs/index.html。GitHub Pages 从 main 的 /docs 发布。分叉部署时修改 src/main.jsx 中离线分享用的 site 地址及相应测试。
- 自用离线版在构建后运行 `node scripts/verify.mjs private/atlas.json` 和 `node scripts/pack.mjs private/atlas.json`，输出 private/Atlas.html。已有同路径浏览器缓存优先，请在数据中心备份后按需恢复内置档案。

## 使用限制

公开数据只说明其采集时可见的事实。样本不同龄、作品隐藏、索引延迟、投放未知都会影响判断。研究进度衡量证据完备度，迁移分数用于排序实验。两者都不能预测销量。
