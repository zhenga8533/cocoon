import { UserRound } from "lucide-react";
import { buttonVariants } from "../ui/Button";
import { cn } from "../ui/cn";

/** The look of the account menu's button, shared with what stands in for it while it loads. */
export const accountLabelClass = cn(
  buttonVariants({ variant: "ghost", size: "sm" }),
  "max-sm:size-8 max-sm:px-0",
);

export function AccountLabel({ name }: { name: string }) {
  return (
    <>
      <UserRound aria-hidden />
      <span className="max-w-[10ch] truncate max-sm:sr-only">{name}</span>
    </>
  );
}
