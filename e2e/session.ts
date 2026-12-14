import type { Page } from "@playwright/test";
export async function asAdmin(page: Page) {
  const token = process.env.TPC_TEST_ACCESS;
  if (!token) throw Error("No verified administrator fixture");
  await page
    .context()
    .addCookies([
      {
        name: "tpc-session",
        value: token,
        url: "http://127.0.0.1:3100",
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);
}
