/**
 * Short badge text for a business: first letter of up to three words ("Shree Tirupati
 * Scaffolding" → "STS"), or the first two letters of a one-word name ("Sharma" → "SH").
 */
export function businessInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return words
    .slice(0, 3)
    .map(w => w[0])
    .join('')
    .toUpperCase();
}
