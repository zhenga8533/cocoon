import { CSPProvider } from "@base-ui/react/csp-provider";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { Castle, Shield, UserRound, Wrench } from "lucide-react";
import { AccountButton } from "../components/AccountButton";
import { RefreshNotice } from "../components/RefreshNotice";
import { ThemeToggle } from "../components/ThemeToggle";
import { UnsavedNotice } from "../components/UnsavedNotice";
import { useLoadedGameData } from "../gameData";
import { cn } from "../ui/cn";
import { useVillageNameLookup } from "../villageNames";
import { useVillageSync } from "../villageSync";

const NAV = [
  {
    to: "/",
    label: "Villages",
    icon: Castle,
    match: (path: string) => path === "/" || path.startsWith("/villages/"),
  },
  {
    to: "/players",
    label: "Players",
    icon: UserRound,
    match: (path: string) => path.startsWith("/players"),
  },
  {
    to: "/clans",
    label: "Clans",
    icon: Shield,
    match: (path: string) => path.startsWith("/clans"),
  },
  {
    to: "/tools",
    label: "Tools",
    icon: Wrench,
    match: (path: string) => path.startsWith("/tools"),
  },
] as const;

const REPO_URL = "https://github.com/zhenga8533/cocoon";

/**
 * The frame around every page: a slim header with the brand, navigation and account; the page;
 * and a footer with the fan content notice. On phones the navigation moves to a tab bar along
 * the bottom of the screen, where a thumb reaches it.
 */
export function AppShell() {
  useVillageSync();
  useVillageNameLookup();
  const gameData = useLoadedGameData();
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  return (
    // The CSP allows no inline <style>: Base UI's few rules are in styles.css instead.
    <CSPProvider disableStyleElements>
      <div className="flex min-h-dvh flex-col max-sm:pb-[calc(4rem+env(safe-area-inset-bottom))]">
        <a
          href="#main"
          className="sr-only z-30 rounded-lg bg-accent px-3 py-2 text-accent-fg focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          Skip to content
        </a>
        <header className="sticky top-0 z-20 border-line border-b bg-bg/75 backdrop-blur-xl backdrop-saturate-150">
          <div className="mx-auto flex h-14 max-w-6xl items-center gap-1 px-4">
            <Link to="/" className="group mr-auto flex items-center gap-2.5 rounded-lg">
              <BrandMark />
              <span className="text-2xl text-game">Cocoon</span>
            </Link>
            <nav aria-label="Main" className="mr-2 flex gap-1 max-sm:hidden">
              {NAV.map(({ to, label, icon: Icon, match }) => {
                const active = match(pathname);
                return (
                  <Link
                    key={to}
                    to={to}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 font-medium text-muted text-sm transition-colors hover:bg-surface-2 hover:text-fg [&_svg]:size-4",
                      active && "bg-accent/12 text-accent hover:bg-accent/15 hover:text-accent",
                    )}
                  >
                    <Icon aria-hidden />
                    {label}
                  </Link>
                );
              })}
            </nav>
            <ThemeToggle />
            <AccountButton />
          </div>
        </header>

        <main id="main" className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
          <UnsavedNotice />
          <Outlet />
        </main>

        <footer className="mt-auto border-line border-t bg-surface-2/50">
          <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6 text-muted text-xs">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <div className="flex items-center gap-2.5">
                <img src="/favicon.svg" alt="" width={28} height={28} className="size-7" />
                <div>
                  <p className="text-fg text-game text-lg leading-tight">Cocoon</p>
                  <p>A companion for planning your Clash of Clans villages.</p>
                </div>
              </div>
              <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <li>
                  <a className="hover:text-fg" href={REPO_URL} rel="noreferrer" target="_blank">
                    Source code
                  </a>
                </li>
                <li>
                  <a
                    className="hover:text-fg"
                    href={`${REPO_URL}/issues`}
                    rel="noreferrer"
                    target="_blank"
                  >
                    Report a problem
                  </a>
                </li>
                {gameData?.gameVersion && (
                  <li className="rounded-full border border-line px-2 py-0.5 text-xs tabular-nums">
                    Game data {gameData.gameVersion}
                  </li>
                )}
              </ul>
            </div>
            <p className="border-line border-t pt-4">
              This material is unofficial and is not endorsed by Supercell. For more information see{" "}
              <a
                className="underline hover:text-fg"
                href="https://supercell.com/en/fan-content-policy/"
                rel="noreferrer"
                target="_blank"
              >
                Supercell's Fan Content Policy
              </a>
              .
            </p>
          </div>
        </footer>

        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-20 border-line border-t bg-surface/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-150 sm:hidden"
        >
          <ul className="grid h-16 grid-cols-4">
            {NAV.map(({ to, label, icon: Icon, match }) => {
              const active = match(pathname);
              return (
                <li key={to} className="flex">
                  <Link
                    to={to}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group/tab flex flex-1 flex-col items-center justify-center gap-1 font-medium text-[11px] text-muted transition-colors hover:text-fg",
                      active && "text-accent hover:text-accent",
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-7 w-14 items-center justify-center rounded-full transition-colors [&_svg]:size-5",
                        active && "bg-accent/15",
                      )}
                    >
                      <Icon aria-hidden />
                    </span>
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <RefreshNotice />
      </div>
    </CSPProvider>
  );
}

/** Cocoon's mark: an elixir drop wound in silk, on the same green tile as every app icon. */
function BrandMark() {
  return (
    <img
      src="/favicon.svg"
      alt=""
      width={36}
      height={36}
      className="size-9 transition-transform group-hover:-rotate-6 motion-reduce:transition-none"
    />
  );
}
