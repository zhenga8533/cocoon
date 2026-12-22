import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import {
  pageAssets,
  useRefreshNotice,
  type WorkerContainer,
  watchForFailedLoads,
  watchForUpdates,
} from "../appUpdate";
import { RefreshNotice } from "./RefreshNotice";

const OLD = ["/assets/index-old.js", "/assets/index.css"];
const shellOf = (assets: string[]) => assets.map((url) => `<script src="${url}">`).join("");

/** A stand-in for `navigator.serviceWorker` whose worker can be replaced. */
class FakeContainer extends EventTarget implements WorkerContainer {
  update = vi.fn(async () => undefined as unknown as ServiceWorkerRegistration);
  register: WorkerContainer["register"];
  constructor(
    readonly controller: unknown,
    active: ServiceWorker | null = null,
  ) {
    super();
    this.register = async () => ({ active, update: this.update });
  }
  replaceWorker() {
    this.dispatchEvent(new Event("controllerchange"));
  }
}

let stop: (() => void)[] = [];

/** The notice, on a page built from the OLD files. */
async function open(container: FakeContainer, shell = "") {
  const loadShell = vi.fn(async () => shell);
  stop.push(watchForUpdates(container, { assets: OLD, loadShell }));
  const onRefresh = vi.fn();
  const screen = await render(<RefreshNotice onRefresh={onRefresh} />);
  return { screen, onRefresh, loadShell, notice: screen.getByRole("status") };
}

const comeBack = () => document.dispatchEvent(new Event("visibilitychange"));

beforeEach(() => useRefreshNotice.setState({ reason: null }));
afterEach(() => {
  for (const fn of stop) fn();
  stop = [];
  vi.restoreAllMocks();
});

describe("RefreshNotice", () => {
  it("offers a refresh once a new version takes over, without reloading by itself", async () => {
    const container = new FakeContainer({});
    const { screen, onRefresh, notice } = await open(container, shellOf(["/assets/index-new.js"]));
    await expect.element(notice).toBeEmptyDOMElement();

    container.replaceWorker();
    await expect.element(notice.getByText(/A new version/)).toBeVisible();
    expect(onRefresh).not.toHaveBeenCalled();
    await screen.getByRole("button", { name: "Refresh" }).click();
    expect(onRefresh).toHaveBeenCalledOnce();
  });

  it("can be dismissed, and comes back for the next version", async () => {
    const container = new FakeContainer({});
    const { screen, notice } = await open(container);
    container.replaceWorker();
    await screen.getByRole("button", { name: "Dismiss" }).click();
    await expect.element(notice).toBeEmptyDOMElement();
    container.replaceWorker();
    await expect.element(notice.getByText(/A new version/)).toBeVisible();
  });

  it("says nothing on the first install, but does for an update after it", async () => {
    const container = new FakeContainer(null);
    const { loadShell, notice } = await open(container);
    container.replaceWorker();
    await expect.element(notice).toBeEmptyDOMElement();
    expect(loadShell).not.toHaveBeenCalled();
    container.replaceWorker();
    await expect.element(notice.getByText(/A new version/)).toBeVisible();
  });

  it("knows a page without a controller is installed after a forced reload", async () => {
    const container = new FakeContainer(null, {} as ServiceWorker);
    const { notice } = await open(container);
    container.replaceWorker();
    await expect.element(notice.getByText(/A new version/)).toBeVisible();
  });

  it("says nothing when the page is already the new version", async () => {
    const container = new FakeContainer({});
    const { loadShell, notice } = await open(container, shellOf(OLD));
    container.replaceWorker();
    await vi.waitFor(() => expect(loadShell).toHaveBeenCalledOnce());
    await expect.element(notice).toBeEmptyDOMElement();
  });

  it("offers a refresh when part of the app fails to load", async () => {
    stop.push(watchForFailedLoads());
    const { notice } = await open(new FakeContainer({}));
    window.dispatchEvent(new Event("vite:preloadError"));
    await expect.element(notice.getByText(/Part of Cocoon couldn't load/)).toBeVisible();
  });

  it("checks for a new version on coming back, at most every half hour", async () => {
    const container = new FakeContainer({});
    const start = Date.now();
    const now = vi.spyOn(Date, "now").mockReturnValue(start);
    await open(container);

    comeBack();
    expect(container.update).not.toHaveBeenCalled();
    now.mockReturnValue(start + 31 * 60_000);
    comeBack();
    comeBack();
    expect(container.update).toHaveBeenCalledOnce();

    // Offline: it tries again the next time rather than half an hour later.
    now.mockReturnValue(start + 62 * 60_000);
    container.update.mockRejectedValueOnce(new Error("offline"));
    comeBack();
    await vi.waitFor(() => {
      comeBack();
      expect(container.update).toHaveBeenCalledTimes(3);
    });
  });

  it("stays clear of the phone's tab bar", async () => {
    await page.viewport(414, 896);
    useRefreshNotice.setState({ reason: "new-version" });
    const screen = await render(<RefreshNotice />);
    const box = screen.getByRole("status").element().getBoundingClientRect();
    // The tab bar is 4rem tall.
    expect(box.bottom).toBeLessThanOrEqual(896 - 64);
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(414);
  });
});

describe("pageAssets", () => {
  it("lists the built files a page names, not other scripts", () => {
    const doc = new DOMParser().parseFromString(
      `<script type="module" src="/assets/index-a.js"></script>
       <link rel="stylesheet" href="/assets/index-b.css"><link rel="icon" href="/favicon.svg">
       <script src="https://example.com/x.js"></script>`,
      "text/html",
    );
    expect(pageAssets(doc)).toEqual(["/assets/index-a.js", "/assets/index-b.css"]);
  });
});
