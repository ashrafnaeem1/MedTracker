import type { LinkedPatient } from "./caretaker";
import { slotMoment, toIsoDate } from "./date";
import { buildDaySlots } from "./daySchedule";
import { doseLabel } from "./doseLabel";
import {
  createLog,
  type DoseLog,
  type DoseLogSnapshot,
  type RecordedStatus,
  type SlotRef,
} from "./doseLog";
import type { Medicine, MedicineType } from "./medicine";
import { publish } from "../shared/events";
import { deletedMedicineRepository } from "../storage/deletedMedicineRepository";
import { doseLogRepository } from "../storage/doseLogRepository";

export interface CsvImportResult {
  importedCount: number;
  errors: string[];
}

const CSV_HEADER = ["Date", "Time", "Medicine", "Formula", "Type", "Amount", "Label", "Status", "LoggedAt"];

export function csvEscape(value: string | number | undefined | null): string {
  if (value === undefined || value === null) return "";
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  const text = csvText.replace(/^\uFEFF/, "");

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

interface ExportRow {
  date: string;
  time: string;
  medicine: string;
  formula: string;
  type: string;
  amount: string;
  label: string;
  status: string;
  loggedAt: string;
}

function buildCsvFromSchedule(
  logs: DoseLog[],
  medicines: Medicine[],
  now: Date = new Date(),
): string {
  const dateSet = new Set<string>();
  for (const log of logs) {
    if (log.date) dateSet.add(log.date);
  }
  dateSet.add(toIsoDate(now));

  const sortedDates = Array.from(dateSet).sort();
  const logById = new Map(logs.map((l) => [l.id, l]));
  const rows: ExportRow[] = [];

  for (const date of sortedDates) {
    const activeSlots = buildDaySlots(medicines, logs, date, now);
    const activeKeys = new Set(activeSlots.map((s) => s.key));

    for (const slot of activeSlots) {
      rows.push({
        date,
        time: slot.ref.time,
        medicine: slot.medicine.name,
        formula: slot.medicine.formula || "",
        type: slot.medicine.type,
        amount: String(slot.dose.amount),
        label: slot.label || "",
        status: slot.status,
        loggedAt: logById.get(slot.key)?.loggedAt || "",
      });
    }

    for (const log of logs) {
      if (log.date === date && !activeKeys.has(log.id)) {
        const archived = deletedMedicineRepository.get(log.medicineId);
        rows.push({
          date,
          time: log.time,
          medicine: log.medicineName || archived?.name || "Medicine",
          formula: log.medicineFormula || archived?.formula || "",
          type: log.medicineType || archived?.type || "",
          amount: log.amount !== undefined ? String(log.amount) : "",
          label: log.label || "",
          status: log.status,
          loggedAt: log.loggedAt || "",
        });
      }
    }
  }

  rows.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.time.localeCompare(b.time) ||
      a.medicine.localeCompare(b.medicine),
  );

  const lines = [CSV_HEADER.join(",")];
  for (const r of rows) {
    lines.push(
      [
        csvEscape(r.date),
        csvEscape(r.time),
        csvEscape(r.medicine),
        csvEscape(r.formula),
        csvEscape(r.type),
        csvEscape(r.amount),
        csvEscape(r.label),
        csvEscape(r.status),
        csvEscape(r.loggedAt),
      ].join(","),
    );
  }
  return lines.join("\n");
}

export function exportHistoryAsCsv(
  logs: DoseLog[],
  medicines: Medicine[],
  now: Date = new Date(),
): string {
  return buildCsvFromSchedule(logs, medicines, now);
}

export function exportPatientHistoryAsCsv(
  patient: LinkedPatient,
  now: Date = new Date(),
): string {
  const logs: DoseLog[] = Object.values(patient.doseLogs || {}).map((cl) => ({
    id: cl.slotKey,
    medicineId: cl.medicineId,
    date: cl.date,
    time: cl.time,
    status: cl.status,
    loggedAt: cl.loggedAt,
    medicineName: cl.medicineName,
    medicineFormula: cl.medicineFormula,
    medicineType: cl.medicineType,
    amount: cl.amount,
    label: cl.label,
  }));
  return buildCsvFromSchedule(logs, patient.medicines || [], now);
}

