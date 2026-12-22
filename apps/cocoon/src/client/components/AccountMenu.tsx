import { Menu } from "@base-ui/react/menu";
import { Link } from "@tanstack/react-router";
import { Cloud, CloudAlert, LogOut, RefreshCw, UserRound } from "lucide-react";
import type { Account } from "../../shared/account";
import { useSignOut } from "../account";
import { cn } from "../ui/cn";
import { useSyncStatus } from "../villageSync";
import { AccountLabel, accountLabelClass } from "./AccountLabel";

const menuItem =
  "flex cursor-default items-center gap-2 rounded-md px-2.5 py-1.5 text-sm outline-none select-none data-highlighted:bg-surface-3 [&_svg]:size-4 [&_svg]:text-muted";

/** The signed-in player's menu. Loaded on demand by AccountButton. */
export function AccountMenu({ account: { tag, name } }: { account: Account }) {
  const signOut = useSignOut();
  return (
    <Menu.Root>
      <Menu.Trigger aria-label={`Account: ${name}`} className={accountLabelClass}>
        <AccountLabel name={name} />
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
