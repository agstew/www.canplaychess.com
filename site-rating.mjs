export function formatSiteRating(previousRating, newRating) {
  if (!Number.isInteger(previousRating) || !Number.isInteger(newRating)) {
    return 'Rating unavailable.';
  }
  const change = newRating - previousRating;
  return `Site rating: ${newRating} (${change >= 0 ? '+' : ''}${change})`;
}
