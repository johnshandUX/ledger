import { chromium } from "playwright";

const baseUrl = process.env.LEDGER_BANK_URL ?? "http://localhost:3000";
const executablePath = process.env.LEDGER_CHROME_PATH;
const browser = await chromium.launch({
  headless: true,
  ...(executablePath ? { executablePath } : {}),
});

try {
  const firstPage = await browser.newPage();
  await firstPage.goto(baseUrl, { waitUntil: "networkidle" });
  const initial = await referenceInstant(firstPage);
  const realmToken = await firstPage.evaluate(() => (window.__ledgerBrowserRealmToken = crypto.randomUUID()));

  await firstPage.getByRole("link", { name: "Payments", exact: true }).click();
  await firstPage.waitForURL("**/payments");
  const afterNavigation = await referenceInstant(firstPage);
  const afterNavigationRealmToken = await firstPage.evaluate(() => window.__ledgerBrowserRealmToken);
  assert(realmToken === afterNavigationRealmToken, "Payments navigation performed a full document load");
  assert(initial === afterNavigation, `client navigation replaced the application reference (${initial} -> ${afterNavigation})`);

  await firstPage.reload({ waitUntil: "networkidle" });
  const afterReload = await referenceInstant(firstPage);
  assert(initial !== afterReload, "full reload did not resolve a fresh application reference");

  const concurrentPage = await browser.newPage();
  await concurrentPage.goto(baseUrl, { waitUntil: "networkidle" });
  const concurrent = await referenceInstant(concurrentPage);
  assert(concurrent !== afterReload, "independent application instances shared a reference");

  console.log(JSON.stringify({ initial, afterNavigation, afterReload, concurrent }, null, 2));
} finally {
  await browser.close();
}

async function referenceInstant(page) {
  await page.waitForFunction(() => Boolean(window.__ledgerDemoTemporalContext?.referenceInstant));
  const value = await page.evaluate(() => window.__ledgerDemoTemporalContext?.referenceInstant);
  assert(value, "application reference marker is missing");
  return value;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
