import { expect, test } from "@playwright/test";

test.use({ reducedMotion: "reduce" });

test("keyboard access, dialogs, and lazy panels under reduced motion", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));

  await page.route("**/api/v1/health", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ status: "ok" }),
    }),
  );
  await page.goto("/");
  expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(
    true,
  );

  await page.keyboard.press("Tab");
  await expect(page.getByTestId("skip-link")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("stage")).toBeFocused();

  await page.getByTestId("help-open").click();
  await expect(page.getByTestId("help-dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("help-dialog")).toHaveCount(0);
  await expect(page.getByTestId("help-open")).toBeFocused();

  await page.getByTestId("demo-color-checker").click();
  await expect(page.getByTestId("stage-image")).toBeVisible();

  await page.getByTestId("tab-pipeline").click();
  await expect(page.getByTestId("pipeline-panel")).toBeVisible();
  await expect(page.getByTestId("dock-lazy-status")).toHaveCount(0);
  await page.getByTestId("pipeline-add").click();
  await page.getByTestId("pipeline-add").click();
  await page.getByTestId("pipeline-run").click();
  await expect(page.getByTestId("pipeline-metrics")).toBeVisible();

  await page.getByTestId("tab-point").click();
  await page.getByTestId("op-equalize").click();
  await expect(page.getByTestId("stage-preview")).toBeVisible();
  await page.getByTestId("stage-compare-split").click();
  const divider = page.getByTestId("compare-divider");
  await divider.focus();
  await divider.press("ArrowRight");
  await expect(divider).toHaveAttribute("aria-valuenow", "52");

  expect(errors).toEqual([]);
});
