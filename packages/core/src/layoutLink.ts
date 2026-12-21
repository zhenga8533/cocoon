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

const LINK =
  /^https?:\/\/link\.clashofclans\.com\/[a-z]{2}(?:-[a-z]{2,4})?\/?\?([^#\s]*)(?:#\S*)?$/i;

/** Reads a layout link pasted from the game, or null when the text isn't one. */
export function readGameLayoutLink(text: string): GameLayoutLink | null {
  const query = LINK.exec(text.trim())?.[1];
  if (query === undefined) return null;
  const params = new Map<string, string>();
  for (const pair of query.split("&")) {
    const at = pair.indexOf("=");
    if (at > 0) params.set(pair.slice(0, at), pair.slice(at + 1));
  }
  if (params.get("action") !== "OpenLayout") return null;
  let id: string;
  try {
    id = decodeURIComponent(params.get("id") ?? "");
  } catch {
    return null;
  }
  if (!id || id.length > 300 || !/^[\w:=+/-]+$/.test(id)) return null;
  const hall = /^(TH|BH)(\d{1,2})(?=\D|$)/i.exec(id);
  const village = hall?.[1]?.toUpperCase() === "BH" ? "builderBase" : "home";
  return {
    url: `https://${LINK_HOST}/en?action=OpenLayout&id=${encodeURIComponent(id)}`,
    village,
    ...(hall?.[2] ? { hallLevel: Number(hall[2]) } : {}),
  };
}
