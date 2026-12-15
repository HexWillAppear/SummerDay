import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const base = process.argv[2] || "http://127.0.0.1:4288/";
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  const errors = [];
  p.setDefaultTimeout(9000);
  p.on("pageerror", (e) => errors.push(e.message));
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await p.goto(base);
  await p.locator(".hero").waitFor();
  await p
    .getByText("用于订阅播客类型视频并自动总结推送", { exact: true })
    .waitFor();
  await click("体验示例动态");
  await p.locator("article").first().waitFor();
  assert.equal(await p.locator("article").count(), 4);
  const first = p.locator("article").first();
  await first.scrollIntoViewIfNeeded();
  const read = first.getByRole("button", { name: "已读", exact: true });
  await read.waitFor();
  assert.equal(
    await p
      .locator("article")
      .last()
      .getByRole("button", { name: "标为已读", exact: true })
      .count(),
    1,
  );
  await read.click();
  await first.getByRole("button", { name: "标为已读", exact: true }).waitFor();
  await click("收藏");
  await click("深度精读");
  await p.getByText("深度解读", { exact: true }).waitFor();
  await p.getByText("后续观察", { exact: true }).waitFor();
  await p.getByText("章节速览").waitFor();
  await p.keyboard.press("Escape");
  await first.getByRole("button", { name: "标为已读", exact: true }).waitFor();
  await p.keyboard.press("Control+k");
  await p.keyboard.type("xyz-no-match");
  await p.locator(".nothing").waitFor();
  await p.getByRole("textbox").fill("绿地");
  await p.locator("article").first().waitFor();
  assert.equal(await p.locator("article").count(), 1);
  await click("清除筛选");
  await p.locator(".filters button").last().click();
  assert.equal(await p.locator("article").count(), 1);
  await click("退出预览");
  await p.getByText("批量导入").click();
  await p.locator("textarea").fill("123\nhttps://space.bilibili.com/123\n456");
  await click("添加 2 条订阅");
  await click("管理订阅");
  const [download] = await Promise.all([
    p.waitForEvent("download"),
    click("导出 OPML"),
  ]);
  const path = await download.path();
  await p.getByRole("button", { name: "删除订阅" }).first().click();
  await click("保存更改");
  await p.getByText("管理订阅").click();
  await p.locator(".tabs button").nth(1).click();
  await p.locator("input[type=file]").setInputFiles(path);
  await click("确认添加");
  await p.reload();
  await p.getByText("管理订阅").click();
  assert.equal(await p.locator(".manageList .compactSource").count(), 2);
  await click("关闭");
  await click("深色模式");
  await p.reload();
  await p.getByRole("button", { name: "浅色模式" }).waitFor();
  await click("体验示例动态");
  for (const width of [320, 375, 390, 600, 768, 1024, 1420]) {
    await p.setViewportSize({ width, height: 900 });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      "overflow at " + width,
    );
  }
  await p.setViewportSize({ width: 375, height: 810 });
  await click("打开筛选");
  await p.locator("dialog .filters button").nth(2).click();
  assert.equal(await p.locator("article").count(), 2);
  assert.deepEqual(errors, []);
  console.log(
    "Passed empty state, demo, read-on-exposure, manual unread, analysis, search, favorites, import/export, theme and responsive layout",
  );
} finally {
  await browser.close();
}
