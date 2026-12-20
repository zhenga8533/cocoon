import { Dialog } from "@base-ui/react/dialog";
import { Menu } from "@base-ui/react/menu";
import { normalizeTag } from "@cocoon/core";
import { Link } from "@tanstack/react-router";
import { Cloud, CloudAlert, LogIn, LogOut, RefreshCw, UserRound } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useAccount, useSignIn, useSignOut } from "../account";
import { Button, buttonVariants } from "../ui/Button";
import { cn } from "../ui/cn";
import { Field } from "../ui/Field";
import { Input } from "../ui/Input";
import { useSyncStatus } from "../villageSync";

const menuItem =
  "flex cursor-default items-center gap-2 rounded-md px-2.5 py-1.5 text-sm outline-none select-none data-highlighted:bg-surface-3 [&_svg]:size-4 [&_svg]:text-muted";

/** Sign in, or the signed-in player's menu. */
export function AccountButton() {
  const account = useAccount();
  const signOut = useSignOut();
  const [open, setOpen] = useState(false);

  if (account.isPending) return <span aria-hidden className="size-8" />;
  if (!account.data) {
    return (
      <>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setOpen(true)}
          className="max-sm:size-8 max-sm:px-0"
        >
          <LogIn aria-hidden />
          <span className="max-sm:sr-only">Sign in</span>
        </Button>
        <SignInDialog open={open} onOpenChange={setOpen} />
      </>
    );
  }
  const { tag, name } = account.data;
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={`Account: ${name}`}
        className={cn(
          buttonVariants({ variant: "ghost", size: "sm" }),
          "max-sm:size-8 max-sm:px-0",
        )}
      >
        <UserRound aria-hidden />
        <span className="max-w-[10ch] truncate max-sm:sr-only">{name}</span>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner className="z-50 outline-none" sideOffset={6} align="end">
          <Menu.Popup className="min-w-48 origin-(--transform-origin) rounded-lg border border-line bg-surface-2 p-1 text-fg shadow-xl transition-[scale,opacity] duration-100 data-ending-style:scale-95 data-starting-style:scale-95 data-ending-style:opacity-0 data-starting-style:opacity-0">
            <div className="px-2.5 py-1.5">
              <p className="truncate font-medium text-sm">{name}</p>
              <p className="text-muted text-xs">{tag}</p>
            </div>
            <SyncLine />
            <Menu.Separator className="my-1 h-px bg-line" />
            <Menu.Item
              className={menuItem}
              render={<Link to="/players/$tag" params={{ tag: tag.slice(1) }} />}
            >
              <UserRound aria-hidden />
              Your profile
            </Menu.Item>
            <Menu.Item className={menuItem} onClick={() => signOut.mutate()}>
              <LogOut aria-hidden />
              Sign out
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

function SignInDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const signIn = useSignIn();
  const [tag, setTag] = useState("");
  const [token, setToken] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const normalized = normalizeTag(tag);
    if (!normalized) {
      setProblem("That isn't a valid player tag. It starts with # and is on your profile.");
      return;
    }
    if (!token.trim()) {
      setProblem("Paste your API token from the game's settings.");
      return;
    }
    setProblem(null);
    signIn.mutate(
      { tag: normalized, token: token.trim() },
      {
        onSuccess: () => {
          setToken("");
          onOpenChange(false);
        },
        onError: (err) => setProblem(err.message),
      },
    );
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next) => onOpenChange(next)}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/60 transition-opacity data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-xl border border-line bg-surface p-6 text-fg shadow-2xl transition-[scale,opacity] data-ending-style:scale-95 data-starting-style:scale-95 data-ending-style:opacity-0 data-starting-style:opacity-0">
          <div className="flex flex-col gap-1">
            <Dialog.Title className="text-2xl text-game">Sign in</Dialog.Title>
            <Dialog.Description className="text-muted text-sm">
              Prove the account is yours with the API token the game shows you. Signing in syncs
              your saved villages across devices and starts recording your clan's wars and raid
              weekends.
            </Dialog.Description>
          </div>
          <ol className="flex list-decimal flex-col gap-1 rounded-lg bg-surface-2 py-3 pr-3 pl-8 text-sm">
            <li>In Clash of Clans, open Settings, then More Settings.</li>
            <li>
              Under <span className="font-medium">API Token</span>, tap Show, then Copy.
            </li>
            <li>Paste it below with your player tag.</li>
          </ol>
          <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
            <Field label="Player tag" stacked>
              <Input
                value={tag}
                onValueChange={setTag}
                placeholder="#899QVV9"
                autoComplete="username"
                autoCapitalize="characters"
                spellCheck={false}
              />
            </Field>
            <Field label="API token" stacked>
              <Input
                value={token}
                onValueChange={setToken}
                placeholder="abcd1234"
                autoComplete="off"
                spellCheck={false}
              />
            </Field>
            {problem && (
              <p role="alert" className="text-danger text-sm">
                {problem}
              </p>
            )}
            <p className="text-muted text-xs">
              Cocoon checks the token with Supercell once and doesn't keep it. A token can't change
              anything in your account.
            </p>
            <div className="flex justify-end gap-2">
              <Dialog.Close className={buttonVariants({ variant: "secondary", size: "sm" })}>
                Cancel
              </Dialog.Close>
              <Button type="submit" size="sm" disabled={signIn.isPending}>
                {signIn.isPending ? "Checking…" : "Sign in"}
              </Button>
            </div>
          </form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** How the saved villages' sync stands, under the player's name. */
function SyncLine() {
  const sync = useSyncStatus();
  const [icon, text, tone] =
    sync.state === "error"
      ? [<CloudAlert key="i" />, "Couldn't sync villages", "text-danger"]
      : sync.state === "synced"
        ? [<Cloud key="i" />, "Villages synced", "text-muted"]
        : [<RefreshCw key="i" />, "Syncing villages…", "text-muted"];
  return (
    <p
      className={cn("flex items-center gap-1.5 px-2.5 pb-1.5 text-xs [&_svg]:size-3.5", tone)}
      title={sync.state === "error" ? sync.message : undefined}
    >
      <span aria-hidden className="contents">
        {icon}
      </span>
      {text}
    </p>
  );
}
