export function todayAtMidnight() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export function getNextMonday() {
  const start = todayAtMidnight();
  const day = start.getDay();
  const daysUntilNextMonday = day === 1 ? 7 : (8 - day) % 7;
  const nextMonday = new Date(start);
  nextMonday.setDate(start.getDate() + daysUntilNextMonday);
  return nextMonday;
}

export function getPlanDays(weeksToShow, startMode) {
  const start = startMode === "nextMonday" ? getNextMonday() : todayAtMidnight();
  return Array.from({ length: weeksToShow * 7 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return date;
  });
}

export function getISOWeek(date) {
  const tempDate = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNumber = tempDate.getUTCDay() || 7;
  tempDate.setUTCDate(tempDate.getUTCDate() + 4 - dayNumber);
  const yearStart = new Date(Date.UTC(tempDate.getUTCFullYear(), 0, 1));
  return Math.ceil((((tempDate - yearStart) / 86400000) + 1) / 7);
}

export function groupScheduleByWeek(schedule) {
  const grouped = {};

  schedule.forEach((item) => {
    const week = getISOWeek(item.date);
    if (!grouped[week]) grouped[week] = [];
    grouped[week].push(item);
  });

  return Object.entries(grouped).map(([week, items]) => ({
    week,
    items: items.sort((a, b) => a.date - b.date),
  }));
}

export function weekdayName(date) {
  return date.toLocaleDateString("sv-SE", { weekday: "short" }).toUpperCase();
}

export function dateLabel(date) {
  return date.toLocaleDateString("sv-SE", { day: "numeric", month: "short" }).toUpperCase();
}

