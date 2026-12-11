/**
 * Who watches uploaded film. "ai" (default): the automatic pipeline. When
 * FILM_REVIEW=concierge, uploads wait in a review queue (status IN_REVIEW)
 * and are analyzed by hand in a Claude session (docs/12-concierge-film.md).
 */
export function filmReviewMode(): "ai" | "concierge" {
  return process.env.FILM_REVIEW === "concierge" ? "concierge" : "ai";
}
