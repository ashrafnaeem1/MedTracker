import { slotId, type DoseLog, type SlotRef } from "../domain/doseLog";

export interface DoseLogRepository {
  list(): DoseLog[];
  get(idOrRef: string | SlotRef): DoseLog | undefined;
  save(log: DoseLog): void;
  remove(idOrRef: string | SlotRef): void;
}

const STORAGE_KEY = "medtracker.doseLogs.v1";

function readAll(): DoseLog[] {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? (JSON.parse(raw) as DoseLog[]) : [];
}

function writeAll(logs: DoseLog[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(logs));
}

function toId(idOrRef: string | SlotRef): string {
  return typeof idOrRef === "string" ? idOrRef : slotId(idOrRef);
}

export const doseLogRepository: DoseLogRepository = {
  list: readAll,

  get(idOrRef) {
    const targetId = toId(idOrRef);
    return readAll().find((item) => item.id === targetId);
  },

  save(log) {
    writeAll([...readAll().filter((item) => item.id !== log.id), log]);
  },

  remove(idOrRef) {
    const targetId = toId(idOrRef);
    writeAll(readAll().filter((item) => item.id !== targetId));
  },
};
