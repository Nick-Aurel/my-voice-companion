import { expect, test, type Page } from "@playwright/test";

/** Clear persisted chats so each test starts from an empty store. */
async function freshStart(page: Page) {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator("#composer-input")).toBeEnabled();
}

type VoiceUiHooks = {
  setPhase: (phase: string) => void;
  setBadgeMode: (mode: string | null) => void;
  setLiveWords: (text: string) => void;
  setNotice: (message: string | null) => void;
  openVoiceScreen: () => void;
};

test.describe("Stage 2 settings and voice screen", () => {
  test("settings changes survive a reload", async ({ page }) => {
    await freshStart(page);

    await page.getByRole("button", { name: "Open settings" }).click();
    await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();

    await page.locator("#setting-answer-mode").selectOption("voice");
    await page.locator("#setting-voice").selectOption("hannah");
    await page.locator("#setting-speaking-speed").selectOption("1.25");
    await page.locator("#setting-pause-length").selectOption("1200");
    await page.getByLabel("Hold to talk").check();

    await expect(page.getByText(/No recordings are stored/)).toBeVisible();

    await page
      .getByRole("dialog", { name: "Settings" })
      .getByRole("button", { name: "Close settings" })
      .click();
    await expect(page.getByRole("dialog", { name: "Settings" })).toHaveCount(0);

    await page.reload();
    await expect(page.locator("#composer-input")).toBeEnabled();

    await page.getByRole("button", { name: "Open settings" }).click();
    await expect(page.locator("#setting-answer-mode")).toHaveValue("voice");
    await expect(page.locator("#setting-voice")).toHaveValue("hannah");
    await expect(page.locator("#setting-speaking-speed")).toHaveValue("1.25");
    await expect(page.locator("#setting-pause-length")).toHaveValue("1200");
    await expect(page.getByLabel("Hold to talk")).toBeChecked();
  });

  test("voice screen shows Listening / Thinking / Speaking text states", async ({
    page,
  }) => {
    await freshStart(page);

    await page.getByRole("button", { name: "Open voice mode" }).click();
    const voice = page.getByRole("dialog", { name: "Voice mode" });
    await expect(voice).toBeVisible();
    await expect(page.getByTestId("voice-status")).toHaveText("Tap to talk");
    await expect(voice.getByRole("button", { name: "Talk" })).toBeVisible();
    await expect(voice.getByRole("button", { name: "Mute" })).toBeVisible();
    await expect(voice.getByRole("button", { name: "Stop" })).toBeVisible();

    await page.evaluate(() => {
      const hooks = (window as Window & { __mvcVoiceUi?: VoiceUiHooks })
        .__mvcVoiceUi;
      if (!hooks) throw new Error("missing hooks");
      hooks.setBadgeMode("natural");
      hooks.setPhase("listening");
      hooks.setLiveWords("how does this");
    });
    await expect(page.getByTestId("voice-badge")).toHaveText("Natural voice");
    await expect(page.getByTestId("voice-status")).toHaveText("Listening");
    await expect(page.getByTestId("voice-live-words")).toHaveText("how does this");

    await page.evaluate(() => {
      const hooks = (window as Window & { __mvcVoiceUi?: VoiceUiHooks })
        .__mvcVoiceUi;
      if (!hooks) throw new Error("missing hooks");
      hooks.setLiveWords("");
      hooks.setPhase("thinking");
    });
    await expect(page.getByTestId("voice-status")).toHaveText("Thinking");

    await page.evaluate(() => {
      const hooks = (window as Window & { __mvcVoiceUi?: VoiceUiHooks })
        .__mvcVoiceUi;
      if (!hooks) throw new Error("missing hooks");
      hooks.setBadgeMode("browser");
      hooks.setPhase("speaking");
      hooks.setNotice(
        "Today's natural-voice limit is used up, switching to the browser voice.",
      );
    });
    await expect(page.getByTestId("voice-badge")).toHaveText("Browser voice");
    await expect(page.getByTestId("voice-status")).toHaveText(
      "Speaking: talk to interrupt",
    );
    await expect(page.getByTestId("voice-notice")).toHaveText(
      "Today's natural-voice limit is used up, switching to the browser voice.",
    );
  });

  test("mock backend health is reachable for voice e2e", async ({
    request,
  }) => {
    const response = await request.get("http://localhost:8010/health");
    expect(response.ok()).toBeTruthy();
    expect(await response.json()).toEqual({ status: "ok" });
  });
});
