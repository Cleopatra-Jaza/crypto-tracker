import { test, expect } from "@playwright/test";
import { installMocks } from "./mockData";

test.describe("Home page", () => {
  test.beforeEach(async ({ page }) => {
    await installMocks(page);
  });

  test("loads the live market table, Fear & Greed index and currency switcher", async ({
    page,
  }) => {
    await page.goto("/");

    const table = page.locator("table").first();
    await expect(table).toBeVisible();
    await expect(table).toContainText("Bitcoin");
    await expect(table).toContainText("Ethereum");

    // Fear & Greed index renders with a value and classification.
    await expect(page.getByText("72").first()).toBeVisible();
    await expect(page.getByText("Greed").first()).toBeVisible();

    // Switching currency refetches and re-renders prices.
    const combobox = page.getByRole("combobox");
    await expect(combobox).toHaveValue("usd");
    const before = await table.innerText();

    await combobox.selectOption("lkr");

    await expect(combobox).toHaveValue("lkr");
    await expect.poll(() => table.innerText()).not.toBe(before);
    // LKR prices are much larger than USD, so the table no longer shows the
    // original USD value for Bitcoin.
    await expect(table).not.toContainText("$50,000.00");
  });
});