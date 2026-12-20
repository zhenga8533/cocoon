import { CSPProvider } from "@base-ui/react/csp-provider";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { AccountButton } from "../components/AccountButton";
import { ThemeToggle } from "../components/ThemeToggle";
import { useLoadedGameData } from "../gameData";
import { cn } from "../ui/cn";
import { useVillageSync } from "../villageSync";

const navLink =
  "whitespace-nowrap rounded-lg px-2.5 py-1.5 font-medium text-muted text-sm transition-colors hover:text-fg max-[420px]:px-2 max-[420px]:text-[13px] max-[340px]:px-1.5 sm:px-3";
const activeNavLink = "bg-surface text-fg shadow-card";

/** The frame around every page: brand and navigation, the page, and the fan content notice. */
export function AppShell() {
  useVillageSync();
  const gameData = useLoadedGameData();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const inVillages = pathname === "/" || pathname.startsWith("/villages/");
  const inPlayers = pathname === "/players" || pathname.startsWith("/players/");
  const inClans = pathname === "/clans" || pathname.startsWith("/clans/");
  const inTools = pathname === "/tools";

  return (
    // The CSP allows no inline <style>: Base UI's few rules are in styles.css instead.
    <CSPProvider disableStyleElements>
      <div className="flex min-h-dvh flex-col">
        <a
          href="#main"
          className="sr-only z-30 rounded-lg bg-accent px-3 py-2 text-accent-fg focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          Skip to content
        </a>
        <header className="sticky top-0 z-20 border-line border-b bg-bg/85 backdrop-blur">
          <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4 max-[420px]:gap-1 max-[420px]:px-3">
            <Link to="/" className="group mr-auto flex items-center gap-2.5 rounded-lg">
              <BrandMark />
              {/* Phones show just the mark, so the nav links fit. */}
              <span className="text-2xl text-game max-[480px]:sr-only">Cocoon</span>
              <span className="hidden text-muted text-sm md:inline">Clash of Clans planner</span>
            </Link>
            <nav
              aria-label="Main"
              className="flex gap-1 rounded-xl border border-line bg-surface-2/70 p-1 max-[420px]:gap-0"
            >
              <Link
                to="/"
                className={cn(navLink, inVillages && activeNavLink)}
                aria-current={inVillages ? "page" : undefined}
              >
                Villages
              </Link>
              <Link
                to="/players"
                className={cn(navLink, inPlayers && activeNavLink)}
                aria-current={inPlayers ? "page" : undefined}
              >
                Players
              </Link>
              <Link
                to="/clans"
                className={cn(navLink, inClans && activeNavLink)}
                aria-current={inClans ? "page" : undefined}
              >
                Clans
              </Link>
              <Link
                to="/tools"
                className={cn(navLink, inTools && activeNavLink)}
                aria-current={inTools ? "page" : undefined}
              >
                Tools
              </Link>
            </nav>
            <ThemeToggle />
            <AccountButton />
          </div>
        </header>

        <main id="main" className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
          <Outlet />
        </main>

        <footer className="mx-auto mt-auto w-full max-w-6xl px-4 pb-6">
          <p className="border-line border-t pt-4 text-muted text-xs">
            This material is unofficial and is not endorsed by Supercell. For more information see{" "}
            <a
              className="underline hover:text-fg"
              href="https://supercell.com/en/fan-content-policy/"
              rel="noreferrer"
              target="_blank"
            >
              Supercell's Fan Content Policy
            </a>
            .{gameData?.gameVersion && <> Game data from version {gameData.gameVersion}.</>}
          </p>
        </footer>
      </div>
    </CSPProvider>
  );
}

/** Cocoon's mark: an elixir drop wound in silk. The same picture is the favicon. */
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
