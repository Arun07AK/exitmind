import { expect, test } from "@playwright/test";
import type { GridInfo } from "../../src/server/contract.ts";

test("architectural changes: ranked alternatives, change plan in 2D and 3D, quantified gain", async ({ page, request }) => {
  test.setTimeout(120_000);
  const r = await request.get("/api/architect/report?venue=rinker-hall");
  expect(r.ok()).toBe(true);
  await page.goto("/optimise");
  await expect(page.getByTestId("architect")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("arch-numbers")).toContainText("Safe capacity", { timeout: 30_000 });
  await expect(page.getByTestId("arch-numbers")).toContainText("people");
  const rows = page.getByTestId("arch-alt");
  await expect(rows.first()).toBeVisible();
  expect(await rows.count()).toBeGreaterThan(3);
  await rows.nth(1).click();
  await expect(page.getByTestId("arch-selected")).toContainText("what to build");
  await expect(page.getByTestId("arch-plan")).toBeVisible();
  await expect(page.getByTestId("arch-3d")).toBeVisible();
  await page.getByRole("radio", { name: "Difference" }).click();
  await expect(page.getByTestId("arch-diagnosis")).toContainText("queues behind");
  await expect(page.getByTestId("arch-method")).toContainText("Concepts for professional review");
  await page.getByTestId("optimise-mode").getByRole("radio", { name: "Quick recommendations" }).click();
  await expect(page.getByTestId("architect")).toHaveCount(0);
});

test("the waiting map draws for a venue as large as the Fete Area", async ({ page, request }) => {
  const report = await (await request.get("/api/architect/report?venue=rinker-hall")).json();
  const { floors } = await (await request.get("/api/grid?venue=thapar-fete")).json() as GridInfo;
  report.diagnosis.maps = floors.map((f) => ({ floor: f.id, w: f.w, h: f.h, x0: f.ox, y0: f.oy, cellFt: f.cellFt, wait: Buffer.alloc(f.w * f.h * 2, 1).toString("base64") }));
  await page.route("**/api/architect/report?venue=thapar-fete", (route) => route.fulfill({ json: report }));
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/optimise");
  await expect(page.getByTestId("arch-numbers")).toBeVisible({ timeout: 30_000 });
  const drawn = page.waitForResponse("**/api/architect/report?venue=thapar-fete");
  await page.getByTestId("arch-venue").selectOption("thapar-fete");
  await drawn;
  await expect.poll(() => page.getByTestId("arch-plan").locator("canvas").evaluate((el) => {
    const c = el as unknown as { width: number; height: number; getContext(k: "2d"): { getImageData(x: number, y: number, w: number, h: number): { data: ArrayLike<number> } } };
    const { data } = c.getContext("2d").getImageData(0, 0, c.width, c.height);
    let painted = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i]) painted++;
    return painted / (data.length / 4);
  })).toBeGreaterThan(0.5);
  expect(errors).toEqual([]);
});
