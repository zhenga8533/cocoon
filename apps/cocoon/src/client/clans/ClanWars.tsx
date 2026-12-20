import type { Clan } from "@cocoon/coc-api";
import { useQuery } from "@tanstack/react-query";
import { Lock, Swords } from "lucide-react";
import { fetchClanWar, fetchWarLog } from "../api";
import { Card } from "../ui/Card";
import { Skeleton } from "../ui/Skeleton";
import { CurrentWar } from "./CurrentWar";
import { WarLog } from "./WarLog";

/** The API only shares a clan's wars when its war log is public. */
const isPublic = (clan: Clan) => clan.isWarLogPublic !== false;

/** The clan's war now, if it's in one. Nothing when it isn't, or its wars are private. */
export function CurrentWarSection({ clan }: { clan: Clan }) {
  const war = useQuery({
    queryKey: ["clan-war", clan.tag],
    queryFn: () => fetchClanWar(clan.tag),
    enabled: isPublic(clan),
    // A war moves with every attack: catch up while the page is open.
    refetchInterval: 60_000,
  });
  if (!isPublic(clan)) return null;
  if (war.isPending) return <Skeleton className="h-48 rounded-2xl" />;
  if (war.isError) {
    return (
      <Card title="Current war" icon={<Swords />} tone="danger">
        <p className="text-danger text-sm">{war.error.message}</p>
      </Card>
    );
  }
  return <CurrentWar war={war.data} />;
}

/** The clan's last wars, or why they can't be shown. */
export function WarLogSection({ clan }: { clan: Clan }) {
  const log = useQuery({
    queryKey: ["clan-warlog", clan.tag],
    queryFn: () => fetchWarLog(clan.tag),
    enabled: isPublic(clan),
  });
  if (!isPublic(clan)) {
    return (
      <Card title="Wars" icon={<Lock />} tone="sky">
        <p className="text-muted text-sm">
          {clan.name} keeps its war log private, so the Clash of Clans API doesn't share its wars. A
          leader or co-leader can make it public in the clan's settings in the game.
        </p>
      </Card>
    );
  }
  if (log.isPending) return <Skeleton className="h-64 rounded-2xl" />;
  if (log.isError) {
    return (
      <Card title="War log" icon={<Swords />} tone="sky">
        <p className="text-danger text-sm">{log.error.message}</p>
      </Card>
    );
  }
  return <WarLog entries={log.data} />;
}
