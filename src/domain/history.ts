import { dayLabel, formatLongDate, slotMoment, toIsoDate } from "./date";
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
import { doseLogRepository } from "../storage/doseLogRepository";
import { deletedMedicineRepository } from "../storage/deletedMedicineRepository";
import { publish } from "../shared/events";

export interface ResolvedHistoryItem {
  id: string;
  ref: SlotRef;
  date: string;
  time: string;
  loggedAt: string;
  medicineName: string;
  medicineFormula: string;
  medicineType?: MedicineType;
  amount?: number;
  label?: string;
  isDeleted: boolean;
}

export function buildHistoryItems(
  logs: DoseLog[],
  medicines: Medicine[],
): ResolvedHistoryItem[] {
  const medicineMap = new Map(medicines.map((m) => [m.id, m]));
  const takenLogs = logs.filter((log) => log.status === "taken");

  const items: ResolvedHistoryItem[] = takenLogs.map((log) => {
    const medicine = medicineMap.get(log.medicineId);

    if (medicine) {
      const doseIndex = medicine.doses.findIndex((d) => d.time === log.time);
      const dose = doseIndex !== -1 ? medicine.doses[doseIndex] : undefined;

      return {
        id: log.id,
        ref: { medicineId: log.medicineId, date: log.date, time: log.time },
        date: log.date,
        time: log.time,
        loggedAt: log.loggedAt,
        medicineName: medicine.name,
        medicineFormula: medicine.formula,
        medicineType: medicine.type,
        amount: dose?.amount ?? log.amount,
        label: dose ? doseLabel(dose, doseIndex + 1) : log.label,
        isDeleted: false,
      };
    }

    const archived = deletedMedicineRepository.get(log.medicineId);
    const fallbackName = log.medicineName || archived?.name || "Medicine";

    return {
      id: log.id,
      ref: { medicineId: log.medicineId, date: log.date, time: log.time },
      date: log.date,
      time: log.time,
      loggedAt: log.loggedAt,
      medicineName: fallbackName,
      medicineFormula: log.medicineFormula || archived?.formula || "",
      medicineType: log.medicineType || archived?.type,
      amount: log.amount,
      label: log.label,
      isDeleted: true,
    };
  });

  return items.sort((a, b) => {
    const dateComp = b.date.localeCompare(a.date);
    if (dateComp !== 0) return dateComp;
    const timeComp = b.time.localeCompare(a.time);
    if (timeComp !== 0) return timeComp;
    return b.loggedAt.localeCompare(a.loggedAt);
  });
}

export interface GroupedHistory {
  date: string;
  dateDisplay: string;
  items: ResolvedHistoryItem[];
}

export function groupHistoryByDate(
  items: ResolvedHistoryItem[],
  today: string,
): GroupedHistory[] {
  const groupsMap = new Map<string, ResolvedHistoryItem[]>();

  for (const item of items) {
    const existing = groupsMap.get(item.date);
    if (existing) {
      existing.push(item);
    } else {
      groupsMap.set(item.date, [item]);
    }
  }

  const groups: GroupedHistory[] = [];
  for (const [date, groupItems] of groupsMap.entries()) {
    const relativeLabel = dayLabel(date, today);
    const dateDisplay =
      relativeLabel === "Today" || relativeLabel === "Yesterday" || relativeLabel === "Tomorrow"
        ? `${relativeLabel} · ${formatLongDate(date)}`
        : formatLongDate(date);

    groups.push({
      date,
      dateDisplay,
      items: groupItems,
    });
  }

  return groups;
}

export function exportHistoryAsPlaintext(
  logs: DoseLog[],
  medicines: Medicine[],
  now: Date = new Date(),
): string {
  const dateSet = new Set<string>();
  for (const log of logs) {
    if (log.date) {
      dateSet.add(log.date);
    }
  }

  const today = toIsoDate(now);
  dateSet.add(today);

  const sortedDates = Array.from(dateSet).sort();
  const dayStrings: string[] = [];

  for (const date of sortedDates) {
    const activeSlots = buildDaySlots(medicines, logs, date, now);
    const activeKeys = new Set(activeSlots.map((s) => s.key));

    const doseItems: { time: string; name: string; taken: boolean }[] = [];

    for (const slot of activeSlots) {
      doseItems.push({
        time: slot.ref.time,
        name: slot.medicine.name,
        taken: slot.status === "taken",
      });
    }

    const logsOnDate = logs.filter((l) => l.date === date);
    for (const log of logsOnDate) {
      if (!activeKeys.has(log.id)) {
        const archived = deletedMedicineRepository.get(log.medicineId);
        const name = log.medicineName || archived?.name || "Medicine";
        doseItems.push({
          time: log.time,
          name,
          taken: log.status === "taken",
        });
      }
    }

    if (doseItems.length === 0) {
      continue;
    }

    doseItems.sort((a, b) => a.time.localeCompare(b.time) || a.name.localeCompare(b.name));

    const yyyymmdd = date.replace(/-/g, "");
    const formattedDoses = doseItems
      .map((item) => `${item.time}: ${item.name}${item.taken ? "[*]" : "[]"}`)
      .join(", ");

    dayStrings.push(`${yyyymmdd}{${formattedDoses}}`);
  }

  return dayStrings.join(", ");
}

