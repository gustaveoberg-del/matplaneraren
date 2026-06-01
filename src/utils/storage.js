export function loadFromStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

export function saveToStorage(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

export function reviveScheduleDates(schedule) {
  return Array.isArray(schedule)
    ? schedule.map((item) => ({ ...item, date: new Date(item.date) }))
    : [];
}
