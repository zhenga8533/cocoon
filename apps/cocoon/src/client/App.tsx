import { PlayerLookup } from "./components/PlayerLookup";
import { VillageImport } from "./components/VillageImport";

export function App() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-4xl flex-col gap-8 px-4 py-8">
      <header>
        <h1 className="font-semibold text-3xl tracking-tight">
          Cocoon <span className="text-accent">·</span>{" "}
          <span className="font-normal text-muted text-xl">Clash of Clans planner</span>
        </h1>
        <p className="mt-2 text-muted">
          Plan upgrades, schedule your builders and grow your village from rushed to maxed.
        </p>
      </header>

      <main className="grid items-start gap-6 md:grid-cols-2">
        <PlayerLookup />
        <VillageImport />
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
        .
      </footer>
    </div>
  );
}
