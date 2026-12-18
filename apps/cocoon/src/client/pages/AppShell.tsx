import { Link, Outlet } from "@tanstack/react-router";
import { useLoadedGameData } from "../gameData";

const navLink =
  "rounded-lg px-3 py-1.5 text-muted text-sm hover:bg-surface-2 hover:text-fg data-[status=active]:bg-surface-2 data-[status=active]:text-fg";

/** The frame around every page: brand and navigation, the page, and the fan content notice. */
export function AppShell() {
  const gameData = useLoadedGameData();
  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col gap-8 px-4 py-6">
      <a
        href="#main"
        className="sr-only rounded-lg bg-accent px-3 py-2 text-accent-fg focus:not-sr-only focus:absolute"
      >
        Skip to content
      </a>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <Link to="/" className="flex items-baseline gap-2">
          <span className="font-semibold text-2xl tracking-tight">Cocoon</span>
          <span className="hidden text-muted text-sm sm:inline">Clash of Clans planner</span>
        </Link>
        <nav aria-label="Main" className="flex gap-1">
          <Link to="/" activeOptions={{ exact: true }} className={navLink}>
            Villages
          </Link>
          <Link to="/players" className={navLink}>
            Player lookup
          </Link>
        </nav>
      </header>

      <main id="main" className="flex flex-col gap-6">
        <Outlet />
      </main>

      <footer className="mt-auto border-line border-t pt-4 text-muted text-xs">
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
      </footer>
    </div>
  );
}