export interface ImportResult {
  importedCount: number;
  errors: string[];
}

export function validateImportSyntax(text: string): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const trimmed = text.trim();

  if (!trimmed) {
    return { valid: false, errors: ["Import refused: Empty input. Nothing to import."] };
  }

  const dateBlockRegex = /(\d{8})\{([^}]+)\}/g;
  let match: RegExpExecArray | null;
  let blocksFound = 0;

  const itemRegex = /^\s*(\d{1,2}:\d{2})\s*:\s*(.*?)\s*(\[\*\]|\[\])?\s*$/;

  while ((match = dateBlockRegex.exec(trimmed)) !== null) {
    blocksFound++;
    const rawDate = match[1];
    const content = match[2];

    const year = Number(rawDate.slice(0, 4));
    const month = Number(rawDate.slice(4, 6));
    const day = Number(rawDate.slice(6, 8));

    if (month < 1 || month > 12 || day < 1 || day > 31 || year < 2000 || year > 2100) {
      errors.push(`Import refused: Invalid date '${rawDate}' in history syntax.`);
      continue;
    }

    const rawItems = content.split(/,(?![^[]*\])/);
    for (const rawItem of rawItems) {
      const itemStr = rawItem.trim();
      if (!itemStr) continue;

      const itemMatch = itemRegex.exec(itemStr);
      if (!itemMatch) {
        errors.push(`Import refused: Syntax error near '${itemStr}' in date block '${rawDate}'. Expected format: '11:34: Medicine Name[*]'`);
        continue;
      }

      const timeStr = itemMatch[1];
      const [h, m] = timeStr.split(":").map(Number);
      if (isNaN(h) || isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) {
        errors.push(`Import refused: Invalid time '${timeStr}' in entry '${itemStr}'.`);
      }

      const medicineName = itemMatch[2].trim();
      if (!medicineName) {
        errors.push(`Import refused: Missing medicine name in entry '${itemStr}'.`);
      }
    }
  }

  if (blocksFound === 0) {
    errors.push("Import refused: Invalid history syntax. Expected format: YYYYMMDD{HH:MM: Medicine Name[*], ...}");
  }

  return { valid: errors.length === 0, errors };
}

export function importHistoryFromPlaintext(
  text: string,
  medicines: Medicine[],
  now: Date = new Date(),
): ImportResult {
  const result: ImportResult = {
    importedCount: 0,
    errors: [],
  };

  const syntaxCheck = validateImportSyntax(text);
  if (!syntaxCheck.valid) {
    result.errors = syntaxCheck.errors;
    return result;
  }

  const dateBlockRegex = /(\d{8})\{([^}]+)\}/g;
  let match: RegExpExecArray | null;

  const medicineMap = new Map(
    medicines.map((m) => [m.name.trim().toLowerCase(), m]),
  );

  while ((match = dateBlockRegex.exec(text)) !== null) {
    const rawDate = match[1];
    const content = match[2];

    const year = rawDate.slice(0, 4);
    const month = rawDate.slice(4, 6);
    const day = rawDate.slice(6, 8);
    const dateIso = `${year}-${month}-${day}`;

    const itemRegex = /^\s*(\d{1,2}:\d{2})\s*:\s*(.*?)\s*(\[\*\]|\[\])?\s*$/;
    const rawItems = content.split(/,(?![^[]*\])/);

    for (const rawItem of rawItems) {
      const itemMatch = itemRegex.exec(rawItem.trim());
      if (!itemMatch) {
        continue;
      }

      const time = itemMatch[1].padStart(5, "0");
      const medicineName = itemMatch[2].trim();
      const statusTag = itemMatch[3] || "[]";
      const isTaken = statusTag === "[*]";

      if (!medicineName) {
        continue;
      }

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
        snapshot = {
          medicineName,
        };
      }

      const ref: SlotRef = { medicineId, date: dateIso, time };
      const moment = slotMoment(dateIso, time);
      const isFuture = moment.getTime() > now.getTime();

      if (!isTaken && isFuture) {
        const existingLog = doseLogRepository.get(ref);
        if (existingLog && existingLog.status === "missed") {
          doseLogRepository.remove(ref);
          publish({ type: "dose:recorded", ref, status: undefined as any });
        }
        continue;
      }

      const status: RecordedStatus = isTaken ? "taken" : "missed";
      const log = createLog(ref, status, moment, snapshot);

      doseLogRepository.save(log);
      publish({ type: "dose:recorded", ref, status });
      result.importedCount++;
    }
  }

  return result;
}
