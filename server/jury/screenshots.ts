import { sandboxDocument } from "../../shared/preview.ts";
import { chromium } from "playwright-core";
import { setTimeout as delay } from "node:timers/promises";

export type Capture = (first: string, second: string, signal: AbortSignal) => Promise<[Buffer, Buffer]>;

/** Render both anonymous entries from scratch, never the players' live browser sessions. */
export const captureBuilds: Capture = async (first, second, signal) => {
  signal.throwIfAborted();
  const browser = await chromium.launch({
    channel: "chrome", chromiumSandbox: true, headless: true, timeout: 8000,
    env: { PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR },
    args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--force-webrtc-ip-handling-policy=disable_non_proxied_udp"],
  });
  const stop = () => { void browser.close().catch(() => {}); };
  const limit = AbortSignal.any([signal, AbortSignal.timeout(8000)]);
  limit.addEventListener("abort", stop, { once: true });
  try {
    limit.throwIfAborted();
    async function render(html: string) {
      const context = await browser.newContext({
        viewport: { width: 900, height: 540 }, offline: true,
        serviceWorkers: "block", acceptDownloads: false, locale: "de-AT",
      });
      await context.route("**/*", (route) => route.abort());
      const page = await context.newPage();
      // Give Chrome a real parent origin without making a network request.
      const origin = "https://preview.invalid/";
      await page.route(origin, (route) => route.fulfill({
        contentType: "text/html",
        body: '<!doctype html><style>body{margin:0}iframe{border:0;width:100vw;height:100vh}</style><iframe sandbox="allow-scripts"></iframe>',
      }), { times: 1 });
      await page.goto(origin);
      await page.locator("iframe").evaluate((frame: HTMLIFrameElement, source) => {
        frame.srcdoc = source;
      }, sandboxDocument(html));
      await delay(1200, undefined, { signal: limit });
      return page.screenshot({ type: "png", timeout: 3000 });
    }
    return await Promise.all([render(first), render(second)]);
  } finally {
    limit.removeEventListener("abort", stop);
    await browser.close();
  }
};
