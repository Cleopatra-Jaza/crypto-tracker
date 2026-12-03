import { test, expect } from "@playwright/test";
import { installMocks } from "./mockData";

test.describe("News page", () => {
  test.beforeEach(async ({ page }) => {
    await installMocks(page);
  });

  test("renders article list with titles, sources and summaries", async ({ page }) => {
    await page.goto("/news");

    await expect(page.getByRole("heading", { name: "News" })).toBeVisible();

    const firstArticle = page.getByRole("link", {
      name: "Bitcoin hits a new all-time high",
    });
    await expect(firstArticle).toBeVisible();
    await expect(firstArticle).toHaveAttribute(
      "href",
      "https://example.com/bitcoin-ath"
    );

    await expect(
      page.getByText("BTC rallies to record levels as institutional demand grows.")
    ).toBeVisible();

    await expect(page.getByText("Cointelegraph").first()).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Ethereum upgrade goes live on mainnet" })
    ).toBeVisible();
  });
});