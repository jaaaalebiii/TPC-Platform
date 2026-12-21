import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { rest } from "../scripts/synthetic.mjs";
import { asAdmin } from "./session";

test.use({ timezoneId: "America/Los_Angeles" });
test("IST announcement forms preserve midnight and edits in another browser timezone", async ({ page }) => {
  await asAdmin(page);
  await page.goto("/admin/announcements");
  const title = "Synthetic timezone " + randomUUID();
  const creation = page.locator("form").filter({ has: page.getByRole("button", { name: "Create announcement" }) });
  await creation.getByLabel("Title").fill(title);
  await creation.getByLabel("Announcement", { exact: true }).fill("Synthetic IST scheduling check");
  await creation.getByLabel("Publish at (IST)").fill("2027-01-01T00:05");
  await creation.getByRole("button", { name: "Create announcement" }).click();
  const item = page.getByRole("article").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
  await expect(item).toBeVisible();
  await expect(item.getByLabel("Publish at (IST)")).toHaveValue("2027-01-01T00:05");
  const read = async () => {
    const token = process.env.TPC_TEST_ACCESS;
    if (!token) throw Error("Missing synthetic committee session");
    const response = await rest("rpc/editorial_read", token, { scope: "admin" });
    expect(response.ok).toBe(true);
    return (await response.json()).announcements.find((entry: { title: string }) => entry.title === title);
  };
  expect((await read())?.publish_at).toBe("2026-12-31T18:35:00+00:00");
  await item.getByLabel("Publish at (IST)").fill("2027-01-02T00:05");
  await item.getByRole("button", { name: "Save announcement" }).click();
  await expect(item.getByRole("status")).toHaveText("Saved.");
  await page.reload();
  await expect(item.getByLabel("Publish at (IST)")).toHaveValue("2027-01-02T00:05");
  expect((await read())?.publish_at).toBe("2027-01-01T18:35:00+00:00");
});
