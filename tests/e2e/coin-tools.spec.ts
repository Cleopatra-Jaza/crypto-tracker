import { test, expect } from "@playwright/test";
import { installMocks } from "./mockData";

test.describe("Coin tools", () => {
  test.beforeEach(async ({ page }) => {
    await installMocks(page);
  });

  test("switches currency, uses DCA calculator, and shows AI sentiment", async ({ page }) => {
    await page.goto("/coin/bitcoin");

    await expect(page.getByRole("heading", { name: "Bitcoin" })).toBeVisible();

    // Use the currency selector (stable) rather than a price string which can be live-updated.
    const currencyButton = page.getByRole("button", { name: "USD" });
    await expect(currencyButton).toBeVisible();

    await currencyButton.click();
    await page.getByRole("option", { name: "EUR" }).click();
    await expect(page.getByRole("button", { name: "EUR" })).toBeVisible();
    await expect(page).toHaveURL(/\/coin\/bitcoin/);

    const dca = page.locator("section").filter({ hasText: "What-If DCA Calculator" });
    await expect(dca).toBeVisible();
    await expect(dca.getByText("€100.00").first()).toBeVisible();

    const slider = dca.getByRole("slider", { name: "Investment per interval" });
    await slider.fill("500");

    await expect(dca.getByText("€500.00").first()).toBeVisible();
    await expect(dca.getByText("Total invested")).toBeVisible();
    // Default horizon is 90D (monthly) => 4 intervals: €500 x 4 = €2,000.
    await expect(dca.getByText("€2,000.00").first()).toBeVisible();

    await dca.getByRole("button", { name: "Weekly" }).click();
    await dca.getByRole("button", { name: "1Y" }).click();
    await expect(dca.getByText("Loading historical prices")).toHaveCount(0);
    await expect(dca.getByText("Coins accumulated")).toBeVisible();

    const sentiment = page.locator("section").filter({ hasText: "AI Sentiment Analysis" });
    await expect(sentiment).toBeVisible();
    await expect(sentiment.getByText("Bullish", { exact: true }).first()).toBeVisible();
    await expect(sentiment.getByText("78", { exact: true })).toBeVisible();
    await expect(sentiment.getByText("Momentum is improving. Buyers are showing renewed confidence.")).toBeVisible();
    await expect(sentiment.getByText("Rising 24h volume")).toBeVisible();
    await expect(sentiment.getByText("AI-generated insight based on recent news & market data. Not financial advice.")).toBeVisible();
  });
});
