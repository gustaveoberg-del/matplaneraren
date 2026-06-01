import * as XLSX from "xlsx";
import { normalizeTag } from "./tags";

export function parseExcelRows(workbook) {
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
