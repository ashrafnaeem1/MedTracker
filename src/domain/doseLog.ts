import { slotMoment } from "./date";
import type { MedicineType } from "./medicine";

export type RecordedStatus = "taken" | "missed";
export type SlotStatus = "upcoming" | "unknown" | RecordedStatus;

export interface SlotRef {
  medicineId: string;
  date: string;
  time: string;
}

export interface DoseLogSnapshot {
  medicineName?: string;
  medicineFormula?: string;
  medicineType?: MedicineType;
  amount?: number;
  label?: string;
}

export interface DoseLog extends SlotRef, DoseLogSnapshot {
  id: string;
  status: RecordedStatus;
  loggedAt: string;
}

export function slotId(ref: SlotRef): string {
  return `${ref.medicineId}|${ref.date}|${ref.time}`;
}

export function slotRefFromKey(key: string): SlotRef | null {
  const [medicineId, date, time] = key.split("|");
  return medicineId && date && time ? { medicineId, date, time } : null;
}

export function createLog(
  ref: SlotRef,
  status: RecordedStatus,
  now: Date,
  snapshot?: DoseLogSnapshot,
): DoseLog {
  return {
    id: slotId(ref),
    medicineId: ref.medicineId,
    date: ref.date,
    time: ref.time,
    status,
    loggedAt: now.toISOString(),
    ...snapshot,
  };
}

export function slotStatus(ref: SlotRef, log: DoseLog | undefined, now: Date): SlotStatus {
  if (log) {
    return log.status;
  }
  return slotMoment(ref.date, ref.time) > now ? "upcoming" : "unknown";
}
