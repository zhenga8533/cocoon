import { Link } from "@tanstack/react-router";
import { RotateCw } from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { Button, buttonVariants } from "../ui/Button";
import { useTitle } from "../useTitle";

/** What a page shows when it throws: a way to try again, and the error for a bug report. */
export function ErrorPage({ error }: { error: unknown }) {
  useTitle("Something went wrong");
  const message = error instanceof Error ? error.message : String(error);
  return (
    <EmptyState
      title="Something went wrong"
      actions={
        <>
          <Button onClick={() => window.location.reload()}>
            <RotateCw aria-hidden />
            Reload
          </Button>
          <Link to="/" className={buttonVariants({ variant: "secondary" })}>
            Your villages
          </Link>
        </>
      }
    >
      <p>This page hit a problem it couldn't recover from. Your saved villages are safe.</p>
      {message && (
        <details className="mt-3 text-left text-xs">
          <summary className="cursor-pointer">Details</summary>
          <pre className="mt-2 overflow-x-auto whitespace-pre-wrap rounded-lg bg-surface-2 p-3">
            {message}
          </pre>
        </details>
      )}
    </EmptyState>
  );
}
