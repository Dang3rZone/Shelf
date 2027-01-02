const two = number => String(number).padStart(2, '0');

/** 3:07 or 11:03:07 */
export function clock(seconds) {
  const hours = Math.floor(seconds / 3600), minutes = Math.floor(seconds / 60) % 60, rest = two(Math.floor(seconds % 60));
  return hours ? `${hours}:${two(minutes)}:${rest}` : `${minutes}:${rest}`;
}

/** 7 min or 11 h 3 min */
export function spoken(seconds) {
  const minutes = Math.max(Math.round(seconds / 60), 1);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}
