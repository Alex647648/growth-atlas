import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { Store } from "../server/store.js";
import { buildServer } from "../server/start.js";
test("local capture, local write, repeat, transfer, share and access checks", async ({
  page,
  request,
}) => {
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), "atlas-ci-")));
  const stub = async () => ({
    handle: "sample",
    uid: "12345",
    url: "https://www.tiktok.com/@sample",
    name: "Example",
    link: "",
    bio: "Profile",
    origin: "Synthetic",
    stamp: new Date().toISOString(),
    warnings: [],
    samples: [
      {
        id: "1234567890123456789",
        caption: "Test #diy",
        published: "",
        region: "",
        ad: false,
        photo: false,
        detail: false,
        views: 856,
        sku: "",
      },
    ],
  });
  const port = 46201;
  const service = buildServer(store, port, stub);
  await new Promise((resolve) => service.listen(port, "127.0.0.1", resolve));
  try {
    const base = "http://127.0.0.1:" + port;
    expect((await request.get(base + "/api/workspace")).status()).toBe(403);
    expect(
      (
        await request.get(base + "/", {
          headers: { origin: "https://example.org" },
        })
      ).status(),
    ).toBe(403);
    await page.goto(base + "/");
    await page
      .getByLabel("TikTok 账号链接")
      .fill("https://www.tiktok.com/@sample");
    await page.getByText("采集并分析", { exact: true }).click();
    await expect(page.getByText("自动研究报告", { exact: true })).toBeVisible();
    await page.getByText("重新采集", { exact: true }).click();
    await expect.poll(() => store.state.db.accounts[0]?.scans.length).toBe(2);
    await expect(page.getByText("自动研究报告", { exact: true })).toBeVisible();
    await page.getByText("建立对照实验").click();
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect.poll(() => store.state.db.tests.length).toBe(1);
    await page.getByText("分享摘要", { exact: true }).click();
    const share = await page.getByLabel("分享链接").inputValue();
    expect(share).toMatch(
      /^https:\/\/alex647648.github.io\/growth-atlas\/#share=/,
    );
    await page.goto(base + "/" + new URL(share).hash);
    await expect(page.locator(".preview")).toContainText("公开选样 1 条");
    expect(store.state.db.accounts.length).toBe(1);
  } finally {
    service.closeAllConnections();
    service.close();
  }
});
