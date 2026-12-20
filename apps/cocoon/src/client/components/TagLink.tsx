import { normalizeTag } from "@cocoon/core";
import { Link, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { cn } from "../ui/cn";

interface TagLinkProps {
  /** The player's or clan's tag, with or without its `#`. */
  tag: string;
  children: ReactNode;
  className?: string;
  /** Underline on hover. Off for links that style their own hover, like a whole table row. */
  underline?: boolean;
}

/** A player's name (or anything standing for them) linking to their profile. */
export function PlayerLink(props: TagLinkProps) {
  return <TagLink kind="players" {...props} />;
}

/** A clan's name (or badge) linking to its page. */
export function ClanLink(props: TagLinkProps) {
  return <TagLink kind="clans" {...props} />;
}

/**
 * Links a mention to its page, except where there's nothing to link: a stand-in tag (a sample
 * village's), or the page already open.
 */
function TagLink({ kind, tag, ...rest }: TagLinkProps & { kind: Kind }) {
  const normalized = normalizeTag(tag);
  if (!normalized) return <span className={rest.className}>{rest.children}</span>;
  return <RouteLink kind={kind} tag={normalized} {...rest} />;
}

type Kind = "players" | "clans";

function RouteLink({
  kind,
  tag,
  children,
  className,
  underline = true,
}: TagLinkProps & { kind: Kind }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [, openKind, openTag] = pathname.split("/");
  if (openKind === kind && openTag && normalizeTag(decodeURIComponent(openTag)) === tag) {
    return <span className={className}>{children}</span>;
  }
  const linkClass = cn(underline && "hover:underline", className);
  const params = { tag: tag.slice(1) };
  return kind === "players" ? (
    <Link to="/players/$tag" params={params} className={linkClass}>
      {children}
    </Link>
  ) : (
    <Link to="/clans/$tag" params={params} className={linkClass}>
      {children}
    </Link>
  );
}
