import { test, expect } from "@playwright/test";
import { installMocks } from "./mockData";

test.describe("Compare page", () => {
  test.beforeEach(async ({ page }) => {
    await installMocks(page);
  });

  test("selects two coins and renders percent-change chart with stats", async ({ page }) => {
    await page.goto("/compare");

    await expect(page.getByRole("heading", { name: "Compare coins" })).toBeVisible();

    const selects = page.locator("main select");
    await expect(selects).toHaveCount(2);

    await selects.nth(0).selectOption("bitcoin");
    await selects.nth(1).selectOption("solana");

    await expect(selects.nth(0)).toHaveValue("bitcoin");
    await expect(selects.nth(1)).toHaveValue("solana");

    await expect(page.getByText("Pick two different coins")).toHaveCount(0);

    await expect(page.locator("canvas").first()).toBeVisible();

    await expect(page.getByRole("button", { name: "30D" })).toBeVisible();
    await expect(page.getByRole("button", { name: "90D" })).toBeVisible();

    await expect(page.getByRole("columnheader", { name: "Bitcoin" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Solana" })).toBeVisible();

    const statsTable = page.locator("table").filter({ hasText: "Metric" });
    await expect(statsTable).toBeVisible();
    await expect(statsTable).toContainText("Price");
    await expect(statsTable).toContainText("Market cap");
    await expect(statsTable).toContainText("24h %");
  });
});
