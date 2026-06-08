import { supabase } from "./supabase";
import React, { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  LogOut,
  Pencil,
  Plus,
  Settings,
  Shuffle,
  ThumbsDown,
  Trash2,
  Upload,
  Utensils,
  X,
} from "lucide-react";
import * as XLSX from "xlsx";
import "./App.css";
import LoginScreen from "./components/LoginScreen";
import TagChip from "./components/TagChip";
import { DEFAULT_DAY_RULES, DEFAULT_TAGS, DEFAULT_TUNING, PASTELS, REASONS, WEEKDAYS } from "./constants/appConstants";
import { getPlanDays, groupScheduleByWeek, todayAtMidnight, weekdayName, dateLabel } from "./utils/dateUtils";
import { generateSchedule, chooseBestDish } from "./utils/scheduleUtils";
import { parseExcelRows } from "./utils/importParser";
import { loadFromStorage, reviveScheduleDates, saveToStorage } from "./utils/storage";
import { normalizeTag } from "./utils/tags";

function toLocalDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function fromLocalDateString(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export default function App() {
  const [user, setUser] = useState(null);
  const [dishes, setDishes] = useState([]);
  const [schedule, setSchedule] = useState([]);
  const [customTags, setCustomTags] = useState(() => loadFromStorage("matplaneraren-custom-tags", []));
  const [askAboutExcelTags, setAskAboutExcelTags] = useState(() => loadFromStorage("matplaneraren-ask-excel-tags", false));
  const [dayRules, setDayRules] = useState(() => loadFromStorage("matplaneraren-day-rules", DEFAULT_DAY_RULES));
  const [weeklyRequirements, setWeeklyRequirements] = useState(() =>
    loadFromStorage("matplaneraren-weekly-requirements", [])
  );
  const [weeksToShow, setWeeksToShow] = useState(() => loadFromStorage("matplaneraren-weeks-to-show", 4));
  const [scheduleStartMode, setScheduleStartMode] = useState(() => loadFromStorage("matplaneraren-start-mode", "current"));
  const [tuning, setTuning] = useState(() => loadFromStorage("matplaneraren-tuning", DEFAULT_TUNING));

  const [viewMode, setViewMode] = useState("week");
  const [dishSortMode, setDishSortMode] = useState("newest");
  const [dishTagFilter, setDishTagFilter] = useState("all");
  const [showSettings, setShowSettings] = useState(false);
  const [editingDish, setEditingDish] = useState(null);
  const [pendingImport, setPendingImport] = useState(null);
  const [forceMenuItem, setForceMenuItem] = useState(null);
  const [selectedRuleDay, setSelectedRuleDay] = useState(5);

  const [newName, setNewName] = useState("");
  const [selectedTags, setSelectedTags] = useState([]);
  const [difficulty, setDifficulty] = useState("vardag");
  const [newTag, setNewTag] = useState("");
  const [forceTagDraft, setForceTagDraft] = useState([]);
  const [manualDishDraft, setManualDishDraft] = useState("");

  const [message, setMessage] = useState("");
  const [importStats, setImportStats] = useState(null);
  const [nukeArmed, setNukeArmed] = useState(false);

  const allTags = useMemo(() => [...new Set([...DEFAULT_TAGS, ...customTags])], [customTags]);
  const dishCount = dishes.length;
  const weeklySchedule = useMemo(() => groupScheduleByWeek(schedule), [schedule]);
  const sortedDishes = useMemo(() => {
    const difficultyOrder = {
      enkel: 1,
      vardag: 2,
      avancerad: 3,
      "ej vald": 4,
    };

    const filteredDishes =
      dishTagFilter === "all"
        ? dishes
        : dishes.filter((dish) => dish.tags.includes(dishTagFilter));

    return [...filteredDishes].sort((a, b) => {
      if (dishSortMode === "nameAsc") {
        return a.name.localeCompare(b.name, "sv-SE");
      }

      if (dishSortMode === "nameDesc") {
        return b.name.localeCompare(a.name, "sv-SE");
      }

      if (dishSortMode === "fatigue") {
        return b.fatigue - a.fatigue;
      }

      if (dishSortMode === "difficulty") {
        return (
          (difficultyOrder[a.difficulty] ?? 99) -
          (difficultyOrder[b.difficulty] ?? 99)
        );
      }

      return new Date(b.created_at ?? 0) - new Date(a.created_at ?? 0);
    });
  }, [dishes, dishSortMode, dishTagFilter]);
  const visibleTitle = useMemo(() => {
    const first = schedule[0]?.date ?? todayAtMidnight();

    return first
      .toLocaleDateString("sv-SE", {
        month: "long",
        year: "numeric",
      })
      .toUpperCase();
  }, [schedule]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user) return;

    async function loadUserData() {
      const { data: dishesData, error: dishesError } = await supabase
        .from("dishes")
        .select("*")
        .order("created_at", { ascending: false });

      if (dishesError) {
        console.error(dishesError);
        return;
      }

      const loadedDishes = dishesData || [];
      setDishes(loadedDishes);

      const { data: scheduleData, error: scheduleError } = await supabase
        .from("schedule_items")
        .select("*")
        .order("date", { ascending: true });

      if (scheduleError) {
        console.error(scheduleError);
        setSchedule([]);
        return;
      }

      const rebuiltSchedule = (scheduleData || []).map((item) => {
        const dish = loadedDishes.find(
          (dish) => dish.id === item.dish_id
        );

        return {
          id: item.id,
          date: fromLocalDateString(item.date),
          dish: dish ?? null,
          forcedTag: item.forced_tag ?? "",
          manuallyForced: item.manually_forced ?? false,
          downvoted: item.downvoted ?? false,
        };
      });

      setSchedule(rebuiltSchedule);
    }

    loadUserData();
  }, [user]);

  useEffect(() => saveToStorage("matplaneraren-custom-tags", customTags), [customTags]);
  useEffect(() => saveToStorage("matplaneraren-ask-excel-tags", askAboutExcelTags), [askAboutExcelTags]);
  useEffect(() => saveToStorage("matplaneraren-day-rules", dayRules), [dayRules]);
  useEffect(() => saveToStorage("matplaneraren-weeks-to-show", weeksToShow), [weeksToShow]);
  useEffect(() => saveToStorage("matplaneraren-start-mode", scheduleStartMode), [scheduleStartMode]);
  useEffect(() => saveToStorage("matplaneraren-tuning", tuning), [tuning]);
  useEffect(() => saveToStorage("matplaneraren-weekly-requirements", weeklyRequirements), [weeklyRequirements]);

  if (!user) return <LoginScreen />;

  async function addDish() {
    if (!newName.trim()) return;

    const newDish = {
      user_id: user.id,
      name: newName.trim(),
      tags: selectedTags,
      difficulty,
      fatigue: 0,
    };

    const { data, error } = await supabase
      .from("dishes")
      .insert([newDish])
      .select();

    if (error) {
      setMessage("Kunde inte spara rätt.");
      console.error(error);
      return;
    }

    setDishes((current) => [...current, data[0]]);

    setNewName("");
    setSelectedTags([]);
    setDifficulty("vardag");

    setMessage("Rätt sparad i molnet.");
  }

  async function deleteDish(id) {
    const { error } = await supabase
      .from("dishes")
      .delete()
      .eq("id", id);

    if (error) {
      console.error(error);
      setMessage("Kunde inte ta bort rätt.");
      return;
    }

    setDishes((current) =>
      current.filter((dish) => dish.id !== id)
    );

    setMessage("Rätt borttagen.");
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

  async function saveEditedDish() {
    if (!editingDish?.name.trim()) return;

    const updatedDish = {
      name: editingDish.name.trim(),
      tags: editingDish.tags,
      difficulty: editingDish.difficulty,
    };

    const { error } = await supabase
      .from("dishes")
      .update(updatedDish)
      .eq("id", editingDish.id);

    if (error) {
      console.error(error);
      setMessage("Kunde inte spara ändringar.");
      return;
    }

    setDishes((current) =>
      current.map((dish) =>
        dish.id === editingDish.id
          ? {
            ...dish,
            ...updatedDish,
          }
          : dish
      )
    );

    setEditingDish(null);

    setMessage("Ändringar sparade.");
  }

  async function regenerateSchedule() {
    if (dishes.length < 3) {
      setMessage("Lägg till minst 3 rätter först.");
      return;
    }

    const newSchedule = generateSchedule(
      dishes,
      getPlanDays(weeksToShow, scheduleStartMode),
      dayRules,
      tuning,
      weeklyRequirements
    );

    setSchedule(newSchedule);

    const rows = newSchedule.map((item) => ({
      user_id: user.id,
      date: toLocalDateString(item.date),
      dish_id: item.dish?.id ?? null,
      forced_tag: item.forcedTag ?? "",
      manually_forced: item.manuallyForced ?? false,
      downvoted: item.downvoted ?? false,
    }));

    const { error: deleteError } = await supabase
      .from("schedule_items")
      .delete()
      .eq("user_id", user.id);

    if (deleteError) {
      console.error(deleteError);
      setMessage("Kunde inte rensa gammalt schema.");
      return;
    }

    const { error: insertError } = await supabase
      .from("schedule_items")
      .insert(rows);

    if (insertError) {
      console.error(insertError);
      setMessage("Kunde inte spara schema.");
      return;
    }

    setMessage("Nytt schema genererat och sparat.");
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
    setForceTagDraft(item.forcedTags || (item.forcedTag ? [item.forcedTag] : []));
    setManualDishDraft("");
  }

  function closeForceMenu() {
    setForceMenuItem(null);
    setForceTagDraft([]);
    setManualDishDraft("");
  }

  function toggleForceTag(tag) {
    setForceTagDraft((current) =>
      current.includes(tag)
        ? current.filter((item) => item !== tag)
        : [...current, tag]
    );
  }

  function applyForcedTag() {
    if (!forceMenuItem || forceTagDraft.length === 0) return;

    setSchedule((current) =>
      current.map((row, index) => {
        if (row.id !== forceMenuItem.id) return row;

        const currentDate = row.date;
        const currentWeek = groupScheduleByWeek(current).find((weekGroup) =>
          weekGroup.items.some((item) => item.id === row.id)
        );

        const blockedDishIds = new Set();

        if (currentWeek) {
          const allWeeks = groupScheduleByWeek(current);
          const currentWeekIndex = allWeeks.findIndex((weekGroup) =>
            weekGroup.items.some((item) => item.id === row.id)
          );

          const weeksToBlock = allWeeks.slice(
            currentWeekIndex,
            currentWeekIndex + 2
          );

          weeksToBlock.forEach((weekGroup) => {
            weekGroup.items.forEach((item) => {
              if (item.id !== row.id && item.dish?.id) {
                blockedDishIds.add(item.dish.id);
              }
            });
          });
        }

        const nextDish = chooseBestDish({
          dishes: dishes.filter((dish) => !blockedDishIds.has(dish.id)),
          date: currentDate,
          previousDish: current[index - 1]?.dish,
          schedule: current,
          index,
          dayRules,
          forcedTags: forceTagDraft,
          tuning,
          excludeDishId: row.dish?.id,
        });

        if (!nextDish) {
          setMessage(`Hittade ingen annan rätt med taggen ${forceTagDraft.join(", ")}.`);
          return row;
        }

        setMessage(
          `Force majeure: ${forceTagDraft.join(", ")} på ${dateLabel(row.date)}.`
        );

        return {
          ...row,
          dish: nextDish,
          forcedTag: forceTagDraft[0],
          forcedTags: forceTagDraft,
          manuallyForced: false,
          downvoted: true,
        };
      })
    );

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

  async function nukeAllDishes() {
    console.log("NUKE CLICKED", {
      nukeArmed,
      user,
      dishes,
    });

    if (!nukeArmed) {
      setMessage("Tryck ARMERA NUKE först.");
      return;
    }

    const ids = dishes.map((dish) => dish.id);

    console.log("NUKE IDS", ids);

    const { data, error } = await supabase
      .from("dishes")
      .delete()
      .in("id", ids)
      .select();

    console.log("NUKE RESULT", { data, error });

    if (error) {
      setMessage("Kunde inte nukea databasen.");
      return;
    }

    setDishes([]);
    setSchedule([]);
    setImportStats(null);
    setNukeArmed(false);
    setMessage(`Nukade ${data?.length ?? 0} rätter.`);
  }

  async function logout() {
    setSchedule([]);
    await supabase.auth.signOut();
    setUser(null);
  }

  function importExcel(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (loadEvent) => {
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

        const dishesForDatabase = cleanedDishes.map((dish) => ({
          user_id: user.id,
          name: dish.name,
          tags: dish.tags,
          difficulty: dish.difficulty,
          fatigue: dish.fatigue ?? 0,
        }));

        const { data: insertedDishes, error } = await supabase
          .from("dishes")
          .insert(dishesForDatabase)
          .select();

        if (error) {
          console.error(error);
          setMessage("Kunde inte importera till databasen.");
          setImportStats(stats);
          return;
        }

        setDishes((current) => [...insertedDishes, ...current]);

        setMessage(
          `Importerade ${insertedDishes.length} maträtter till molnet.`
        );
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
                <p className="hint">VÄLJ EN FLERA TAGGAR SOM SKA TVINGAS IN JUST DEN HÄR DAGEN.</p>
                <div className="tag-list force-tag-list">
                  {allTags.map((tag) => (
                    <button
                      key={tag}
                      onClick={() => toggleForceTag(tag)}
                      className={forceTagDraft.includes(tag) ? "tag-button active" : "tag-button"}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
                <button
                  className="primary-button full"
                  onClick={applyForcedTag}
                  disabled={forceTagDraft.length === 0}
                >
                  FORCEA VALDA TAGGAR
                </button>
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
              <div className="settings-panel pixel-card inner">
                <h3>VECKOKRAV</h3>

                {weeklyRequirements.map((rule, index) => (
                  <div key={`${rule.tag}-${index}`} className="force-row">
                    <span>
                      {rule.tag} · {rule.type === "max" ? "MAX" : "MINST"} {rule.count} PER VECKA
                    </span>

                    <button
                      className="delete-button"
                      onClick={() =>
                        setWeeklyRequirements((current) =>
                          current.filter((_, i) => i !== index)
                        )
                      }
                    >
                      X
                    </button>
                  </div>
                ))}

                <div className="tag-list">
                  {allTags.map((tag) => (
                    <React.Fragment key={`weekly-${tag}`}>
                      <button
                        className="tag-button"
                        disabled={weeklyRequirements.some(
                          (rule) => rule.tag === tag && rule.type === "max"
                        )}
                        onClick={() =>
                          setWeeklyRequirements((current) => {
                            const existing = current.find(
                              (rule) => rule.tag === tag && rule.type === "min"
                            );

                            if (existing) {
                              return current.map((rule) =>
                                rule.tag === tag && rule.type === "min"
                                  ? { ...rule, count: Math.min(7, rule.count + 1) }
                                  : rule
                              );
                            }

                            return [...current, { tag, type: "min", count: 1 }];
                          })
                        }
                      >
                        + MINST {tag}
                      </button>

                      <button
                        className="tag-button"
                        disabled={weeklyRequirements.some(
                          (rule) => rule.tag === tag && rule.type === "min"
                        )}
                        onClick={() =>
                          setWeeklyRequirements((current) => {
                            const existing = current.find(
                              (rule) => rule.tag === tag && rule.type === "max"
                            );

                            if (existing) {
                              return current.map((rule) =>
                                rule.tag === tag && rule.type === "max"
                                  ? { ...rule, count: Math.min(7, rule.count + 1) }
                                  : rule
                              );
                            }

                            return [...current, { tag, type: "max", count: 1 }];
                          })
                        }
                      >
                        + MAX {tag}
                      </button>
                    </React.Fragment>
                  ))}
                </div>
              </div>
              <div className="settings-panel pixel-card inner danger-panel">
                <h3>DANGER ZONE</h3>
                <button
                  className={nukeArmed ? "nuke-button" : "ghost-button full"}
                  onClick={() => setNukeArmed((current) => !current)}
                >
                  {nukeArmed ? "💣 NUKE ARMERAD" : "ARMERA NUKE"}
                </button>

                <button
                  className="nuke-button"
                  onClick={nukeAllDishes}
                  disabled={!nukeArmed}
                >
                  BEKRÄFTA: TA BORT ALLT
                </button>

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
            <p>PLAYER: {user.email ?? "PLAYER"}</p>
            <h1>🍳 MATPLANERAREN</h1>
            <p>{dishes.length} RÄTTER I ARSENALEN</p>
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

              <div className="dish-controls pixel-card inner">
                <div className="start-mode-row">
                  <button
                    className={dishSortMode === "newest" ? "view-button active" : "view-button"}
                    onClick={() => setDishSortMode("newest")}
                  >
                    SENAST
                  </button>

                  <button
                    className={dishSortMode === "nameAsc" ? "view-button active" : "view-button"}
                    onClick={() => setDishSortMode("nameAsc")}
                  >
                    A–Ö
                  </button>

                  <button
                    className={dishSortMode === "nameDesc" ? "view-button active" : "view-button"}
                    onClick={() => setDishSortMode("nameDesc")}
                  >
                    Ö–A
                  </button>

                  <button
                    className={dishSortMode === "fatigue" ? "view-button active" : "view-button"}
                    onClick={() => setDishSortMode("fatigue")}
                  >
                    TRÖTTHET
                  </button>

                  <button
                    className={dishSortMode === "difficulty" ? "view-button active" : "view-button"}
                    onClick={() => setDishSortMode("difficulty")}
                  >
                    SVÅRIGHET
                  </button>
                </div>

                <div className="tag-list">
                  <button
                    className={dishTagFilter === "all" ? "tag-button active" : "tag-button"}
                    onClick={() => setDishTagFilter("all")}
                  >
                    ALLA
                  </button>

                  {allTags.map((tag) => (
                    <button
                      key={`filter-${tag}`}
                      className={dishTagFilter === tag ? "tag-button active" : "tag-button"}
                      onClick={() => setDishTagFilter(tag)}
                    >
                      {tag}
                    </button>
                  ))}
                </div>

              </div>

              {dishes.length === 0 ? (
                <div className="empty-box"><div className="pixel-food">🍜</div><h3>INGA RÄTTER ÄN</h3><p>BÖRJA MED ATT LÄGGA TILL ELLER IMPORTERA FAVORITER.</p></div>
              ) : (
                <div className="dish-list">
                  {sortedDishes.map((dish) => (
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
                    <div className="week-days-wrap">{weekGroup.items.map((item, index) => renderDayCard(item, index, true))}</div>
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
