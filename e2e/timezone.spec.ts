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
  const item = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: title, exact: true }) });
  let itemFound = false;
  for (let pageNumber = 0; pageNumber <= 10000; pageNumber++) {
    await page.goto(`/admin/announcements?page=${pageNumber}`);
    if (await item.count()) {
      itemFound = true;
      break;
    }
    if (!(await page.getByRole("link", { name: "Next page" }).count())) break;
  }
  expect(itemFound, "new announcement remains reachable through admin pagination").toBe(true);
  await expect(item).toBeVisible();
  await expect(item.getByLabel("Publish at (IST)")).toHaveValue("2027-01-01T00:05");
  const read = async () => {
    const token = process.env.TPC_TEST_ACCESS;
    if (!token) throw Error("Missing synthetic committee session");
    for (let pageNumber = 0; pageNumber <= 10000; pageNumber++) {
      const response = await rest("rpc/editorial_read", token, {
        scope: "admin",
        page: pageNumber,
      });
      expect(response.ok).toBe(true);
      const announcements = (await response.json()).announcements as {
        title: string;
        publish_at: string;
      }[];
      const match = announcements.find((entry) => entry.title === title);
      if (match || announcements.length < 20) return match;
    }
    return undefined;
  };
  expect((await read())?.publish_at).toBe("2026-12-31T18:35:00+00:00");
  await item.getByLabel("Publish at (IST)").fill("2027-01-02T00:05");
  await item.getByRole("button", { name: "Save announcement" }).click();
  await expect
    .poll(async () => (await read())?.publish_at, { timeout: 10000 })
    .toBe("2027-01-01T18:35:00+00:00");
  await page.reload();
  let editedItemFound = false;
  for (let pageNumber = 0; pageNumber <= 10000; pageNumber++) {
    await page.goto(`/admin/announcements?page=${pageNumber}`);
    if (await item.count()) {
      editedItemFound = true;
      break;
    }
    if (!(await page.getByRole("link", { name: "Next page" }).count())) break;
  }
  expect(editedItemFound, "edited announcement remains reachable after its date changes").toBe(true);
  await expect(item.getByLabel("Publish at (IST)")).toHaveValue("2027-01-02T00:05");
  expect((await read())?.publish_at).toBe("2027-01-01T18:35:00+00:00");
});
