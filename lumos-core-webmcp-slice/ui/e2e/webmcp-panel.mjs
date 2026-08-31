/**
 * WebMCP panel slice: tools register, propose_task uses the confirm dialog,
 * cancel does not persist, approve persists locally, execute stays blocked.
 */
import { chromium } from "playwright";
import { waitForPanelDom, PANEL_READY_MS, PANEL_GOREVLER_LS_KEY } from "./lib/panel-helpers.mjs";
import {
  closeServer,
  DIST_DIR,
  getDefaultServerTargets,
  startStaticServer,
  assertPanelDistBuilt,
  waitForServer,
} from "./lib/static-server.mjs";

function fail(reason) {
  console.error("WEBMCP_PANEL_RESULT: FAIL");
  console.error(reason);
  process.exit(1);
}

try {
  assertPanelDistBuilt();
} catch (err) {
  fail(String(err && err.message ? err.message : err));
}

const { port, PANEL_URL } = getDefaultServerTargets();
let server;

try {
  server = await startStaticServer(DIST_DIR, port);
  await waitForServer(PANEL_URL, PANEL_READY_MS);

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.goto(PANEL_URL, { waitUntil: "domcontentloaded", timeout: PANEL_READY_MS });
  await waitForPanelDom(page, PANEL_READY_MS);

  await page.waitForFunction(
    function () {
      return !!(window.__LUMOS_WEBMCP__ && typeof window.__LUMOS_WEBMCP__.invoke === "function");
    },
    null,
    { timeout: PANEL_READY_MS },
  );

  const toolNames = await page.evaluate(function () {
    return (window.__LUMOS_WEBMCP__.tools || []).map(function (t) {
      return t.name;
    });
  });
  if (toolNames.join(",") !== "lumos_list_tasks,lumos_propose_task,lumos_execute_external_action") {
    await browser.close();
    fail("unexpected tools: " + JSON.stringify(toolNames));
  }

  const registerSnippet = await page.evaluate(function () {
    const scripts = Array.from(document.scripts).map(function (s) {
      return s.textContent || "";
    });
    return scripts.some(function (t) {
      return t.indexOf("document.modelContext") !== -1 && t.indexOf("registerTool") !== -1;
    });
  });
  if (!registerSnippet) {
    const srcOk = await page.evaluate(function () {
      return !!(window.__LUMOS_WEBMCP__ && window.__LUMOS_WEBMCP__.api);
    });
    if (!srcOk) {
      await browser.close();
      fail("WebMCP handle missing after panel load");
    }
  }

  const blocked = await page.evaluate(async function () {
    return window.__LUMOS_WEBMCP__.invoke("lumos_execute_external_action", {
      action: "bridge_send",
    });
  });
  if (blocked.executed !== false || blocked.error !== "SECURITY_NEVER_AUTO") {
    await browser.close();
    fail("execute tool must be never-auto: " + JSON.stringify(blocked));
  }

  await page.evaluate(function (lsKey) {
    try {
      localStorage.removeItem(lsKey);
    } catch (_) {}
  }, PANEL_GOREVLER_LS_KEY);

  const proposeWait = page.waitForSelector("#lumos-confirm-dialog[open]", {
    timeout: PANEL_READY_MS,
  }).catch(() => null);

  const proposePromise = page.evaluate(function () {
    return window.__LUMOS_WEBMCP__.invoke("lumos_propose_task", {
      title: "WebMCP cancelled task",
    });
  });

  await proposeWait;
  const dialogOpen = await page.evaluate(function () {
    const dlg = document.getElementById("lumos-confirm-dialog");
    return !!(dlg && (dlg.open || dlg.hasAttribute("open")));
  });
  if (!dialogOpen) {
    await browser.close();
    fail("propose_task did not open #lumos-confirm-dialog");
  }

  await page.click("#lumos-confirm-cancel");
  const cancelled = await proposePromise;
  if (cancelled.persisted !== false || cancelled.executed !== false) {
    await browser.close();
    fail("cancel must not persist: " + JSON.stringify(cancelled));
  }

  const afterCancel = await page.evaluate(async function () {
    return window.__LUMOS_WEBMCP__.invoke("lumos_list_tasks", {});
  });
  const cancelledTitles = (afterCancel.tasks || []).map(function (t) {
    return t.title;
  });
  if (cancelledTitles.indexOf("WebMCP cancelled task") !== -1) {
    await browser.close();
    fail("cancelled task leaked into list");
  }

  const approveWait = page.waitForFunction(
    function () {
      const dlg = document.getElementById("lumos-confirm-dialog");
      return !!(dlg && (dlg.open || dlg.hasAttribute("open")));
    },
    null,
    { timeout: PANEL_READY_MS },
  );

  const approvePromise = page.evaluate(function () {
    return window.__LUMOS_WEBMCP__.invoke("lumos_propose_task", {
      title: "WebMCP approved task",
    });
  });
  await approveWait;
  await page.click("#lumos-confirm-approve");
  const approved = await approvePromise;
  if (approved.persisted !== true || approved.executed !== false) {
    await browser.close();
    fail("approve must persist without executing: " + JSON.stringify(approved));
  }

  const listed = await page.evaluate(async function () {
    return window.__LUMOS_WEBMCP__.invoke("lumos_list_tasks", {});
  });
  const titles = (listed.tasks || []).map(function (t) {
    return t.title;
  });
  if (titles.indexOf("WebMCP approved task") === -1) {
    await browser.close();
    fail("approved task missing from list: " + JSON.stringify(titles));
  }

  const statusText = await page.locator("#lumos-webmcp-status").innerText();
  if (!/WebMCP:\s*3\s*tools/.test(statusText)) {
    await browser.close();
    fail("status line missing: " + JSON.stringify(statusText));
  }

  await browser.close();
  console.log("WEBMCP_PANEL_RESULT: PASS");
} catch (err) {
  fail(String(err && err.stack ? err.stack : err));
} finally {
  if (server) await closeServer(server);
}
