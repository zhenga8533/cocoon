import { Link } from "@tanstack/react-router";
import { Construction } from "lucide-react";
import { buttonVariants } from "../ui/Button";
import { Card } from "../ui/Card";
import { useTitle } from "../useTitle";

export function NotFoundPage() {
  useTitle("Not found");
  return (
    <Card title="Page not found" icon={<Construction />} tone="gold">
      <p className="text-muted">There's nothing at this address.</p>
      <Link to="/" className={buttonVariants({ variant: "secondary", className: "self-start" })}>
        Back to your villages
      </Link>
    </Card>
  );
}
