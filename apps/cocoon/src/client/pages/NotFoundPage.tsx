import { Link } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { buttonVariants } from "../ui/Button";
import { useTitle } from "../useTitle";

export function NotFoundPage() {
  useTitle("Not found");
  return (
    <EmptyState
      eyebrow="404"
      title="Nothing built here yet"
      actions={
        <>
          <Link to="/" className={buttonVariants()}>
            Your villages
          </Link>
          <Link to="/players" className={buttonVariants({ variant: "secondary" })}>
            <Search aria-hidden />
            Look up a player
          </Link>
        </>
      }
    >
      This address doesn't lead anywhere: the link may be old, or mistyped.
    </EmptyState>
  );
}
