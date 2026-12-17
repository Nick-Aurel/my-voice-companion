import { expect, test, type Page } from "@playwright/test";

/** Clear persisted chats so each test starts from an empty store. */
async function freshStart(page: Page) {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator("#composer-input")).toBeEnabled();
}

async function sendMessage(page: Page, text: string) {
  const field = page.locator("#composer-input");
  await field.fill(text);
  await page.getByRole("button", { name: "Send" }).click();
}

test.describe("Stage 1 acceptance", () => {
  test("create, switch, and delete chats survive a reload", async ({
    page,
  }) => {
    await freshStart(page);

    await sendMessage(page, "First chat about apples and oranges");
    await expect(
      page.getByRole("heading", { name: "First chat about apples and oranges" }),
    ).toBeVisible();
    await expect(page.getByText("Thinking…")).toBeHidden({ timeout: 15_000 });
    await expect(page.getByText(/Here is a quiet place to think/)).toBeVisible();

    await page.getByRole("button", { name: "New chat" }).click();
    await expect(
      page.getByRole("heading", { name: "What are we thinking through today?" }),
    ).toBeVisible();

    await sendMessage(page, "Second chat about bread and butter");
    await expect(
      page.getByRole("heading", { name: "Second chat about bread and butter" }),
    ).toBeVisible();
    await expect(page.getByText("Thinking…")).toBeHidden({ timeout: 15_000 });

    const firstChat = page.getByRole("navigation", { name: "Chats" }).getByRole(
      "button",
      { name: /^First chat about apples and oranges/ },
    );
    const secondChat = page.getByRole("navigation", { name: "Chats" }).getByRole(
      "button",
      { name: /^Second chat about bread and butter/ },
    );
    await expect(firstChat).toBeVisible();
    await expect(secondChat).toBeVisible();

    await firstChat.click();
    await expect(
      page.getByRole("heading", { name: "First chat about apples and oranges" }),
    ).toBeVisible();
    await expect(
      page.getByLabel("Conversation").getByText("First chat about apples and oranges"),
    ).toBeVisible();

    await page
      .getByRole("button", { name: "Delete Second chat about bread and butter" })
      .click();
    await expect(secondChat).toHaveCount(0);

    await page.reload();
    await expect(page.locator("#composer-input")).toBeEnabled();
    await expect(
      page.getByRole("heading", { name: "First chat about apples and oranges" }),
    ).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: "Chats" }).getByRole("button", {
        name: /^First chat about apples and oranges/,
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: "Chats" }).getByRole("button", {
        name: /^Second chat about bread and butter/,
      }),
    ).toHaveCount(0);
  });

  test("sending streams a fake answer and Stop marks it stopped", async ({
    page,
  }) => {
    await freshStart(page);

    await sendMessage(page, "Please stream a long answer for me");
    await expect(page.getByRole("button", { name: "Stop" })).toBeVisible();
    await expect(page.getByText(/Here is a quiet place/)).toBeVisible({
      timeout: 5_000,
    });

    await page.getByRole("button", { name: "Stop" }).click();
    await expect(page.getByText("Stopped")).toBeVisible();
    await expect(page.getByRole("button", { name: "Send" })).toBeVisible();
    await expect(page.getByText(/one piece at a time/)).toHaveCount(0);
  });

  test("theme survives a reload", async ({ page }) => {
    await freshStart(page);

    await expect(page.getByRole("button", { name: "Use dark theme" })).toBeVisible();
    await expect(page.locator("html")).not.toHaveClass(/dark/);

    await page.getByRole("button", { name: "Use dark theme" }).click();
    await expect(page.getByRole("button", { name: "Use light theme" })).toBeVisible();
    await expect(page.locator("html")).toHaveClass(/dark/);

    await page.reload();
    await expect(page.getByRole("button", { name: "Use light theme" })).toBeVisible();
    await expect(page.locator("html")).toHaveClass(/dark/);
  });

  test("at 390px the sidebar is hidden behind a menu button", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await freshStart(page);

    const openMenu = page.getByRole("banner").getByRole("button", {
      name: "Open menu",
    });
    await expect(openMenu).toBeVisible();
    await expect(page.locator("#chat-sidebar")).toBeHidden();

    await openMenu.click();
    await expect(page.locator("#chat-sidebar")).toBeVisible();
    await expect(page.getByRole("button", { name: "New chat" })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(page.locator("#chat-sidebar")).toBeHidden();
    await expect(openMenu).toBeVisible();
  });
});
