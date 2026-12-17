/**
 * Short dish refs for the chef prompt.
 *
 * A dish UUID costs ~20 Gemini tokens; a menu of ~200 dishes repeats one per
 * INDEX line, FULL card and pairs_with entry, and the model echoes them back in
 * DISH_IDS. The prompt uses a short prefix of each UUID instead (6 hex chars,
 * longer only on a collision), and the reply is expanded back to full UUIDs
 * before any parser sees it. Refs derive from the UUID itself, so the same
 * menu always yields the same prompt text and the Gemini menu cache stays warm.
 */

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const MIN_REF = 6;

export type DishRefCodec = {
  /** Replace every known dish UUID in prompt text with its short ref. */
  compress: (text: string) => string;
  /** Turn short refs in a model reply (DISH_IDS line, [id:…] tags) back into UUIDs. */
  expand: (text: string) => string;
};

export function buildDishRefCodec(ids: Array<string | null | undefined>): DishRefCodec {
  const uuids = [
    ...new Set(
      ids
        .map((id) => String(id ?? "").toLowerCase())
        .filter((id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)),
    ),
  ];
  const hex = (id: string) => id.replace(/-/g, "");
  let length = MIN_REF;
  while (
    length < 32 &&
    new Set(uuids.map((id) => hex(id).slice(0, length))).size !== uuids.length
  ) {
    length += 2;
  }
  const toRef = new Map(uuids.map((id) => [id, hex(id).slice(0, length)] as const));
  const toUuid = new Map(uuids.map((id) => [hex(id).slice(0, length), id] as const));

  const expandToken = (token: string) => {
    const key = token.replace(/^\[?(?:id:)?#?/i, "").replace(/\]$/, "").trim().toLowerCase();
    return toUuid.get(key) ?? token;
  };

  return {
    compress: (text) =>
      text.replace(UUID_RE, (match) => toRef.get(match.toLowerCase()) ?? match),
    expand: (text) =>
      text
        .replace(/\[id:\s*([0-9a-f]+)\s*\]/gi, (match, ref: string) => {
          const id = toUuid.get(ref.toLowerCase());
          return id ? `[id:${id}]` : match;
        })
        .replace(
          /(\*?\*?DISH_IDS?\*?\*?:[ \t]*)([^\n]*)$/im,
          (_match, prefix: string, list: string) => {
            if (/^\s*none\b/i.test(list)) return `${prefix}${list}`;
            const tokens = list.split(/[\s,;]+/).filter(Boolean);
            return `${prefix}${tokens.map(expandToken).join(",")}`;
          },
        ),
  };
}
