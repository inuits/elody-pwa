import { test, expect } from "../fixtures/test";

test.describe("when the logout request fails", () => {
  test.use({ expectedAppError: /Logout Error|ERR_FAILED/ });

  test("says so and leaves nothing of the session in the browser", async ({
    page,
  }) => {
    await page.route("**/api/logout", (route) => route.abort());
    await page.goto("/");
    await expect(page.getByTestId("log-out")).toBeVisible();
    await page.evaluate(() => sessionStorage.setItem("e2e", "private"));

    await page.getByTestId("log-out").click();
    await page.getByRole("dialog").getByRole("button").last().click();

    await expect(page.getByRole("alert")).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem("e2e"))).toBeNull();
  });
});
