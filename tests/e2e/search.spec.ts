import { test, expect } from "@playwright/test";
import { installMocks } from "./mockData";

test.describe("Global search (Cmd/Ctrl+K)", () => {
  test.beforeEach(async ({ page }) => {
    await installMocks(page);
  });

  test("opens with Ctrl+K, searches Bitcoin and navigates to its detail page", async ({
    page,
  }) => {
    await page.goto("/");

    // Wait for the search trigger to mount (ensures the Cmd/Ctrl+K listener is attached).
    await expect(page.getByRole("button", { name: "Search coins (Ctrl+K)" })).toBeVisible();
    await page.keyboard.press("Control+K");

    const dialog = page.getByRole("dialog", { name: "Search coins" });
    await expect(dialog).toBeVisible();

    const input = dialog.getByRole("textbox");
    await input.fill("bitcoin");

    const option = dialog.getByRole("option").filter({ hasText: "Bitcoin" });
    await expect(option).toBeVisible();

    await input.press("Enter");

    await page.waitForURL("**/coin/bitcoin");
    await expect(page.getByText("Bitcoin").first()).toBeVisible();

    // Chart canvas plus the line/candlestick type toggles render.
    await expect(page.locator("canvas").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Line" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Candles" })).toBeVisible();
    await expect(page.getByRole("button", { name: "7D" })).toBeVisible();
  });
});