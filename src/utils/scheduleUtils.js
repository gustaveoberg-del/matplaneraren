import { DEFAULT_TUNING } from "../constants/appConstants";

export function isFriday(date) {
  return date.getDay() === 5;
}

export function isWeekend(date) {
  return [0, 6].includes(date.getDay());
}

export function isDishAllowedForDate(dish, date, dayRules) {
  const rule = dayRules[date.getDay()] ?? { requiredTags: [], blockedTags: [] };
  const hasRequiredTag = rule.requiredTags.length === 0 || rule.requiredTags.some((tag) => dish.tags.includes(tag));
  const hasBlockedTag = rule.blockedTags.some((tag) => dish.tags.includes(tag));
  return hasRequiredTag && !hasBlockedTag;
}

export function scoreDish(dish, date, previousDish, recentDishes = [], recentTags = [], tuning = DEFAULT_TUNING) {
  let score = Math.random() * 10;

  const fatiguePenalty = tuning.fatigueMemory * 0.9;
  const comebackBonus = tuning.comebackSpeed * 0.7;
  const variationPenalty = tuning.variationChaos * 1.4;
  const luxuryPenalty = tuning.luxuryLock * 1.3;
  const fridayBonus = tuning.fridayMagic * 1.3;

  score -= dish.fatigue * fatiguePenalty;

  // Lite comeback-bonus så rätter inte försvinner för alltid.
  if (dish.fatigue > 0 && dish.fatigue <= 2) {
    score += comebackBonus;
  }

  const sameDishRecently = recentDishes.filter((recentDish) => recentDish?.id === dish.id).length;
  score -= sameDishRecently * (18 + tuning.variationChaos * 3);

  const repeatedTags = dish.tags.reduce((sum, tag) => {
    return sum + recentTags.filter((recentTag) => recentTag === tag).length;
  }, 0);
  score -= repeatedTags * variationPenalty;

  if (previousDish) {
    const sharedTags = dish.tags.filter((tag) => previousDish.tags.includes(tag));
    score -= sharedTags.length * (4 + tuning.variationChaos);
  }

  if (isFriday(date) && dish.tags.includes("fredagsmat")) score += fridayBonus;
  if (isFriday(date) && dish.tags.includes("festmat")) score += fridayBonus;

  if (isWeekend(date) && (dish.tags.includes("bjudning") || dish.tags.includes("lyxigt") || dish.tags.includes("festmat"))) {
    score += 3 + tuning.luxuryLock;
  }

  const isLuxury = dish.tags.includes("bjudning") || dish.tags.includes("lyxigt") || dish.tags.includes("dyr") || dish.tags.includes("festmat");
  if (!isWeekend(date) && isLuxury) score -= luxuryPenalty;
  if (!isWeekend(date) && dish.difficulty === "avancerad") score -= 2 + tuning.luxuryLock * 0.4;
  if (!isWeekend(date) && dish.tags.includes("snabbt")) score += 1.5;

  return score;
}

export function chooseBestDish({
  dishes,
  date,
  previousDish,
  schedule,
  index,
  dayRules,
  forcedTag,
  forcedTags = [],
  excludeDishId,
  tuning,
}) {
  const recentDishes = schedule
    .slice(Math.max(0, index - 7), index)
    .map((item) => item.dish);

  const recentTags = schedule
    .slice(Math.max(0, index - 6), index)
    .flatMap((item) => item.dish?.tags ?? []);

  let pool = [...dishes];

  const activeForcedTags =
    forcedTags.length > 0 ? forcedTags : forcedTag ? [forcedTag] : [];

  if (activeForcedTags.length > 0) {
    pool = pool.filter((dish) =>
      dish.tags.some((tag) => activeForcedTags.includes(tag))
    );
  } else {
    const allowed = pool.filter((dish) =>
      isDishAllowedForDate(dish, date, dayRules)
    );

    if (allowed.length > 0) pool = allowed;
  }

  if (excludeDishId) {
    pool = pool.filter((dish) => dish.id !== excludeDishId);
  }

  if (pool.length === 0) return null;

  return pool
    .map((dish) => ({
      dish,
      score:
        scoreDish(dish, date, previousDish, recentDishes, recentTags, tuning) +
        (activeForcedTags.length > 0 ? 50 : 0),
    }))
    .sort((a, b) => b.score - a.score)[0].dish;
}

export function generateSchedule(
  dishes,
  days,
  dayRules,
  tuning = DEFAULT_TUNING,
  weeklyRequirements = []
) {
  if (!dishes.length) return [];

  const schedule = [];

  days.forEach((date, index) => {
    const previousDish = schedule[index - 1]?.dish;

    const weekStartIndex = Math.floor(index / 7) * 7;
    const currentWeekItems = schedule.slice(weekStartIndex, index);

    let requiredTagForToday = "";

    let availableDishes = [...dishes];

    for (const requirement of weeklyRequirements) {
      const currentCount = currentWeekItems.filter((item) =>
        item.dish?.tags?.includes(requirement.tag)
      ).length;

      if (requirement.type === "max" && currentCount >= requirement.count) {
        availableDishes = availableDishes.filter(
          (dish) => !dish.tags.includes(requirement.tag)
        );
      }
    }

    for (const requirement of weeklyRequirements) {
      if (requirement.type !== "min") continue;

      const currentCount = currentWeekItems.filter((item) =>
        item.dish?.tags?.includes(requirement.tag)
      ).length;

      const daysLeftInWeek = 7 - (index - weekStartIndex);
      const stillNeeded = requirement.count - currentCount;

      if (stillNeeded >= daysLeftInWeek) {
        requiredTagForToday = requirement.tag;
        break;
      }
    }

    const dish = chooseBestDish({
      dishes: availableDishes,
      date,
      previousDish,
      schedule,
      index,
      dayRules,
      tuning,
      forcedTag: requiredTagForToday,
    });

    schedule.push({
      id: `${date.toISOString()}-${Math.random()}`,
      date,
      dish,
      downvoted: false,
      forcedTag: requiredTagForToday,
      manuallyForced: false,
    });
  });

  return schedule;
}