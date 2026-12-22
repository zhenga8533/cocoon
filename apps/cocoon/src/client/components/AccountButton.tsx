import { LogIn } from "lucide-react";
import { type ComponentProps, type ComponentType, lazy, Suspense, useState } from "react";
import type { Account } from "../../shared/account";
import { useAccount } from "../account";
import { Button } from "../ui/Button";
import { AccountLabel, accountLabelClass } from "./AccountLabel";

// The dialog and menu load when needed: most first visits use neither. If one can't load, the
// refresh notice says so (see appUpdate.ts) and the rest of the page keeps working.
const loadSignInDialog = () => import("./SignInDialog");
type SignInDialogProps = ComponentProps<
  Awaited<ReturnType<typeof loadSignInDialog>>["SignInDialog"]
>;
const SignInDialog = lazy<ComponentType<SignInDialogProps>>(() =>
  loadSignInDialog().then(
    (m) => ({ default: m.SignInDialog }),
    () => ({ default: () => null }),
  ),
);
const AccountMenu = lazy(() =>
  import("./AccountMenu").then(
    (m) => ({ default: m.AccountMenu }),
    () => ({ default: AccountMenuLoading }),
  ),
);

/** Sign in, or the signed-in player's menu. */
export function AccountButton() {
  const account = useAccount();
  const [open, setOpen] = useState(false);
  // Kept once opened, so the dialog can animate closed.
  const [opened, setOpened] = useState(false);
  const preload = () => void loadSignInDialog().catch(() => {});

  if (account.isPending) return <span aria-hidden className="size-8" />;
  if (!account.data) {
    return (
      <>
        <Button
          variant="ghost"
          size="sm"
          onPointerEnter={preload}
          onFocus={preload}
          onClick={() => {
            setOpened(true);
            setOpen(true);
          }}
          className="max-sm:size-8 max-sm:px-0"
        >
          <LogIn aria-hidden />
          <span className="max-sm:sr-only">Sign in</span>
        </Button>
        {opened && (
          <Suspense>
            <SignInDialog open={open} onOpenChange={setOpen} />
          </Suspense>
        )}
      </>
    );
  }
  return (
    <Suspense fallback={<AccountMenuLoading account={account.data} />}>
      <AccountMenu account={account.data} />
    </Suspense>
  );
}

/** Looks like the menu's button, which takes its place once loaded. */
function AccountMenuLoading({ account }: { account: Account }) {
  return (
    <span className={accountLabelClass}>
      <AccountLabel name={account.name} />
    </span>
  );
}