export function importHistoryFromCsv(
  csvText: string,
  medicines: Medicine[],
  now: Date = new Date(),
): CsvImportResult {
  const result: CsvImportResult = { importedCount: 0, errors: [] };
  const trimmed = csvText.trim();
  if (!trimmed) {
    result.errors.push("Import refused: Empty CSV input.");
    return result;
  }

  const rows = parseCsvRows(trimmed);
  if (rows.length < 2) {
    result.errors.push(
      "Import refused: CSV must include a header row and at least one data row.",
    );
    return result;
  }

  const header = rows[0].map((h) => h.trim().toLowerCase());
  const idx = {
    date: header.indexOf("date"),
    time: header.indexOf("time"),
    medicine: header.indexOf("medicine"),
    formula: header.indexOf("formula"),
    type: header.indexOf("type"),
    amount: header.indexOf("amount"),
    label: header.indexOf("label"),
    status: header.indexOf("status"),
    loggedAt: header.indexOf("loggedat"),
  };

  if (idx.date === -1 || idx.time === -1 || idx.medicine === -1 || idx.status === -1) {
    result.errors.push(
      "Import refused: Missing required CSV columns (Date, Time, Medicine, Status).",
    );
    return result;
  }

  const medicineMap = new Map(medicines.map((m) => [m.name.trim().toLowerCase(), m]));

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const rowNum = i + 1;
    const rawDate = (row[idx.date] || "").trim();
    const rawTime = (row[idx.time] || "").trim();
    const medicineName = (row[idx.medicine] || "").trim();
    const rawStatus = (row[idx.status] || "").trim().toLowerCase();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      result.errors.push(`Row ${rowNum}: Invalid date '${rawDate}' (expected YYYY-MM-DD).`);
      continue;
    }
    if (!/^\d{1,2}:\d{2}$/.test(rawTime)) {
      result.errors.push(`Row ${rowNum}: Invalid time '${rawTime}' (expected HH:MM).`);
      continue;
    }
    if (!medicineName) {
      result.errors.push(`Row ${rowNum}: Missing medicine name.`);
      continue;
    }

    const time = rawTime.padStart(5, "0");
    if (rawStatus === "upcoming" || rawStatus === "unknown") {
      // Unlogged future/unknown slots from an export should not overwrite logs
      continue;
    }

    if (rawStatus !== "taken" && rawStatus !== "missed") {
      result.errors.push(
        `Row ${rowNum}: Invalid status '${rawStatus}' (expected taken or missed).`,
      );
      continue;
    }

    const status: RecordedStatus = rawStatus;
    const existingMedicine = medicineMap.get(medicineName.toLowerCase());
    let medicineId: string;
    let snapshot: DoseLogSnapshot;

    if (existingMedicine) {
      medicineId = existingMedicine.id;
      const doseIndex = existingMedicine.doses.findIndex((d) => d.time === time);
      const dose = doseIndex !== -1 ? existingMedicine.doses[doseIndex] : undefined;
      snapshot = {
        medicineName: existingMedicine.name,
        medicineFormula: existingMedicine.formula,
        medicineType: existingMedicine.type,
        amount: dose?.amount,
        label: dose ? doseLabel(dose, doseIndex + 1) : undefined,
      };
    } else {
      medicineId = `imported-${medicineName.toLowerCase().replace(/[^a-z0-9]/g, "-")}`;
      const rawAmount = idx.amount !== -1 ? Number(row[idx.amount]) : NaN;
      const rawType = idx.type !== -1 ? (row[idx.type] || "").trim() : "";
      snapshot = {
        medicineName,
        medicineFormula: idx.formula !== -1 ? (row[idx.formula] || "").trim() || undefined : undefined,
        medicineType: rawType ? (rawType as MedicineType) : undefined,
        amount: !isNaN(rawAmount) && rawAmount > 0 ? rawAmount : undefined,
        label: idx.label !== -1 ? (row[idx.label] || "").trim() || undefined : undefined,
      };
    }

    const ref: SlotRef = { medicineId, date: rawDate, time };
    const rawLoggedAt = idx.loggedAt !== -1 ? (row[idx.loggedAt] || "").trim() : "";
    const parsedLoggedAt = rawLoggedAt ? new Date(rawLoggedAt) : slotMoment(rawDate, time);
    const loggedMoment = !isNaN(parsedLoggedAt.getTime()) ? parsedLoggedAt : now;

    const log = createLog(ref, status, loggedMoment, snapshot);
    doseLogRepository.save(log);
    publish({ type: "dose:recorded", ref, status });
    result.importedCount++;
  }

  return result;
}
