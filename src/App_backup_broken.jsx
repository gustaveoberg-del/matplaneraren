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
];

const PASTELS = ["retro-green", "retro-yellow", "retro-orange", "retro-cream"];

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

function normalizeTag(tag) {
  return String(tag).trim().toLowerCase();
}

function loadFromStorage(key, fallback) {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : fallback;
  } catch {
    return fallback;
  }
}

function reviveScheduleDates(schedule) {
  return schedule.map((item) => ({ ...item, date: new Date(item.date) }));
}

function getNextMonday() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = today.getDay();
  const daysUntilNextMonday = day === 1 ? 7 : (8 - day) % 7;
  const nextMonday = new Date(today);
  nextMonday.setDate(today.getDate() + daysUntilNextMonday);
  return nextMonday;
}

function getPlanDays(weeksToShow = 4, startMode = "current") {
  const now = new Date();
  const start = startMode === "nextMonday"
    ? getNextMonday()
    : new Date(now.getFullYear(), now.getMonth(), now.getDate());

  return Array.from({ length: weeksToShow * 7 }, (_, i) => {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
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
  const groups = {};
  schedule.forEach((item) => {
    const week = getISOWeek(item.date);
    if (!groups[week]) groups[week] = [];
    groups[week].push(item);
  });
  return Object.entries(groups).map(([week, items]) => ({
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

function isDishAllowedForDate(dish, date, dayRules = DEFAULT_DAY_RULES) {
  const rule = dayRules[date.getDay()] ?? { requiredTags: [], blockedTags: [] };
  const hasRequiredTag = rule.requiredTags.length === 0 || rule.requiredTags.some((tag) => dish.tags.includes(tag));
  const hasBlockedTag = rule.blockedTags.some((tag) => dish.tags.includes(tag));
  return hasRequiredTag && !hasBlockedTag;
}

function scoreDish(dish, date, previousDish, recentDishes = [], recentTags = []) {
  let score = Math.random() * 10;
  score -= dish.fatigue * 2.2;

  const timesDishRecently = recentDishes.filter((recentDish) => recentDish?.id === dish.id).length;
  score -= timesDishRecently * 20;

  const tagRepeats = dish.tags.reduce((sum, tag) => {
    return sum + recentTags.filter((recentTag) => recentTag === tag).length;
  }, 0);
  score -= tagRepeats * 4;

  if (previousDish) {
    const sharedTags = dish.tags.filter((tag) => previousDish.tags.includes(tag));
    score -= sharedTags.length * 6;
  }

  if (isFriday(date) && dish.tags.includes("fredagsmat")) score += 5;
  if (isWeekend(date) && (dish.tags.includes("bjudning") || dish.tags.includes("lyxigt"))) score += 3;
  if (!isWeekend(date) && dish.difficulty === "avancerad") score -= 2;
  if (!isWeekend(date) && dish.tags.includes("snabbt")) score += 1.5;

  return score;
}

function generateSchedule(dishes, days = getPlanDays(4, "current"), dayRules = DEFAULT_DAY_RULES) {
  if (dishes.length === 0) return [];
  const schedule = [];

  for (const date of days) {
    const previous = schedule[schedule.length - 1]?.dish;
    const recentDishes = schedule.slice(-7).map((item) => item.dish);
    const recentTags = schedule.slice(-6).flatMap((item) => item.dish?.tags ?? []);
    const allowedDishes = dishes.filter((dish) => isDishAllowedForDate(dish, date, dayRules));
    const pool = allowedDishes.length > 0 ? allowedDishes : dishes;
    const candidates = [...pool]
      .map((dish) => ({ dish, score: scoreDish(dish, date, previous, recentDishes, recentTags) }))
      .sort((a, b) => b.score - a.score);

    schedule.push({
      id: `${date.toISOString()}-${Math.random()}`,
      date,
      dish: candidates[0]?.dish ?? null,
      downvoted: false,
    });
  }

  return schedule;
}

function getReplacement(dishes, date, currentDish, previousDish, schedule = [], rowIndex = 0, dayRules = DEFAULT_DAY_RULES) {
  const recentDishes = schedule.slice(Math.max(0, rowIndex - 7), rowIndex).map((item) => item.dish);
  const recentTags = schedule
    .slice(Math.max(0, rowIndex - 6), rowIndex)
    .flatMap((item) => item.dish?.tags ?? []);

  const allowedDishes = dishes.filter((dish) => isDishAllowedForDate(dish, date, dayRules));
  const pool = allowedDishes.length > 0 ? allowedDishes : dishes;

  return [...pool]
    .filter((dish) => dish.id !== currentDish?.id)
    .map((dish) => ({ dish, score: scoreDish(dish, date, previousDish, recentDishes, recentTags) }))
    .sort((a, b) => b.score - a.score)[0]?.dish;
}

function getForcedDish(dishes, date, tag, currentDish, previousDish, schedule = [], rowIndex = 0) {
  const recentDishes = schedule.slice(Math.max(0, rowIndex - 7), rowIndex).map((item) => item.dish);
  const recentTags = schedule
    .slice(Math.max(0, rowIndex - 6), rowIndex)
    .flatMap((item) => item.dish?.tags ?? []);

  return [...dishes]
    .filter((dish) => dish.id !== currentDish?.id)
    .filter((dish) => dish.tags.includes(tag))
    .map((dish) => ({ dish, score: scoreDish(dish, date, previousDish, recentDishes, recentTags) + 50 }))
    .sort((a, b) => b.score - a.score)[0]?.dish;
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
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="NAMN" />
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="E-POST" />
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
  const [selectedRuleDay, setSelectedRuleDay] = useState(5);
  const [weeksToShow, setWeeksToShow] = useState(() => loadFromStorage("matplaneraren-weeks-to-show", 4));
  const [scheduleStartMode, setScheduleStartMode] = useState(() => loadFromStorage("matplaneraren-start-mode", "current"));
  const [forcedTagsByDay, setForcedTagsByDay] = useState({});
  const [forceMenuItem, setForceMenuItem] = useState(null);
  const [manualForcedDishByDay, setManualForcedDishByDay] = useState({});
  const [viewMode, setViewMode] = useState("month");
  const [showSettings, setShowSettings] = useState(false);
  const [editingDish, setEditingDish] = useState(null);
  const [pendingImport, setPendingImport] = useState(null);
  const [importMessage, setImportMessage] = useState("");
  const [importStats, setImportStats] = useState(null);
  const [newName, setNewName] = useState("");
  const [selectedTags, setSelectedTags] = useState([]);
  const [difficulty, setDifficulty] = useState("vardag");
  const [newTag, setNewTag] = useState("");

  const monthName = useMemo(
    () => new Date().toLocaleDateString("sv-SE", { month: "long", year: "numeric" }).toUpperCase(),
    []
  );
  const allTags = useMemo(() => [...DEFAULT_TAGS, ...customTags], [customTags]);
  const weeklySchedule = useMemo(() => groupScheduleByWeek(schedule), [schedule]);

  useEffect(() => localStorage.setItem("matplaneraren-dishes", JSON.stringify(dishes)), [dishes]);
  useEffect(() => localStorage.setItem("matplaneraren-schedule", JSON.stringify(schedule)), [schedule]);
  useEffect(() => localStorage.setItem("matplaneraren-custom-tags", JSON.stringify(customTags)), [customTags]);
  useEffect(() => localStorage.setItem("matplaneraren-ask-excel-tags", JSON.stringify(askAboutExcelTags)), [askAboutExcelTags]);
  useEffect(() => localStorage.setItem("matplaneraren-day-rules", JSON.stringify(dayRules)), [dayRules]);
  useEffect(() => localStorage.setItem("matplaneraren-weeks-to-show", JSON.stringify(weeksToShow)), [weeksToShow]);
  useEffect(() => localStorage.setItem("matplaneraren-start-mode", JSON.stringify(scheduleStartMode)), [scheduleStartMode]);
  useEffect(() => {
    if (user) localStorage.setItem("matplaneraren-user", JSON.stringify(user));
  }, [user]);

  if (!user) return <LoginScreen onLogin={setUser} />;

  function toggleTag(tag) {
    setSelectedTags((current) => current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag]);
  }

  function addDish() {
    if (!newName.trim()) return;
    setDishes((current) => [...current, {
      id: Date.now(),
      name: newName.trim(),
      tags: selectedTags,
      difficulty,
      fatigue: 0,
    }]);
    setNewName("");
    setSelectedTags([]);
    setDifficulty("vardag");
    setImportMessage("Rätt sparad. Tryck GENERERA MÅNAD för att skapa eller uppdatera schema.");
  }

  function deleteDish(id) {
    setDishes((current) => current.filter((dish) => dish.id !== id));
    setImportMessage("Rätt borttagen. Tryck GENERERA MÅNAD om du vill uppdatera schemat.");
  }

  function startEditDish(dish) {
    setEditingDish({ ...dish, tags: [...dish.tags] });
  }

  function toggleEditTag(tag) {
    setEditingDish((current) => {
      if (!current) return current;
      const hasTag = current.tags.includes(tag);
      return { ...current, tags: hasTag ? current.tags.filter((t) => t !== tag) : [...current.tags, tag] };
    });
  }

  function saveEditedDish() {
    if (!editingDish || !editingDish.name.trim()) return;
    setDishes((current) => current.map((dish) => dish.id === editingDish.id ? {
      ...dish,
      name: editingDish.name.trim(),
      tags: editingDish.tags,
      difficulty: editingDish.difficulty,
    } : dish));
    setEditingDish(null);
    setImportMessage("Ändringar sparade. Tryck GENERERA MÅNAD om du vill uppdatera schemat.");
  }

  function regenerateMonth() {
    setSchedule(generateSchedule(dishes, getPlanDays(weeksToShow, scheduleStartMode), dayRules));
    setForcedTagsByDay({});
    setImportMessage("Nytt schema genererat.");
  }

  function downvote(item, reason) {
    if (!item.dish) return;
    const updatedDishes = dishes.map((dish) => dish.id === item.dish.id ? {
      ...dish,
      fatigue: Math.min(5, dish.fatigue + reason.penalty),
    } : dish);
    setDishes(updatedDishes);

    setSchedule((current) => current.map((row, index) => {
      if (row.id !== item.id) return row;
      const previousDish = current[index - 1]?.dish;
      const forcedTag = forcedTagsByDay[row.id];

      const nextDish = forcedTag
        ? getForcedDish(updatedDishes, row.date, forcedTag, row.dish, previousDish, current, index)
        : getReplacement(updatedDishes, row.date, row.dish, previousDish, current, index, dayRules);

      if (!nextDish) return row;

      return {
        ...row,
        dish: nextDish,
        downvoted: true,
      };
    }));
  }

  function setForcedTagForDay(itemId, tag) {
    setForcedTagsByDay((current) => ({ ...current, [itemId]: tag }));
  }

  function openForceMenu(item) {
    setForceMenuItem(item);
    if (!forcedTagsByDay[item.id]) {
      setForcedTagsByDay((current) => ({ ...current, [item.id]: "" }));
    }
  }

  function closeForceMenu() {
    setForceMenuItem(null);
  }

  function forceTagForDay(item) {
    const forcedTag = forcedTagsByDay[item.id];
    if (!forcedTag) return;

    setSchedule((current) => current.map((row, index) => {
      if (row.id !== item.id) return row;
      const previousDish = current[index - 1]?.dish;
      const forcedDish = getForcedDish(dishes, row.date, forcedTag, row.dish, previousDish, current, index);
      if (!forcedDish) {
        setImportMessage(`Hittade ingen annan rätt med taggen ${forcedTag}.`);
        return row;
      }
      setImportMessage(`Force majeure: ${forcedTag} på ${dateLabel(row.date)}.`);
      return { ...row, dish: forcedDish, downvoted: true };
    }));

    closeForceMenu();
  }

  function setManualForcedDishForDay(itemId, dishId) {
    setManualForcedDishByDay((current) => ({ ...current, [itemId]: dishId }));
  }

  function forceSpecificDishForDay(item) {
    const dishId = Number(manualForcedDishByDay[item.id]);
    if (!dishId) return;

    const chosenDish = dishes.find((dish) => dish.id === dishId);
    if (!chosenDish) return;

    setSchedule((current) => current.map((row) => {
      if (row.id !== item.id) return row;
      return { ...row, dish: chosenDish, downvoted: true };
    }));

    setForcedTagsByDay((current) => ({ ...current, [item.id]: "" }));
    setImportMessage(`Force majeure: ${chosenDish.name} på ${dateLabel(item.date)}.`);
    closeForceMenu();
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
        {forcedTagsByDay[item.id] && <span className="swapped force-badge">FORCE: {forcedTagsByDay[item.id]}</span>}
        {item.downvoted && <span className="swapped">UTBYTT</span>}
        {item.dish ? (
          <>
            <div className="tag-list small">{item.dish.tags.map((tag) => <TagChip key={tag} tag={tag} />)}</div>
            <button className="force-majeure-button" onClick={() => openForceMenu(item)}>
              FORCE MAJEURE
            </button>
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
                    <button
                      key={tag}
                      onClick={() => setForcedTagForDay(forceMenuItem.id, tag)}
                      className={forcedTagsByDay[forceMenuItem.id] === tag ? "tag-button active" : "tag-button"}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>

              <button
                className="primary-button full"
                onClick={() => forceTagForDay(forceMenuItem)}
                disabled={!forcedTagsByDay[forceMenuItem.id]}
              >
                FORCEA TAGG
              </button>

              <div className="settings-panel pixel-card inner manual-force-panel">
                <h3>MANUELL FORCE</h3>
                <p className="hint">VÄLJ EXAKT RÄTT FRÅN HELA LISTAN.</p>
                <select
                  value={manualForcedDishByDay[forceMenuItem.id] ?? ""}
                  onChange={(e) => setManualForcedDishForDay(forceMenuItem.id, e.target.value)}
                >
                  <option value="">VÄLJ MATRÄTT</option>
                  {dishes.map((dish) => (
                    <option key={dish.id} value={dish.id}>{dish.name}</option>
                  ))}
                </select>
                <button
                  className="primary-button full"
                  onClick={() => forceSpecificDishForDay(forceMenuItem)}
                  disabled={!manualForcedDishByDay[forceMenuItem.id]}
                >
                  KASTA IN VALD RÄTT
                </button>
              </div>
            </div>
          </div>
        )}

        {pendingImport && (
          <div className="settings-overlay">
            <div className="settings-menu pixel-card edit-dish-menu">
              <div className="settings-header">
                <div><p>EXCEL IMPORT</p><h2>🏷️ NYA TAGGAR HITTADE</h2></div>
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
              <button className="primary-button full" onClick={finishExcelImport}>IMPORTERA</button>
            </div>
          </div>
        )}

        {editingDish && (
          <div className="settings-overlay">
            <div className="settings-menu pixel-card edit-dish-menu">
              <div className="settings-header">
                <div><p>EDIT MENU</p><h2>✏️ ÄNDRA MATRÄTT</h2></div>
                <button className="ghost-button" onClick={() => setEditingDish(null)}><X size={16} /> STÄNG</button>
              </div>
              <div className="settings-panel pixel-card inner">
                <h3>NAMN</h3>
                <input value={editingDish.name} onChange={(e) => setEditingDish((current) => ({ ...current, name: e.target.value }))} placeholder="EX. RAMEN MED KYCKLING" />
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
                  {allTags.map((tag) => (
                    <button key={tag} onClick={() => toggleEditTag(tag)} className={editingDish.tags.includes(tag) ? "tag-button active" : "tag-button"}>{tag}</button>
                  ))}
                </div>
                <p className="hint">NYA TAGGAR SKAPAS I INSTÄLLNINGAR.</p>
              </div>
              <button className="primary-button full" onClick={saveEditedDish}>SPARA ÄNDRINGAR</button>
            </div>
          </div>
        )}

        {showSettings && (
          <div className="settings-overlay">
            <div className="settings-menu pixel-card">
              <div className="settings-header">
                <div><p>OPTIONS MENU</p><h2>⚙️ TAGGAR</h2></div>
                <button className="ghost-button" onClick={() => setShowSettings(false)}><X size={16} /> STÄNG</button>
              </div>
              <div className="settings-panel pixel-card inner">
                <h3>EXCEL-IMPORT</h3>
                <button className={askAboutExcelTags ? "toggle-setting active" : "toggle-setting"} onClick={() => setAskAboutExcelTags((current) => !current)}>
                  {askAboutExcelTags ? "PÅ" : "AV"} · FRÅGA OM NYA EXCEL-TAGGAR
                </button>
                <p className="hint">DEFAULT ÄR AV. NÄR DEN ÄR AV IGNORERAS OKÄNDA TAGGAR VID IMPORT.</p>
              </div>
              <div className="settings-panel pixel-card inner">
                <h3>SCHEMAVY</h3>
                <div className="settings-input-row">
                  <label className="settings-label">
                    VECKOR FRAM
                    <input
                      type="number"
                      min="1"
                      max="12"
                      value={weeksToShow}
                      onChange={(e) => setWeeksToShow(Math.max(1, Math.min(12, Number(e.target.value) || 1)))}
                    />
                  </label>
                </div>
                <div className="start-mode-row">
                  <button
                    className={scheduleStartMode === "current" ? "view-button active" : "view-button"}
                    onClick={() => setScheduleStartMode("current")}
                  >
                    VISA FRÅN IDAG
                  </button>
                  <button
                    className={scheduleStartMode === "nextMonday" ? "view-button active" : "view-button"}
                    onClick={() => setScheduleStartMode("nextMonday")}
                  >
                    BÖRJA NÄSTA MÅNDAG
                  </button>
                </div>
                <p className="hint">GÄLLER NÄSTA GÅNG DU TRYCKER GENERERA MÅNAD.</p>
              </div>

              <div className="settings-panel pixel-card inner">
                <h3>VECKODAGSREGLER</h3>
                <p className="hint">KRÄV ELLER BLOCKERA TAGGAR PÅ SPECIFIKA DAGAR.</p>
                <div className="weekday-rule-tabs">
                  {WEEKDAYS.map((day) => (
                    <button
                      key={day.index}
                      className={selectedRuleDay === day.index ? "weekday-rule-tab active" : "weekday-rule-tab"}
                      onClick={() => setSelectedRuleDay(day.index)}
                    >
                      {day.label}
                    </button>
                  ))}
                </div>

                <div className="rule-box">
                  <h4>KRÄV MINST EN AV DESSA TAGGAR</h4>
                  <div className="tag-list">
                    {allTags.map((tag) => (
                      <button
                        key={`required-${tag}`}
                        className={dayRules[selectedRuleDay]?.requiredTags?.includes(tag) ? "tag-button active" : "tag-button"}
                        onClick={() => toggleDayRuleTag(selectedRuleDay, "requiredTags", tag)}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rule-box blocked-rule-box">
                  <h4>BLOCKERA DESSA TAGGAR</h4>
                  <div className="tag-list">
                    {allTags.map((tag) => (
                      <button
                        key={`blocked-${tag}`}
                        className={dayRules[selectedRuleDay]?.blockedTags?.includes(tag) ? "tag-button danger-active" : "tag-button"}
                        onClick={() => toggleDayRuleTag(selectedRuleDay, "blockedTags", tag)}
                      >
                        {tag}
                      </button>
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
                  <input value={newTag} onChange={(e) => setNewTag(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") addCustomTag(); }} placeholder="EX. SÖNDAGSMAT" />
                  <button className="primary-button" onClick={addCustomTag}><Plus size={16} /> LÄGG TILL</button>
                </div>
              </div>
              <div className="settings-panel pixel-card inner">
                <h3>STANDARDTAGGAR</h3>
                <div className="tag-list">{DEFAULT_TAGS.map((tag) => <span key={tag} className="tag-chip locked-tag">🔒 {tag}</span>)}</div>
              </div>
              <div className="settings-panel pixel-card inner">
                <h3>MINA EGNA TAGGAR</h3>
                {customTags.length === 0 ? <div className="empty-box small-empty">INGA EGNA TAGGAR ÄN</div> : (
                  <div className="tag-list">
                    {customTags.map((tag) => <span key={tag} className="tag-chip custom-tag">{tag}<button className="tiny-delete" onClick={() => deleteCustomTag(tag)}>×</button></span>)}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <header className="topbar pixel-card">
          <div><p>PLAYER: {user.name}</p><h1>🍳 MATPLANERAREN</h1></div>
          <div className="topbar-actions">
            <button className="primary-button" onClick={regenerateMonth} disabled={dishes.length < 3}><Shuffle size={16} /> GENERERA MÅNAD</button>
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
              <div className="section-title"><div className="icon-bubble"><Plus size={20} /></div><div><h2>LÄGG TILL MATRÄTT</h2><p>TAGGA RÄTTEN SÅ SPELET KAN VARIERA.</p></div></div>
              <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="EX. RAMEN MED KYCKLING" />
              <div className="tag-list">
                {allTags.map((tag) => <button key={tag} onClick={() => toggleTag(tag)} className={selectedTags.includes(tag) ? "tag-button active" : "tag-button"}>{tag}</button>)}
              </div>
              <div className="difficulty-grid">
                {["enkel", "vardag", "avancerad"].map((level) => <button key={level} onClick={() => setDifficulty(level)} className={difficulty === level ? "difficulty active" : "difficulty"}>{level}</button>)}
              </div>
              <button className="primary-button full" onClick={addDish}>SPARA RÄTT</button>
              <label className="excel-import-button"><Upload size={16} /> IMPORTERA EXCEL/CSV<input type="file" accept=".xlsx,.xls,.csv" onChange={importExcel} /></label>
              <div className="excel-help pixel-card inner">
                <h3>EXCEL-FORMAT</h3>
                <p>Med rubriker: namn | taggar | svårighet</p>
                <p>Utan rubriker: kolumn A = namn, B = taggar, C = svårighet</p>
                <p>Du kan importera bara namn och fylla i resten senare.</p>
                {importMessage && <p className="import-message">{importMessage}</p>}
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
                        <div><p className="dish-name">{dish.name}</p><p className="dish-meta">{dish.difficulty} · TRÖTTHET {dish.fatigue}/5</p></div>
                        <div className="dish-actions"><button className="edit-button" onClick={() => startEditDish(dish)}><Pencil size={15} /></button><button className="delete-button" onClick={() => deleteDish(dish.id)}><Trash2 size={15} /></button></div>
                      </div>
                      <div className="tag-list small">{dish.tags.map((tag) => <TagChip key={tag} tag={tag} />)}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className="calendar-section card pixel-card">
            <div className="calendar-header"><div><h2><CalendarDays size={24} /> {monthName}</h2><p>{dishes.length < 3 ? "LÄGG TILL MINST 3 RÄTTER FÖR ETT BÄTTRE SCHEMA." : "TRYCK GENERERA MÅNAD. VÄXLA MELLAN MÅNAD OCH VECKA."}</p></div></div>
            {schedule.length === 0 ? (
              <div className="empty-box empty-schedule"><div className="pixel-food">📅</div><h3>INGET SCHEMA ÄN</h3><p>LÄGG TILL ELLER IMPORTERA RÄTTER. TRYCK SEDAN GENERERA MÅNAD.</p></div>
            ) : viewMode === "month" ? (
              <div className="calendar-grid">{schedule.map((item, index) => renderDayCard(item, index, false))}</div>
            ) : (
              <div className="week-view">
                {weeklySchedule.map((weekGroup) => (
                  <div key={weekGroup.week} className="week-block pixel-card inner"><h3>VECKA {weekGroup.week}</h3><div className="week-days-row">{weekGroup.items.map((item, index) => renderDayCard(item, index, true))}</div></div>
                ))}
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}
