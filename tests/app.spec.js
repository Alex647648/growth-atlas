import { test, expect } from "@playwright/test";
import { pathToFileURL } from "node:url";
import path from "node:path";
const target =
  process.env.ATLAS_URL || pathToFileURL(path.resolve("docs/index.html")).href;
const errors = [];
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(target);
  await expect(page.locator("h1")).toHaveText("研究总览");
});
test.afterEach(() => expect(errors.splice(0)).toEqual([]));
const button = (page, name) => page.getByRole("button", { name, exact: true });
const nav = (page, name) =>
  page.locator("nav button").filter({ hasText: name }).click();
test("desktop screens and responsive navigation", async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 920 });
    for (const name of [
      "账号库",
      "内容拆解",
      "增长对比",
      "平台对接",
      "变现漏斗",
      "跨类迁移",
      "实验看板",
      "数据中心",
      "研究指南",
      "研究总览",
    ]) {
      if (width < 900) await button(page, "导航菜单").click();
      await nav(page, name);
      await expect(page.locator("h1")).toHaveText(name);
      expect(
        await page.evaluate(() => document.body.scrollWidth <= innerWidth),
        name + " " + width,
      ).toBeTruthy();
    }
  }
});
test("account creation, post capture, persistence and read-only sharing", async ({
  page,
  context,
}) => {
  await button(page, "新增账号").click();
  await page.getByLabel("账号名称").fill("AtlasTester");
  await page.getByLabel(/账号唯一标识/).fill("atlas-test");
  await button(page, "保存").click();
  await button(page, "原帖样本").click();
  await button(page, "录入作品").click();
  await page.getByLabel("播放", { exact: true }).fill("6789");
  await button(page, "保存").click();
  await expect(page.locator("main")).toContainText("6,789");
  await page.reload();
  await page.locator(".who").first().click();
  await button(page, "分享摘要").click();
  await page.getByLabel("可选公开结论").fill("已选摘要");
  let url = await page.getByLabel("分享链接").inputValue();
  const next = await context.newPage();
  if (target.startsWith("file:")) {
    expect(url).toMatch(
      /^https:\/\/alex647648.github.io\/growth-atlas\/#share=/,
    );
    url = target + new URL(url).hash;
  }
  await next.goto(url);
  await expect(next.locator(".preview")).toContainText("已选摘要");
  await expect(next.locator("aside")).toHaveCount(0);
});
test("commerce path to profit and transfer to test", async ({ page }) => {
  await nav(page, "平台对接");
  await button(page, "录入经营数据").click();
  await page.getByLabel(/活动 \/ 素材编号/).fill("DecemberA");
  await page.getByLabel(/来源与归因窗口/).fill("店铺 7d");
  for (const k of [
    "退款金额",
    "商品成本",
    "履约成本",
    "平台及佣金费用",
    "广告花费",
    "内容及其他成本",
  ])
    await page.getByLabel(k, { exact: true }).fill("10");
  await page.getByLabel("支付总额").fill("1000");
  await button(page, "保存").click();
  await nav(page, "变现漏斗");
  await expect(page.locator(".kpis")).toContainText("940");
  await nav(page, "跨类迁移");
  await button(page, "转为实验").first().click();
  await page.getByLabel("实验假设").fill("首屏测试");
  await button(page, "保存").click();
  await nav(page, "实验看板");
  await expect(page.locator(".board")).toContainText("首屏测试");
});
