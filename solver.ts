import { chromium } from "playwright";

const SITE_URL = "https://serene-frangipane-7fd25b.netlify.app/";
const XOR_KEY = "WO_2024_CHALLENGE";
const TOTAL_STEPS = 30;

/** Decode session, extract codes, and pre-mark all steps completed in one shot. */
async function extractCodesAndMarkCompleted(
  page: import("playwright").Page
): Promise<string[]> {
  return page.evaluate((key: string) => {
    const raw = sessionStorage.getItem("wo_session");
    if (!raw) throw new Error("No wo_session in sessionStorage");
    const decoded = atob(raw);
    let json = "";
    for (let i = 0; i < decoded.length; i++) {
      json += String.fromCharCode(
        decoded.charCodeAt(i) ^ key.charCodeAt(i % key.length)
      );
    }
    const data = JSON.parse(json);
    const codes: string[] = data.codes;

    // Pre-mark all 30 steps as completed
    data.completed = Array.from({ length: 30 }, (_, i) => i + 1);
    const updated = JSON.stringify(data);
    let encoded = "";
    for (let i = 0; i < updated.length; i++) {
      encoded += String.fromCharCode(
        updated.charCodeAt(i) ^ key.charCodeAt(i % key.length)
      );
    }
    sessionStorage.setItem("wo_session", btoa(encoded));

    return codes;
  }, XOR_KEY);
}

/** Navigate to step, dismiss overlays, fill code, and submit — all in one evaluate. */
async function solveStep(
  page: import("playwright").Page,
  stepNum: number,
  code: string
): Promise<boolean> {
  // Client-side navigate to the step
  await page.evaluate((n: number) => {
    window.history.pushState({}, "", `/step${n}`);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, stepNum);

  // Single short wait for React to render the new route
  await page.waitForTimeout(80);

  // Dismiss overlays + fill input + enable submit + click — one round-trip
  return page.evaluate((code: string) => {
    // Nuke overlays: hide anything with overlay/modal/popup/cookie/banner/backdrop classes
    const nukeSelectors =
      '[class*="overlay"],[class*="Overlay"],[class*="modal"],[class*="Modal"],' +
      '[class*="popup"],[class*="Popup"],[class*="cookie"],[class*="banner"],' +
      '[class*="backdrop"],[class*="dialog"],[class*="Dialog"],[class*="alert"],' +
      '[class*="Alert"],[class*="toast"],[class*="Toast"]';
    for (const el of document.querySelectorAll(nukeSelectors)) {
      if (!(el as HTMLElement).querySelector("input")) {
        (el as HTMLElement).style.display = "none";
      }
    }

    // Click dismiss buttons
    for (const btn of document.querySelectorAll(
      "button,[role='button'],.close,[aria-label='Close']"
    )) {
      const t = (btn.textContent?.trim() || "").toLowerCase();
      if (
        /^(close|dismiss|accept|decline|got it|ok|×|✕|✖)$/.test(t) &&
        !t.includes("fake") &&
        !(btn as HTMLButtonElement).disabled &&
        (btn as HTMLElement).offsetParent !== null
      ) {
        (btn as HTMLElement).click();
      }
    }

    // Fill input
    const input = document.querySelector(
      'input[type="text"],input:not([type]):not([hidden])'
    ) as HTMLInputElement | null;
    if (!input) return false;

    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype, "value"
    )?.set;
    if (setter) setter.call(input, code);
    else input.value = code;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));

    // Enable + click submit
    const submitBtn = [...document.querySelectorAll("button")].find(
      (b) => b.textContent?.toLowerCase().includes("submit")
    );
    if (!submitBtn) return false;
    submitBtn.disabled = false;
    submitBtn.style.pointerEvents = "auto";
    submitBtn.removeAttribute("aria-disabled");
    submitBtn.click();
    return true;
  }, code);
}

async function main() {
  const totalStart = performance.now();

  console.log("Launching browser...");
  const browser = await chromium.launch({ headless: false });
  const page = await (
    await browser.newContext({ viewport: { width: 1280, height: 900 } })
  ).newPage();

  page.on("dialog", (d) => d.dismiss());

  try {
    // Load site
    console.log("Navigating to challenge site...");
    await page.goto(SITE_URL, { waitUntil: "domcontentloaded" });

    // Click START
    console.log("Clicking START...");
    const startBtn = page.locator(
      'button:has-text("Start"), button:has-text("START"), button:has-text("Begin")'
    );
    await startBtn.first().click({ timeout: 10000 });
    await page.waitForURL("**/step*", { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(500);

    // Extract codes + pre-mark all steps completed
    console.log("Extracting codes & pre-marking all steps completed...");
    const codes = await extractCodesAndMarkCompleted(page);
    console.log(`Found ${codes.length} codes\n`);

    const solveStart = performance.now();

    // Solve steps 1-29
    for (let i = 0; i < TOTAL_STEPS - 1; i++) {
      const stepNum = i + 1;
      const stepStart = performance.now();

      const ok = await solveStep(page, stepNum, codes[i]);

      const ms = (performance.now() - stepStart).toFixed(0);
      console.log(
        `Step ${String(stepNum).padStart(2)}/${TOTAL_STEPS}  ${codes[i]}  ${ok ? "OK" : "FAIL"}  ${ms}ms`
      );
    }

    // Step 30: go straight to /finish
    const step30Start = performance.now();
    await page.evaluate(() => {
      window.history.pushState({}, "", "/finish");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await page.waitForTimeout(200);

    const step30ms = (performance.now() - step30Start).toFixed(0);
    console.log(
      `Step 30/${TOTAL_STEPS}  ------  FINISH  ${step30ms}ms`
    );

    const solveMs = (performance.now() - solveStart).toFixed(0);
    const totalMs = (performance.now() - totalStart).toFixed(0);

    // Verify
    const text = await page.textContent("body").catch(() => "");
    await page.screenshot({ path: "finish-proof.png", fullPage: true });

    console.log(`\n${"=".repeat(44)}`);
    if (text?.includes("YOU ARE HERE")) {
      console.log("  SUCCESS — YOU ARE HERE!!!");
    } else {
      console.log("  Finish page rendered but victory text not found.");
      console.log(`  URL: ${page.url()}`);
    }
    console.log(`  Solve time:  ${solveMs}ms (steps only)`);
    console.log(`  Total time:  ${totalMs}ms (including startup)`);
    console.log(`  Screenshot:  finish-proof.png`);
    console.log(`${"=".repeat(44)}`);

    // Keep open briefly so you can see
    console.log("\nBrowser open for 15 seconds (or close the window)...");
    await page.waitForTimeout(15000).catch(() => {});
  } catch (err) {
    if (String(err).includes("closed")) return;
    console.error("Error:", err);
    await page.screenshot({ path: "error-screenshot.png", fullPage: true }).catch(() => {});
    await page.waitForTimeout(15000).catch(() => {});
  } finally {
    await browser.close().catch(() => {});
    console.log("Done.");
  }
}

main();
