import { CSPProvider } from "@base-ui/react/csp-provider";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { ThemeToggle } from "../components/ThemeToggle";
import { useLoadedGameData } from "../gameData";
import { cn } from "../ui/cn";

const navLink =
  "whitespace-nowrap rounded-lg px-2.5 py-1.5 font-medium text-muted text-sm transition-colors hover:text-fg sm:px-3";
const activeNavLink = "bg-surface text-fg shadow-card";

/** The frame around every page: brand and navigation, the page, and the fan content notice. */
export function AppShell() {
  const gameData = useLoadedGameData();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const inVillages = pathname === "/" || pathname.startsWith("/villages/");
  const inPlayers = pathname === "/players" || pathname.startsWith("/players/");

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
          <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4">
            <Link to="/" className="group mr-auto flex items-center gap-2.5 rounded-lg">
              <BrandMark />
              <span className="text-2xl text-game">Cocoon</span>
              <span className="hidden text-muted text-sm md:inline">Clash of Clans planner</span>
            </Link>
            <nav
              aria-label="Main"
              className="flex gap-1 rounded-xl border border-line bg-surface-2/70 p-1"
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
                Player lookup
              </Link>
            </nav>
            <ThemeToggle />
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

/** Cocoon's mark: a silk cocoon on the accent colour. */
function BrandMark() {
  return (
    <span
      aria-hidden
      className="grid size-8 place-items-center rounded-lg bg-accent text-accent-fg"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      >
        <ellipse cx="12" cy="12.5" rx="6" ry="8.5" />
        <path d="M6.6 9.2c3.4 1.4 7.4 1.2 10.8-.6M6.1 13.4c3.8 1.6 8 1.4 11.8-.8M7.4 17.6c2.9 1.1 6.1.9 9-.6M12 4V2" />
      </svg>
    </span>
  );
}
