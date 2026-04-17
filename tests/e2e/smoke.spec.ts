import { expect, test } from "@playwright/test";

test("home page renders the ZoeTube shell", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle(/ZoeTube/i);
  await expect(page.getByRole("main")).toBeVisible();
});
