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

import { materialize } from "../server/profile.js";
test("gallery shows real local assets, restores a deep link and supports carousel navigation", async ({
  page,
  request,
}) => {
  const store = new Store(
    fs.mkdtempSync(path.join(os.tmpdir(), "atlas-wall-")),
  );
  const h = "sample",
    ids = ["1234567890123456789", "1234567890123456780"];
  const view = materialize({
    user: {
      id: "8888",
      uniqueId: h,
      signature: "Sample bio",
      nickname: "Sample author",
    },
    posts: ids.map((id, i) => ({
      id,
      playCount: 101 + i,
      desc: "Caption " + i,
    })),
  });
  store.saveProfile(view.data, store.state.rev);
  const dir = path.join(store.dir, "media", h);
  fs.mkdirSync(dir, { recursive: true });
  const thumb = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
    "base64",
  );
  for (const id of [...ids, "avatar"])
    fs.writeFileSync(path.join(dir, id + ".img"), thumb);
  const port = 46203,
    base = "http://127.0.0.1:" + port;
  const service = buildServer(store, port);
  await new Promise((r) => service.listen(port, "127.0.0.1", r));
  try {
    expect(
      (await request.get(base + "/media/sample/avatar/picture")).status(),
    ).toBe(403);
    await page.route("**/media/**/data", (r) =>
      r.fulfill({
        json: { photo: true, frames: 2, caption: "Gallery detail", views: 421 },
      }),
    );
    await page.route("**/media/**/movie", (r) => r.fulfill({ status: 404 }));
    await page.route("**/media/**/frame-*", (r) =>
      r.fulfill({ body: thumb, contentType: "image/png" }),
    );
    await page.route("https://www.tiktok.com/**", (r) => r.abort());
    await page.goto(base + "/#library");
    await expect(page.locator(".creator")).toContainText("Sample author");
    await page.locator(".creator").click();
    await expect(page).toHaveURL(base + "/#account=sample");
    await page.reload();
    await expect(page.locator(".creatorHead")).toContainText("Sample bio");
    await expect(page.locator(".gallery img")).toHaveCount(2);
    await expect
      .poll(() =>
        page
          .locator(".gallery img")
          .first()
          .evaluate((i) => i.naturalWidth),
      )
      .toBe(1);
    await expect
      .poll(() =>
        page.locator(".creatorHead img").evaluate((i) => i.naturalWidth),
      )
      .toBe(1);
    await page.getByLabel("预览作品 1", { exact: true }).click();
    await expect(page.locator(".clipInfo")).toContainText("Gallery detail");
    await page.getByLabel("下一条").click();
    await expect(page.getByText("打开原帖")).toHaveAttribute(
      "href",
      new RegExp(ids[1] + "$"),
    );
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog")).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 820 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
  } finally {
    service.closeAllConnections();
    service.close();
  }
});
