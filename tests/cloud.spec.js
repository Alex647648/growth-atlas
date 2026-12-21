import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
const stamp = "2026-01-01T01:02:03Z";
const clips = [13, 48000, null, 120].map((views, i) => ({
  id: String(100000000001 + i),
  caption: "样本 " + (i + 1),
  views,
  likes: i,
  shares: i,
  featured: i < 3,
  sku: i === 1 ? "12345" : "",
}));
const profile = {
  uid: "8",
  name: "样例账号",
  handle: "demo.account",
  niche: "美妆",
  followers: 137100,
  likes: null,
  following: 0,
  stamp,
  link: "https://example.org/" + "link".repeat(35),
  bio: "示例简介".repeat(60),
  total: 4,
  published: 27,
  thumbs: clips.slice(0, 3),
};
const board = {
  owner: true,
  health: {
    8: {
      prev: {
        followers: 123,
        likes: 1,
        views: 321,
        matched: 3,
        added: 2,
        since: stamp,
      },
      windows: { 1: null },
      trend: [
        [stamp, 136977],
        ["2026-01-02T00:00:00Z", 137100],
      ],
      alerts: ["主页外链变化"],
      details: 2,
      covers: 4,
    },
  },
  stamp,
  cards: [
    profile,
    {
      ...profile,
      uid: "9",
      handle: "second",
      name: "Another creator",
      niche: "数码",
      followers: 320000,
    },
  ],
};
const entry = {
  uid: "8",
  clips,
  itemsStamp: stamp,
  report: {
    n: 3,
    mid: 24006.5,
    trim: 13,
    top: 0.999,
    source: "测试选样",
    sections: [["起号", "测试说明"]],
  },
  privateReview: {
    notes: [["内部", "私有记录"]],
    captures: [{ stamp, sections: [["历史", "旧报告"]] }],
    routes: [],
    evidence: [],
  },
};
const failures = [];
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => failures.push(e.message));
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.host !== "ui.test")
      return route.fulfill({ body: "", contentType: "text/html" });
    const path = url.pathname;
    if (path.startsWith("/api/")) {
      const action = path.slice(5);
      const body = route.request().postDataJSON();
      const data = {
        board,
        account: entry,
        "studio/status": {
          automatic: true,
          dirty: true,
          message: "GitHub 待备份",
        },
        check: { ok: true },
        play: {},
        grants: { list: [] },
        grant: { ticket: "a".repeat(64), expires: Date.now() + 60000 },
        collect: {
          handle: profile.handle,
          count: 3,
          added: 0,
          total: 4,
          updated: true,
        },
      };
      if (action === "collect" && body.link.startsWith("https://invalid."))
        return route.fulfill({ status: 400, json: { error: "请核对链接" } });
      if (!data[action]) throw Error(action);
      return route.fulfill({ json: data[action] });
    }
    const f = path === "/" ? "index.html" : path.slice(1);
    if (!["index.html", "app.css", "app.js"].includes(f))
      return route.fulfill({ status: 404, body: "" });
    return route.fulfill({
      body: await readFile("online/worker/" + f),
      contentType: f.endsWith(".html")
        ? "text/html; charset=utf-8"
        : f.endsWith(".css")
          ? "text/css"
          : "text/javascript; charset=utf-8",
    });
  });
  await page.goto("https://ui.test/");
  await expect(page.locator(".card")).toHaveCount(2);
});
test.afterEach(() => expect(failures.splice(0)).toEqual([]));
async function checkWidth(page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    await page.evaluate(
      () =>
        !document.querySelector("dialog[open]") ||
        document.querySelector("dialog").scrollWidth <=
          document.querySelector("dialog").clientWidth + 1,
    ),
  ).toBe(true);
}
test("profile controls, filters, share scope and cover selection", async ({
  page: p,
}) => {
  await p.selectOption("#order", "followers");
  await expect(p.locator(".profileTop").first()).toContainText("@second");
  await p.selectOption("#kind", "美妆");
  await expect(p.locator(".numbers")).toContainText("0关注13.71万粉丝—获赞");
  await p.fill("#search", "nothing");
  await p.locator(".empty button").click();
  await p.fill("#search", "@demo.account");
  await p.locator(".bio").click();
  await expect(p.locator("dialog p")).toHaveText(profile.bio);
  await p.keyboard.press("Escape");
  await expect(p.locator(".cardActions a")).toHaveAttribute(
    "href",
    "https://www.tiktok.com/@demo.account",
  );
  await p.click("[data-act=quickShare]");
  await p.selectOption("#days", "14");
  await p.selectOption("#sync", "fixed");
  await p.selectOption("#scopeShare", "report");
  await p.fill("#mail", "viewer@example.org");
  const request = p.waitForRequest("**/api/grant");
  await p.click("#invite button");
  expect((await request).postDataJSON()).toMatchObject({
    uid: "8",
    live: false,
    report: true,
    days: 14,
  });
  await p.click("[data-act=copy]");
  await expect(p.locator("[data-act=copy]")).toHaveText(
    /已复制|请复制选中内容/,
  );
  await p.click("[data-act=close]");
  await p.locator(".strip button").nth(1).click();
  await expect(p.locator("dialog .info p")).toHaveText("样本 2");
  await p.click("[data-act=next]");
  await expect(p.locator("dialog .info p")).toHaveText("样本 3");
  await p.click("[data-act=prev]");
  await p.click("[data-act=official]");
  await expect(p.locator("iframe")).toHaveAttribute("src", /100000000002/);
  await p.keyboard.press("Escape");
  await p.click(".foot button");
  await expect(p.locator(".grid button")).toHaveCount(4);
  await p.click(".breadcrumb button");
  await p.click(".cardActions button");
  await expect(p.locator(".note")).toContainText("测试说明");
  await p.click(".breadcrumb button");
  await expect(p.locator("#search")).toHaveValue("@demo.account");
  await p.click("[data-act=manage]");
  await p.click(".permissions button");
  await expect(p.locator(".card")).toHaveCount(1);
});
test("mobile, tablet and desktop controls, account actions and print", async ({
  page: p,
}) => {
  for (const width of [320, 390, 720, 768, 1024, 1440, 1680]) {
    await p.setViewportSize({ width, height: 844 });
    await checkWidth(p);
  }
  await p.setViewportSize({ width: 320, height: 700 });
  await p.locator(".profileTop").first().click();
  await p.waitForSelector(".grid button");
  await checkWidth(p);
  await p.click("[data-act=zoom]");
  await p.click("dialog [data-act=close]");
  await p.selectOption("#scope", "product");
  await expect(p.locator(".grid button")).toHaveCount(1);
  await p.selectOption("#scope", "archive");
  await expect(p.locator(".grid button")).toContainText("样本 4");
  await p.selectOption("#scope", "all");
  await p.selectOption("#sort", "likes");
  await expect(p.locator(".grid button").first()).toContainText("样本 4");
  await p.locator(".grid button").nth(1).click();
  await p.waitForSelector(".watch");
  await checkWidth(p);
  await p.keyboard.press("Escape");
  await p.click("[data-v=notes]");
  await p.click("summary");
  await expect(p.locator("details .notes")).toContainText("旧报告");
  await p.click("[data-v=report]");
  await checkWidth(p);
  await p.evaluate(() => {
    window.print = () => {
      document.body.dataset.printed = "yes";
    };
  });
  await p.click("[data-act=print]");
  await expect(p.locator("body")).toHaveAttribute("data-printed", "yes");
  await p.click("[data-act=share]");
  await checkWidth(p);
  await p.keyboard.press("Escape");
  await p.click("[data-act=refresh]");
  await expect(p.locator("#progress")).toContainText("已更新");
  await p.click(".breadcrumb button");
  await p.fill("#link", "https://invalid.test/");
  await p.click("#collect button");
  await expect(p.locator("#progress")).toHaveText("请核对链接");
  await p.fill("#link", "https://www.tiktok.com/@demo.account");
  await p.click("#collect button");
  await expect(p.locator(".note")).toContainText("测试说明");
});
test("monitor works on small screens and pasted TikTok text starts just one capture", async ({
  page: p,
}) => {
  await p.getByRole("link", { name: "增长监控" }).click();
  await expect(p.locator(".watchRow")).toHaveCount(2);
  for (const width of [320, 390, 768, 1024, 1440]) {
    await p.setViewportSize({ width, height: 840 });
    await checkWidth(p);
  }
  await p.selectOption("#scopeFilter", "alerts");
  await expect(p.locator(".watchRow")).toHaveCount(1);
  await expect(p.locator(".watchRow")).toContainText("+321");
  await p.selectOption("#horizon", "1");
  await expect(p.locator(".watchRow")).toContainText("暂无基线");
  await p.fill("#watchFind", "nothing");
  await expect(p.locator("#watchList")).toContainText("当前筛选没有账号");
  await p.fill("#watchFind", "demo");
  await p.getByRole("link", { name: "查看报告" }).click();
  await expect(p.locator(".note")).toContainText("测试说明");
  await p.click(".breadcrumb button");
  const requests = [];
  p.on("request", (r) => {
    if (r.url().endsWith("/api/collect")) requests.push(r.postDataJSON().link);
  });
  await p.locator("#link").evaluate((el) => {
    const dt = new DataTransfer();
    dt.setData("text/plain", "分享 https://vm.tiktok.com/example9/ 查看");
    el.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData: dt,
        cancelable: true,
        bubbles: true,
      }),
    );
  });
  await expect(p.locator(".note")).toContainText("测试说明");
  expect(requests).toEqual(["https://vm.tiktok.com/example9/"]);
});
