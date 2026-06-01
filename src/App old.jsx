import React, { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  LogOut,
  Pencil,
  Plus,
  Settings,
  Shuffle,
  Sparkles,
  ThumbsDown,
  Trash2,
  Upload,
  UserRound,
  Utensils,
  X,
} from "lucide-react";
import * as XLSX from "xlsx";
import "./App.css";

const DEFAULT_TAGS = [
  "fisk",
  "fläsk",
  "pasta",
  "asiatiskt",
  "vegetariskt",
  "fredagsmat",
  "bjudning",
  "lyxigt",
  "snabbt",
  "avancerat",
  "enkelt",
  "kyckling",
  "nöt",
  "dyr",
  "festmat",
];

const REASONS = [
  { label: "Inte sugen", penalty: 3 },
  { label: "Åt nyligen", penalty: 4 },
  { label: "För krånglig", penalty: 2 },
  { label: "För dyr", penalty: 2 },
];

const WEEKDAYS = [
  { index: 1, label: "MÅN" },
  { index: 2, label: "TIS" },
  { index: 3, label: "ONS" },
  { index: 4, label: "TOR" },
  { index: 5, label: "FRE" },
  { index: 6, label: "LÖR" },
  { index: 0, label: "SÖN" },
];

const DEFAULT_DAY_RULES = {
  0: { requiredTags: [], blockedTags: [] },
  1: { requiredTags: [], blockedTags: [] },
  2: { requiredTags: [], blockedTags: [] },
  3: { requiredTags: [], blockedTags: [] },
  4: { requiredTags: [], blockedTags: [] },
  5: { requiredTags: [], blockedTags: [] },
  6: { requiredTags: [], blockedTags: [] },
};

const DEFAULT_TUNING = {
  comebackSpeed: 3,
  variationChaos: 4,
  luxuryLock: 4,
  fatigueMemory: 4,
  fridayMagic: 5,
};

const PASTELS = ["retro-green", "retro-yellow", "retro-orange", "retro-cream"];

function normalizeTag(value) {
  return String(value ?? "").trim().toLowerCase();
}

function loadFromStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function saveToStorage(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function reviveScheduleDates(schedule) {
  return Array.isArray(schedule)
    ? schedule.map((item) => ({ ...item, date: new Date(item.date) }))
    : [];
}

function todayAtMidnight() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function getNextMonday() {
  const start = todayAtMidnight();
  const day = start.getDay();
  const daysUntilNextMonday = day === 1 ? 7 : (8 - day) % 7;
  const nextMonday = new Date(start);
  nextMonday.setDate(start.getDate() + daysUntilNextMonday);
  return nextMonday;
}

function getPlanDays(weeksToShow, startMode) {
  const start = startMode === "nextMonday" ? getNextMonday() : todayAtMidnight();
  return Array.from({ length: weeksToShow * 7 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return date;
  });
}

function getISOWeek(date) {
  const tempDate = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNumber = tempDate.getUTCDay() || 7;
  tempDate.setUTCDate(tempDate.getUTCDate() + 4 - dayNumber);
  const yearStart = new Date(Date.UTC(tempDate.getUTCFullYear(), 0, 1));
  return Math.ceil((((tempDate - yearStart) / 86400000) + 1) / 7);
}

function groupScheduleByWeek(schedule) {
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

function weekdayName(date) {
  return date.toLocaleDateString("sv-SE", { weekday: "short" }).toUpperCase();
}

function dateLabel(date) {
  return date.toLocaleDateString("sv-SE", { day: "numeric", month: "short" }).toUpperCase();
}

function isFriday(date) {
  return date.getDay() === 5;
}

function isWeekend(date) {
  return [0, 6].includes(date.getDay());
}

function isDishAllowedForDate(dish, date, dayRules) {
  const rule = dayRules[date.getDay()] ?? { requiredTags: [], blockedTags: [] };
  const hasRequiredTag = rule.requiredTags.length === 0 || rule.requiredTags.some((tag) => dish.tags.includes(tag));
  const hasBlockedTag = rule.blockedTags.some((tag) => dish.tags.includes(tag));
  return hasRequiredTag && !hasBlockedTag;
}

function scoreDish(dish, date, previousDish, recentDishes = [], recentTags = [], tuning = DEFAULT_TUNING) {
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

function chooseBestDish({ dishes, date, previousDish, schedule, index, dayRules, forcedTag, excludeDishId, tuning }) {
  const recentDishes = schedule.slice(Math.max(0, index - 7), index).map((item) => item.dish);
  const recentTags = schedule
    .slice(Math.max(0, index - 6), index)
    .flatMap((item) => item.dish?.tags ?? []);

  let pool = [...dishes];

  if (forcedTag) {
    pool = pool.filter((dish) => dish.tags.includes(forcedTag));
  } else {
    const allowed = pool.filter((dish) => isDishAllowedForDate(dish, date, dayRules));
    if (allowed.length > 0) pool = allowed;
  }

  if (excludeDishId) {
    pool = pool.filter((dish) => dish.id !== excludeDishId);
  }

  if (pool.length === 0) return null;

  return pool
    .map((dish) => ({
      dish,
      score: scoreDish(dish, date, previousDish, recentDishes, recentTags, tuning) + (forcedTag ? 50 : 0),
    }))
    .sort((a, b) => b.score - a.score)[0].dish;
}

function generateSchedule(dishes, days, dayRules, tuning = DEFAULT_TUNING) {
  if (!dishes.length) return [];
  const schedule = [];

  days.forEach((date, index) => {
    const previousDish = schedule[index - 1]?.dish;
    const dish = chooseBestDish({
      dishes,
      date,
      previousDish,
      schedule,
      index,
      dayRules,
      tuning,
    });

    schedule.push({
      id: `${date.toISOString()}-${Math.random()}`,
      date,
      dish,
      downvoted: false,
      forcedTag: "",
      manuallyForced: false,
    });
  });

  return schedule;
}

function TagChip({ tag }) {
  return <span className="tag-chip">{tag}</span>;
}

function LoginScreen({ onLogin }) {
  const [name, setName] = useState("Gustav");
  const [email, setEmail] = useState("gustav@example.com");

  return (
    <div className="page">
      <div className="login-layout">
        <div className="hero-card pixel-card">
          <div className="pixel-pill"><Sparkles size={16} /> 8-BIT MEAL PLANNER</div>
          <h1>MATPLANERAREN</h1>
          <p>BYGG DITT EGET MATBIBLIOTEK. TAGGA RÄTTER. GENERERA ETT SCHEMA. DOWNVOTA NÄR DU INTE ÄR SUGEN.</p>
          <div className="mini-grid">
            <div>TAGGAR</div>
            <div>DOWNVOTE</div>
            <div>SCHEMA</div>
          </div>
        </div>

        <div className="card login-card pixel-card">
          <div className="section-title">
            <div className="icon-bubble"><UserRound size={20} /></div>
            <div>
              <h2>LOGGA IN</h2>
              <p>LOKAL DEMO</p>
            </div>
          </div>
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="NAMN" />
          <input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="E-POST" />
          <input type="password" value="password" readOnly />
          <button className="primary-button" onClick={() => onLogin({ name, email })}>STARTA</button>
          <p className="hint">SENARE: RIKTIGA KONTON MED SUPABASE.</p>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(() => loadFromStorage("matplaneraren-user", null));
  const [dishes, setDishes] = useState(() => loadFromStorage("matplaneraren-dishes", []));
  const [schedule, setSchedule] = useState(() => reviveScheduleDates(loadFromStorage("matplaneraren-schedule", [])));
  const [customTags, setCustomTags] = useState(() => loadFromStorage("matplaneraren-custom-tags", []));
  const [askAboutExcelTags, setAskAboutExcelTags] = useState(() => loadFromStorage("matplaneraren-ask-excel-tags", false));
  const [dayRules, setDayRules] = useState(() => loadFromStorage("matplaneraren-day-rules", DEFAULT_DAY_RULES));
  const [weeksToShow, setWeeksToShow] = useState(() => loadFromStorage("matplaneraren-weeks-to-show", 4));
  const [scheduleStartMode, setScheduleStartMode] = useState(() => loadFromStorage("matplaneraren-start-mode", "current"));
  const [tuning, setTuning] = useState(() => loadFromStorage("matplaneraren-tuning", DEFAULT_TUNING));

  const [viewMode, setViewMode] = useState("week");
  const [showSettings, setShowSettings] = useState(false);
  const [editingDish, setEditingDish] = useState(null);
  const [pendingImport, setPendingImport] = useState(null);
  const [forceMenuItem, setForceMenuItem] = useState(null);
  const [selectedRuleDay, setSelectedRuleDay] = useState(5);

  const [newName, setNewName] = useState("");
  const [selectedTags, setSelectedTags] = useState([]);
  const [difficulty, setDifficulty] = useState("vardag");
  const [newTag, setNewTag] = useState("");
  const [forceTagDraft, setForceTagDraft] = useState("");
  const [manualDishDraft, setManualDishDraft] = useState("");

  const [message, setMessage] = useState("");
  const [importStats, setImportStats] = useState(null);

  const allTags = useMemo(() => [...DEFAULT_TAGS, ...customTags], [customTags]);
  const weeklySchedule = useMemo(() => groupScheduleByWeek(schedule), [schedule]);
  const visibleTitle = useMemo(() => {
    const first = schedule[0]?.date ?? todayAtMidnight();
    return first.toLocaleDateString("sv-SE", { month: "long", year: "numeric" }).toUpperCase();
  }, [schedule]);

  useEffect(() => saveToStorage("matplaneraren-user", user), [user]);
  useEffect(() => saveToStorage("matplaneraren-dishes", dishes), [dishes]);
  useEffect(() => saveToStorage("matplaneraren-schedule", schedule), [schedule]);
  useEffect(() => saveToStorage("matplaneraren-custom-tags", customTags), [customTags]);
  useEffect(() => saveToStorage("matplaneraren-ask-excel-tags", askAboutExcelTags), [askAboutExcelTags]);
  useEffect(() => saveToStorage("matplaneraren-day-rules", dayRules), [dayRules]);
  useEffect(() => saveToStorage("matplaneraren-weeks-to-show", weeksToShow), [weeksToShow]);
  useEffect(() => saveToStorage("matplaneraren-start-mode", scheduleStartMode), [scheduleStartMode]);
  useEffect(() => saveToStorage("matplaneraren-tuning", tuning), [tuning]);

  if (!user) return <LoginScreen onLogin={setUser} />;

  function addDish() {
    if (!newName.trim()) return;
    const dish = {
      id: Date.now(),
      name: newName.trim(),
      tags: selectedTags,
      difficulty,
      fatigue: 0,
    };
    setDishes((current) => [...current, dish]);
    setNewName("");
    setSelectedTags([]);
    setDifficulty("vardag");
    setMessage("Rätt sparad. Tryck GENERERA MÅNAD för att uppdatera schema.");
  }

  function deleteDish(id) {
    setDishes((current) => current.filter((dish) => dish.id !== id));
    setMessage("Rätt borttagen. Tryck GENERERA MÅNAD för att uppdatera schema.");
  }

  function startEditDish(dish) {
    setEditingDish({ ...dish, tags: [...dish.tags] });
  }

  function toggleNewDishTag(tag) {
    setSelectedTags((current) => (current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag]));
  }

  function toggleEditingDishTag(tag) {
    setEditingDish((current) => {
      if (!current) return current;
      return {
        ...current,
        tags: current.tags.includes(tag) ? current.tags.filter((item) => item !== tag) : [...current.tags, tag],
      };
    });
  }

  function saveEditedDish() {
    if (!editingDish?.name.trim()) return;
    setDishes((current) => current.map((dish) => (dish.id === editingDish.id ? {
      ...dish,
      name: editingDish.name.trim(),
      tags: editingDish.tags,
      difficulty: editingDish.difficulty,
    } : dish)));
    setEditingDish(null);
    setMessage("Ändringar sparade. Tryck GENERERA MÅNAD för att uppdatera schema.");
  }

  function regenerateSchedule() {
    if (dishes.length < 3) {
      setMessage("Lägg till minst 3 rätter först.");
      return;
    }
    setSchedule(generateSchedule(dishes, getPlanDays(weeksToShow, scheduleStartMode), dayRules, tuning));
    setMessage("Nytt schema genererat.");
  }

  function decayFatigue() {
    setDishes((current) => current.map((dish) => ({ ...dish, fatigue: Math.max(0, dish.fatigue - 1) })));
    setMessage("Alla rätter blev lite mindre uttjatade.");
  }

  function downvote(item, reason) {
    if (!item.dish) return;

    const updatedDishes = dishes.map((dish) => (dish.id === item.dish.id ? {
      ...dish,
      fatigue: Math.min(5, dish.fatigue + reason.penalty),
    } : dish));

    setDishes(updatedDishes);

    setSchedule((current) => current.map((row, index) => {
      if (row.id !== item.id) return row;
      const previousDish = current[index - 1]?.dish;
      const forcedTag = row.forcedTag || "";
      const nextDish = chooseBestDish({
        dishes: updatedDishes,
        date: row.date,
        previousDish,
        schedule: current,
        index,
        dayRules,
        forcedTag,
        tuning,
        excludeDishId: row.dish?.id,
      });

      if (!nextDish) return row;

      return {
        ...row,
        dish: nextDish,
        downvoted: true,
        manuallyForced: false,
      };
    }));
  }

  function openForceMenu(item) {
    setForceMenuItem(item);
    setForceTagDraft(item.forcedTag || "");
    setManualDishDraft("");
  }

  function closeForceMenu() {
    setForceMenuItem(null);
    setForceTagDraft("");
    setManualDishDraft("");
  }

  function applyForcedTag() {
    if (!forceMenuItem || !forceTagDraft) return;
    setSchedule((current) => current.map((row, index) => {
      if (row.id !== forceMenuItem.id) return row;
      const previousDish = current[index - 1]?.dish;
      const nextDish = chooseBestDish({
        dishes,
        date: row.date,
        previousDish,
        schedule: current,
        index,
        dayRules,
        forcedTag: forceTagDraft,
        tuning,
        excludeDishId: row.dish?.id,
      });

      if (!nextDish) {
        setMessage(`Hittade ingen rätt med taggen ${forceTagDraft}.`);
        return row;
      }

      setMessage(`Force majeure: ${forceTagDraft} på ${dateLabel(row.date)}.`);
      return {
        ...row,
        dish: nextDish,
        forcedTag: forceTagDraft,
        manuallyForced: false,
        downvoted: true,
      };
    }));
    closeForceMenu();
  }

  function applyManualDish() {
    if (!forceMenuItem || !manualDishDraft) return;
    const chosenDish = dishes.find((dish) => dish.id === Number(manualDishDraft));
    if (!chosenDish) return;

    setSchedule((current) => current.map((row) => (row.id === forceMenuItem.id ? {
      ...row,
      dish: chosenDish,
      forcedTag: "",
      manuallyForced: true,
      downvoted: true,
    } : row)));

    setMessage(`Force majeure: ${chosenDish.name} på ${dateLabel(forceMenuItem.date)}.`);
    closeForceMenu();
  }

  function addCustomTag() {
    const cleaned = normalizeTag(newTag);
    if (!cleaned || allTags.includes(cleaned)) return;
    setCustomTags((current) => [...current, cleaned]);
    setNewTag("");
  }

  function deleteCustomTag(tag) {
    setCustomTags((current) => current.filter((item) => item !== tag));
    setDishes((current) => current.map((dish) => ({ ...dish, tags: dish.tags.filter((item) => item !== tag) })));
    setSelectedTags((current) => current.filter((item) => item !== tag));
  }

  function toggleDayRuleTag(dayIndex, type, tag) {
    setDayRules((current) => {
      const dayRule = current[dayIndex] ?? { requiredTags: [], blockedTags: [] };
      const currentTags = dayRule[type] ?? [];
      return {
        ...current,
        [dayIndex]: {
          ...dayRule,
          [type]: currentTags.includes(tag) ? currentTags.filter((item) => item !== tag) : [...currentTags, tag],
        },
      };
    });
  }

  function updateTuning(key, value) {
    setTuning((current) => ({ ...current, [key]: Number(value) }));
  }

  function resetTuning() {
    setTuning(DEFAULT_TUNING);
  }

  function fatigueStatus(dish) {
    if (dish.fatigue >= 5) return "PÅ IS";
    if (dish.fatigue >= 3) return "VILAR";
    if (dish.fatigue >= 1) return "LITE UTTJATAD";
    return "REDO";
  }

  function clearDayRules() {
    if (!window.confirm("Nollställ alla veckodagsregler?")) return;
    setDayRules(DEFAULT_DAY_RULES);
  }

  function nukeAllDishes() {
    if (!window.confirm("Ta bort ALLA maträtter och hela schemat?")) return;
    setDishes([]);
    setSchedule([]);
    setMessage("Alla maträtter och schemat är borttagna.");
    setImportStats(null);
    localStorage.removeItem("matplaneraren-dishes");
    localStorage.removeItem("matplaneraren-schedule");
  }

  function logout() {
    localStorage.removeItem("matplaneraren-user");
    setUser(null);
  }

  function parseExcelRows(workbook) {
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rawRows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
    const nonEmptyRows = rawRows.filter((row) => row.some((cell) => String(cell).trim() !== ""));

    if (!nonEmptyRows.length) {
      return { sheetName, totalRows: 0, importedDishes: [], skippedRows: [] };
    }

    const firstRow = nonEmptyRows[0].map((cell) => normalizeTag(cell));
    const hasHeaders = firstRow.includes("namn") || firstRow.includes("name");
    const nameIndex = hasHeaders ? firstRow.findIndex((cell) => ["namn", "name"].includes(cell)) : 0;
    const tagsIndex = hasHeaders
      ? firstRow.findIndex((cell) => ["taggar", "tags", "kategori", "kategorier", "category", "categories"].includes(cell))
      : 1;
    const difficultyIndex = hasHeaders
      ? firstRow.findIndex((cell) => ["svårighet", "svarighet", "difficulty"].includes(cell))
      : 2;

    const dataRows = hasHeaders ? nonEmptyRows.slice(1) : nonEmptyRows;
    const skippedRows = [];

    const importedDishes = dataRows.map((row, index) => {
      const name = row[nameIndex];
      if (!String(name).trim()) {
        skippedRows.push(index + (hasHeaders ? 2 : 1));
        return null;
      }

      const tagsRaw = tagsIndex >= 0 ? row[tagsIndex] : "";
      const difficultyRaw = difficultyIndex >= 0 ? row[difficultyIndex] : "";
      const tags = String(tagsRaw).split(",").map((tag) => normalizeTag(tag)).filter(Boolean);
      const difficultyValue = normalizeTag(difficultyRaw);
      const parsedDifficulty = ["enkel", "vardag", "avancerad"].includes(difficultyValue) ? difficultyValue : "ej vald";

      return {
        id: Date.now() + index,
        name: String(name).trim(),
        tags,
        difficulty: parsedDifficulty,
        fatigue: 0,
      };
    }).filter(Boolean);

    return {
      sheetName,
      totalRows: dataRows.length,
      importedDishes,
      skippedRows,
    };
  }

  function importExcel(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (loadEvent) => {
      try {
        const data = new Uint8Array(loadEvent.target.result);
        const workbook = XLSX.read(data, { type: "array" });
        const result = parseExcelRows(workbook);

        if (!result.importedDishes.length) {
          setMessage("Hittade inga maträtter. Använd rubriken namn eller lägg maträttsnamn i kolumn A.");
          setImportStats({
            sheetName: result.sheetName,
            totalRows: result.totalRows,
            importedRows: 0,
            skippedRows: result.skippedRows.length,
          });
          return;
        }

        const unknownTags = [...new Set(result.importedDishes.flatMap((dish) => dish.tags))].filter((tag) => !allTags.includes(tag));
        const stats = {
          sheetName: result.sheetName,
          totalRows: result.totalRows,
          importedRows: result.importedDishes.length,
          skippedRows: result.skippedRows.length,
        };

        if (askAboutExcelTags && unknownTags.length > 0) {
          setPendingImport({
            dishes: result.importedDishes,
            unknownTags,
            selectedTags: unknownTags,
            stats,
          });
          setImportStats(stats);
          setMessage("");
          return;
        }

        const cleanedDishes = result.importedDishes.map((dish) => ({
          ...dish,
          tags: dish.tags.filter((tag) => allTags.includes(tag)),
        }));

        setDishes((current) => [...current, ...cleanedDishes]);
        setMessage(`Importerade ${cleanedDishes.length} maträtter. Tryck GENERERA MÅNAD för att skapa schema.`);
        setImportStats(stats);
      } catch {
        setMessage("Kunde inte läsa filen. Testa .xlsx eller .csv och kontrollera formatet.");
        setImportStats(null);
      }
    };

    reader.readAsArrayBuffer(file);
    event.target.value = "";
  }

  function togglePendingTag(tag) {
    setPendingImport((current) => {
      if (!current) return current;
      return {
        ...current,
        selectedTags: current.selectedTags.includes(tag)
          ? current.selectedTags.filter((item) => item !== tag)
          : [...current.selectedTags, tag],
      };
    });
  }

  function finishPendingImport() {
    if (!pendingImport) return;
    const allowedTags = [...allTags, ...pendingImport.selectedTags];
    const cleanedDishes = pendingImport.dishes.map((dish) => ({
      ...dish,
      tags: dish.tags.filter((tag) => allowedTags.includes(tag)),
    }));

    setCustomTags((current) => [...new Set([...current, ...pendingImport.selectedTags])]);
    setDishes((current) => [...current, ...cleanedDishes]);
    setImportStats(pendingImport.stats);
    setMessage(`Importerade ${cleanedDishes.length} maträtter. Tryck GENERERA MÅNAD för att skapa schema.`);
    setPendingImport(null);
  }

  function renderDayCard(item, index, compact = false) {
    return (
      <div key={item.id} className={`${compact ? "week-day-card" : "day-card pixel-card inner"} ${PASTELS[index % PASTELS.length]}`}>
        <div className="day-header">
          <div className="day-title-area">
            <p className="date-line">{weekdayName(item.date)} · {dateLabel(item.date)}</p>
            {compact ? <h4>{item.dish?.name ?? "INGEN RÄTT"}</h4> : <h3>{item.dish?.name ?? "INGEN RÄTT"}</h3>}
          </div>
        </div>

        {item.forcedTag && <span className="swapped force-badge">FORCE: {item.forcedTag}</span>}
        {item.manuallyForced && <span className="swapped force-badge">MANUELL FORCE</span>}
        {item.downvoted && <span className="swapped">UTBYTT</span>}

        {item.dish ? (
          <>
            <div className="tag-list small">{item.dish.tags.map((tag) => <TagChip key={tag} tag={tag} />)}</div>
            <button className="force-majeure-button" onClick={() => openForceMenu(item)}>FORCE MAJEURE</button>
            <div className={compact ? "reason-list compact" : "reason-list"}>
              {REASONS.map((reason) => (
                <button key={reason.label} onClick={() => downvote(item, reason)}>
                  <ThumbsDown size={compact ? 12 : 13} /> {reason.label}
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="empty-day"><Plus size={32} /><span>LÄGG TILL RÄTTER</span></div>
        )}
      </div>
    );
  }

  return (
    <div className="page">
      <div className="app-shell">
        {pendingImport && (
          <div className="settings-overlay">
            <div className="settings-menu pixel-card edit-dish-menu">
              <div className="settings-header">
                <div>
                  <p>EXCEL IMPORT</p>
                  <h2>🏷️ NYA TAGGAR HITTADE</h2>
                </div>
                <button className="ghost-button" onClick={() => setPendingImport(null)}><X size={16} /> AVBRYT</button>
              </div>
              <div className="settings-panel pixel-card inner">
                <h3>VILL DU LÄGGA TILL DESSA TAGGAR?</h3>
                <p className="hint">AVMARKERA TAGGAR SOM INTE SKA SPARAS. RÄTTERNA IMPORTERAS ÄNDÅ.</p>
                <div className="tag-list">
                  {pendingImport.unknownTags.map((tag) => (
                    <button key={tag} onClick={() => togglePendingTag(tag)} className={pendingImport.selectedTags.includes(tag) ? "tag-button active" : "tag-button"}>{tag}</button>
                  ))}
                </div>
              </div>
              <button className="primary-button full" onClick={finishPendingImport}>IMPORTERA</button>
            </div>
          </div>
        )}

        {forceMenuItem && (
          <div className="settings-overlay">
            <div className="settings-menu pixel-card force-menu">
              <div className="settings-header">
                <div>
                  <p>SPECIAL ORDER</p>
                  <h2>⚡ FORCE MAJEURE</h2>
                </div>
                <button className="ghost-button" onClick={closeForceMenu}><X size={16} /> STÄNG</button>
              </div>

              <div className="settings-panel pixel-card inner">
                <h3>{weekdayName(forceMenuItem.date)} · {dateLabel(forceMenuItem.date)}</h3>
                <p className="hint">VÄLJ EN TAGG SOM SKA TVINGAS IN JUST DEN HÄR DAGEN.</p>
                <div className="tag-list force-tag-list">
                  {allTags.map((tag) => (
                    <button key={tag} onClick={() => setForceTagDraft(tag)} className={forceTagDraft === tag ? "tag-button active" : "tag-button"}>{tag}</button>
                  ))}
                </div>
                <button className="primary-button full" onClick={applyForcedTag} disabled={!forceTagDraft}>FORCEA TAGG</button>
              </div>

              <div className="settings-panel pixel-card inner manual-force-panel">
                <h3>MANUELL FORCE</h3>
                <p className="hint">VÄLJ EXAKT RÄTT FRÅN HELA LISTAN.</p>
                <select value={manualDishDraft} onChange={(event) => setManualDishDraft(event.target.value)}>
                  <option value="">VÄLJ MATRÄTT</option>
                  {dishes.map((dish) => <option key={dish.id} value={dish.id}>{dish.name}</option>)}
                </select>
                <button className="primary-button full" onClick={applyManualDish} disabled={!manualDishDraft}>KASTA IN VALD RÄTT</button>
              </div>
            </div>
          </div>
        )}

        {editingDish && (
          <div className="settings-overlay">
            <div className="settings-menu pixel-card edit-dish-menu">
              <div className="settings-header">
                <div>
                  <p>EDIT MENU</p>
                  <h2>✏️ ÄNDRA MATRÄTT</h2>
                </div>
                <button className="ghost-button" onClick={() => setEditingDish(null)}><X size={16} /> STÄNG</button>
              </div>
              <div className="settings-panel pixel-card inner">
                <h3>NAMN</h3>
                <input value={editingDish.name} onChange={(event) => setEditingDish((current) => ({ ...current, name: event.target.value }))} />
              </div>
              <div className="settings-panel pixel-card inner">
                <h3>SVÅRIGHET</h3>
                <div className="difficulty-grid">
                  {["enkel", "vardag", "avancerad", "ej vald"].map((level) => (
                    <button key={level} onClick={() => setEditingDish((current) => ({ ...current, difficulty: level }))} className={editingDish.difficulty === level ? "difficulty active" : "difficulty"}>{level}</button>
                  ))}
                </div>
              </div>
              <div className="settings-panel pixel-card inner">
                <h3>TAGGAR</h3>
                <div className="tag-list">
                  {allTags.map((tag) => <button key={tag} onClick={() => toggleEditingDishTag(tag)} className={editingDish.tags.includes(tag) ? "tag-button active" : "tag-button"}>{tag}</button>)}
                </div>
              </div>
              <button className="primary-button full" onClick={saveEditedDish}>SPARA ÄNDRINGAR</button>
            </div>
          </div>
        )}

        {showSettings && (
          <div className="settings-overlay">
            <div className="settings-menu pixel-card">
              <div className="settings-header">
                <div>
                  <p>OPTIONS MENU</p>
                  <h2>⚙️ INSTÄLLNINGAR</h2>
                </div>
                <button className="ghost-button" onClick={() => setShowSettings(false)}><X size={16} /> STÄNG</button>
              </div>

              <div className="settings-panel pixel-card inner">
                <h3>SCHEMAVY</h3>
                <label className="settings-label">
                  VECKOR FRAM
                  <input type="number" min="1" max="12" value={weeksToShow} onChange={(event) => setWeeksToShow(Math.max(1, Math.min(12, Number(event.target.value) || 1)))} />
                </label>
                <div className="start-mode-row">
                  <button className={scheduleStartMode === "current" ? "view-button active" : "view-button"} onClick={() => setScheduleStartMode("current")}>VISA FRÅN IDAG</button>
                  <button className={scheduleStartMode === "nextMonday" ? "view-button active" : "view-button"} onClick={() => setScheduleStartMode("nextMonday")}>BÖRJA NÄSTA MÅNDAG</button>
                </div>
                <p className="hint">GÄLLER NÄSTA GÅNG DU TRYCKER GENERERA MÅNAD.</p>
              </div>

              <div className="settings-panel pixel-card inner">
                <h3>MATPSYKOLOGI</h3>
                <p className="hint">STYR HUR APPEN TÄNKER NÄR DEN VÄLJER RÄTTER.</p>

                <label className="meter-row">
                  COMEBACK SPEED
                  <input type="range" min="1" max="6" value={tuning.comebackSpeed} onChange={(event) => updateTuning("comebackSpeed", event.target.value)} />
                  <span>{"■".repeat(tuning.comebackSpeed)}{"□".repeat(6 - tuning.comebackSpeed)}</span>
                </label>

                <label className="meter-row">
                  VARIATION CHAOS
                  <input type="range" min="1" max="6" value={tuning.variationChaos} onChange={(event) => updateTuning("variationChaos", event.target.value)} />
                  <span>{"■".repeat(tuning.variationChaos)}{"□".repeat(6 - tuning.variationChaos)}</span>
                </label>

                <label className="meter-row">
                  LUXURY LOCK
                  <input type="range" min="1" max="6" value={tuning.luxuryLock} onChange={(event) => updateTuning("luxuryLock", event.target.value)} />
                  <span>{"■".repeat(tuning.luxuryLock)}{"□".repeat(6 - tuning.luxuryLock)}</span>
                </label>

                <label className="meter-row">
                  FATIGUE MEMORY
                  <input type="range" min="1" max="6" value={tuning.fatigueMemory} onChange={(event) => updateTuning("fatigueMemory", event.target.value)} />
                  <span>{"■".repeat(tuning.fatigueMemory)}{"□".repeat(6 - tuning.fatigueMemory)}</span>
                </label>

                <label className="meter-row">
                  FRIDAY MAGIC
                  <input type="range" min="1" max="6" value={tuning.fridayMagic} onChange={(event) => updateTuning("fridayMagic", event.target.value)} />
                  <span>{"■".repeat(tuning.fridayMagic)}{"□".repeat(6 - tuning.fridayMagic)}</span>
                </label>

                <button className="ghost-button full" onClick={resetTuning}>RESET MATPSYKOLOGI</button>
              </div>

              <div className="settings-panel pixel-card inner">
                <h3>EXCEL-IMPORT</h3>
                <button className={askAboutExcelTags ? "toggle-setting active" : "toggle-setting"} onClick={() => setAskAboutExcelTags((current) => !current)}>
                  {askAboutExcelTags ? "PÅ" : "AV"} · FRÅGA OM NYA EXCEL-TAGGAR
                </button>
              </div>

              <div className="settings-panel pixel-card inner">
                <h3>VECKODAGSREGLER</h3>
                <div className="weekday-rule-tabs">
                  {WEEKDAYS.map((day) => (
                    <button key={day.index} className={selectedRuleDay === day.index ? "weekday-rule-tab active" : "weekday-rule-tab"} onClick={() => setSelectedRuleDay(day.index)}>{day.label}</button>
                  ))}
                </div>

                <div className="rule-box">
                  <h4>KRÄV MINST EN AV DESSA TAGGAR</h4>
                  <div className="tag-list">
                    {allTags.map((tag) => (
                      <button key={`required-${tag}`} className={dayRules[selectedRuleDay]?.requiredTags?.includes(tag) ? "tag-button active" : "tag-button"} onClick={() => toggleDayRuleTag(selectedRuleDay, "requiredTags", tag)}>{tag}</button>
                    ))}
                  </div>
                </div>

                <div className="rule-box blocked-rule-box">
                  <h4>BLOCKERA DESSA TAGGAR</h4>
                  <div className="tag-list">
                    {allTags.map((tag) => (
                      <button key={`blocked-${tag}`} className={dayRules[selectedRuleDay]?.blockedTags?.includes(tag) ? "tag-button danger-active" : "tag-button"} onClick={() => toggleDayRuleTag(selectedRuleDay, "blockedTags", tag)}>{tag}</button>
                    ))}
                  </div>
                </div>
                <button className="ghost-button full" onClick={clearDayRules}>NOLLSTÄLL VECKODAGSREGLER</button>
              </div>

              <div className="settings-panel pixel-card inner danger-panel">
                <h3>DANGER ZONE</h3>
                <button className="nuke-button" onClick={nukeAllDishes}>💣 NUKE ALLA RÄTTER</button>
                <p className="hint">TAR BORT ALLA MATRÄTTER OCH SCHEMAT. TAGGAR SPARAS.</p>
              </div>

              <div className="settings-panel pixel-card inner">
                <h3>SKAPA NY TAGG</h3>
                <div className="settings-input-row">
                  <input value={newTag} onChange={(event) => setNewTag(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") addCustomTag(); }} placeholder="EX. SÖNDAGSMAT" />
                  <button className="primary-button" onClick={addCustomTag}><Plus size={16} /> LÄGG TILL</button>
                </div>
              </div>

              <div className="settings-panel pixel-card inner">
                <h3>STANDARDTAGGAR</h3>
                <div className="tag-list">{DEFAULT_TAGS.map((tag) => <span key={tag} className="tag-chip locked-tag">🔒 {tag}</span>)}</div>
              </div>

              <div className="settings-panel pixel-card inner">
                <h3>MINA EGNA TAGGAR</h3>
                {customTags.length === 0 ? (
                  <div className="empty-box small-empty">INGA EGNA TAGGAR ÄN</div>
                ) : (
                  <div className="tag-list">
                    {customTags.map((tag) => (
                      <span key={tag} className="tag-chip custom-tag">{tag}<button className="tiny-delete" onClick={() => deleteCustomTag(tag)}>×</button></span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <header className="topbar pixel-card">
          <div>
            <p>PLAYER: {user.name}</p>
            <h1>🍳 MATPLANERAREN</h1>
          </div>
          <div className="topbar-actions">
            <button className="primary-button" onClick={regenerateSchedule} disabled={dishes.length < 3}><Shuffle size={16} /> GENERERA MÅNAD</button>
            <button className={viewMode === "month" ? "view-button active" : "view-button"} onClick={() => setViewMode("month")}>MÅNADSVY</button>
            <button className={viewMode === "week" ? "view-button active" : "view-button"} onClick={() => setViewMode("week")}>VECKOVY</button>
            <button className="soft-button" onClick={decayFatigue}>TRÖTTHET -1</button>
            <button className="soft-button" onClick={() => setShowSettings(true)}><Settings size={16} /> INSTÄLLNINGAR</button>
            <button className="ghost-button" onClick={logout}><LogOut size={16} /> LOGGA UT</button>
          </div>
        </header>

        <main className="main-grid">
          <section className="side-column">
            <div className="card pixel-card">
              <div className="section-title">
                <div className="icon-bubble"><Plus size={20} /></div>
                <div>
                  <h2>LÄGG TILL MATRÄTT</h2>
                  <p>TAGGA RÄTTEN SÅ SPELET KAN VARIERA.</p>
                </div>
              </div>

              <input value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="EX. RAMEN MED KYCKLING" />
              <div className="tag-list">{allTags.map((tag) => <button key={tag} onClick={() => toggleNewDishTag(tag)} className={selectedTags.includes(tag) ? "tag-button active" : "tag-button"}>{tag}</button>)}</div>
              <div className="difficulty-grid">{["enkel", "vardag", "avancerad"].map((level) => <button key={level} onClick={() => setDifficulty(level)} className={difficulty === level ? "difficulty active" : "difficulty"}>{level}</button>)}</div>
              <button className="primary-button full" onClick={addDish}>SPARA RÄTT</button>

              <label className="excel-import-button">
                <Upload size={16} /> IMPORTERA EXCEL/CSV
                <input type="file" accept=".xlsx,.xls,.csv" onChange={importExcel} />
              </label>

              <div className="excel-help pixel-card inner">
                <h3>EXCEL-FORMAT</h3>
                <p>Med rubriker: namn | taggar | svårighet</p>
                <p>Utan rubriker: kolumn A = namn, B = taggar, C = svårighet</p>
                <p>Du kan importera bara namn och fylla i resten senare.</p>
                {message && <p className="import-message">{message}</p>}
                {importStats && (
                  <div className="import-stats">
                    <p>Flik: {importStats.sheetName}</p>
                    <p>Lästa rader: {importStats.totalRows}</p>
                    <p>Importerade: {importStats.importedRows}</p>
                    <p>Hoppade: {importStats.skippedRows}</p>
                  </div>
                )}
              </div>
            </div>

            <div className="card dish-list-card pixel-card">
              <h2><Utensils size={20} /> MINA MATRÄTTER</h2>
              {dishes.length === 0 ? (
                <div className="empty-box"><div className="pixel-food">🍜</div><h3>INGA RÄTTER ÄN</h3><p>BÖRJA MED ATT LÄGGA TILL ELLER IMPORTERA FAVORITER.</p></div>
              ) : (
                <div className="dish-list">
                  {dishes.map((dish) => (
                    <div key={dish.id} className="dish-card pixel-card inner">
                      <div className="dish-card-header">
                        <div>
                          <p className="dish-name">{dish.name}</p>
                          <p className="dish-meta">{dish.difficulty} · TRÖTTHET {dish.fatigue}/5 · {fatigueStatus(dish)}</p>
                        </div>
                        <div className="dish-actions">
                          <button className="edit-button" onClick={() => startEditDish(dish)}><Pencil size={15} /></button>
                          <button className="delete-button" onClick={() => deleteDish(dish.id)}><Trash2 size={15} /></button>
                        </div>
                      </div>
                      <div className="tag-list small">{dish.tags.map((tag) => <TagChip key={tag} tag={tag} />)}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className="calendar-section card pixel-card">
            <div className="calendar-header">
              <div>
                <h2><CalendarDays size={24} /> {visibleTitle}</h2>
                <p>{dishes.length < 3 ? "LÄGG TILL MINST 3 RÄTTER FÖR ETT BÄTTRE SCHEMA." : "TRYCK GENERERA MÅNAD. VÄXLA MELLAN MÅNAD OCH VECKA."}</p>
              </div>
            </div>

            {schedule.length === 0 ? (
              <div className="empty-box empty-schedule"><div className="pixel-food">📅</div><h3>INGET SCHEMA ÄN</h3><p>LÄGG TILL ELLER IMPORTERA RÄTTER. TRYCK SEDAN GENERERA MÅNAD.</p></div>
            ) : viewMode === "month" ? (
              <div className="calendar-grid">{schedule.map((item, index) => renderDayCard(item, index, false))}</div>
            ) : (
              <div className="week-view">
                {weeklySchedule.map((weekGroup) => (
                  <div key={weekGroup.week} className="week-block pixel-card inner">
                    <h3>VECKA {weekGroup.week}</h3>
                    <div className="week-days-row">{weekGroup.items.map((item, index) => renderDayCard(item, index, true))}</div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}
