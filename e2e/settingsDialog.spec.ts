/**
 * Screenshot and behavior tests over the gallery's Settings page
 * (gallery/settingsDialog.ts): the window with every row in each color
 * scheme, the window of a game with a fixed pace, and a switch reaching the
 * page.
 */
import { test, expect, type Page } from "@playwright/test";
import { SCHEMES, openPage, pickScheme } from "./site";

const PAGE = "controls/settings/";

async function openWindow(page: Page, button: string) {
  await page.getByRole("button", { name: button, exact: true }).click();
  const box = page.getByRole("dialog", { name: "Settings", exact: true });
  await expect(box).toBeVisible();
  return box;
}

for (const scheme of SCHEMES) {
  test(`the Settings window with every row in ${scheme.label}`, async ({ page }) => {
    await openPage(page, PAGE);
    await pickScheme(page, scheme);
    const box = await openWindow(page, "Settings…");
    await expect(box.locator("#set-auto-bridge")).toBeVisible();
    await expect(box.locator(".modal-box")).toHaveScreenshot(`${scheme.slug}-settings.png`);
    await page.keyboard.press("Escape");
    await expect(box).toBeHidden();
  });
}

test("a game with a fixed pace greys the steady clock and leaves the Modern rows out", async ({ page }) => {
  await openPage(page, PAGE);
  const box = await openWindow(page, "Settings (fixed pace)…");
  await expect(box.locator("#set-steady-clock")).toBeChecked();
  await expect(box.locator("#set-steady-clock")).toBeDisabled();
  await expect(box.locator("#note-steady-clock")).toHaveText("This game always runs an even pace.");
  await expect(box.locator("#set-passers-by")).toHaveCount(0);
  await expect(box.locator(".modal-box")).toHaveScreenshot("settings-fixed-pace.png");
});

test("a switch reaches the page, and the window shows its answer", async ({ page }) => {
  await openPage(page, PAGE);
  const box = await openWindow(page, "Settings…");
  await box.locator("#set-auto-bridge").check();
  await expect(page.getByRole("status").filter({ hasText: "Bridging on." })).toBeVisible();
  await expect(box.locator("#set-auto-bridge")).toBeChecked();
});
