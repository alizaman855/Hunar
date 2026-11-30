/** Quality rating as stars ("★★★☆☆"), or "—" when unrated. Shared by server pages and client forms. */
export const stars = (n: number | null) => (n ? "★".repeat(n) + "☆".repeat(5 - n) : "—");
