/**
 * The game's own layout links. "Copy Layout Link" in the game's layout editor gives a link that
 * opens that layout in the game, ready to copy into a base. The layout itself stays on
 * Supercell's servers: the link only names it, so a layout drawn here can't become one.
 */

const LINK_HOST = "link.clashofclans.com";

export interface GameLayoutLink {
  /** The link, tidied: https, the English path and only the parameters the game reads. */
  url: string;
  village: "home" | "builderBase";
  /** The hall level the layout is for, when the link says. */
  hallLevel?: number;
}

/** Reads a layout link pasted from the game, or null when the text isn't one. */
export function readGameLayoutLink(text: string): GameLayoutLink | null {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    return null;
  }
  if (url.hostname !== LINK_HOST || !/^\/[a-z]{2}(-[a-z]{2,4})?\/?$/i.test(url.pathname)) {
    return null;
  }
  if (url.searchParams.get("action") !== "OpenLayout") return null;
  const id = url.searchParams.get("id");
  if (!id || id.length > 300 || !/^[\w:%=+/-]+$/.test(id)) return null;
  const hall = /^(TH|BH)(\d{1,2})\b/i.exec(id);
  const village = hall?.[1]?.toUpperCase() === "BH" ? "builderBase" : "home";
  const tidy = new URL(`https://${LINK_HOST}/en`);
  tidy.searchParams.set("action", "OpenLayout");
  tidy.searchParams.set("id", id);
  return {
    url: tidy.toString(),
    village,
    ...(hall?.[2] ? { hallLevel: Number(hall[2]) } : {}),
  };
}
