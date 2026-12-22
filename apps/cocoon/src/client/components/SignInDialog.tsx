import { Dialog } from "@base-ui/react/dialog";
import { normalizeTag } from "@cocoon/core";
import { type FormEvent, useState } from "react";
import { useSignIn } from "../account";
import { Button, buttonVariants } from "../ui/Button";
import { Field } from "../ui/Field";
import { Input } from "../ui/Input";

/** Signing in with a player tag and API token. Loaded on demand by AccountButton. */
export function SignInDialog({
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
