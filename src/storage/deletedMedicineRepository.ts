import type { MedicineType } from "../domain/medicine";

export interface ArchivedMedicine {
  id: string;
  name: string;
  formula?: string;
  type?: MedicineType;
}

const STORAGE_KEY = "medtracker.deletedMedicines.v1";

function readAll(): ArchivedMedicine[] {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? (JSON.parse(raw) as ArchivedMedicine[]) : [];
}

function writeAll(items: ArchivedMedicine[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

export const deletedMedicineRepository = {
  list(): ArchivedMedicine[] {
    return readAll();
  },

  get(id: string): ArchivedMedicine | undefined {
    return readAll().find((item) => item.id === id);
  },

  save(archived: ArchivedMedicine): void {
    const list = readAll().filter((item) => item.id !== archived.id);
    writeAll([...list, archived]);
  },
};
