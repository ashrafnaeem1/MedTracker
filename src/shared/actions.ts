import type { Medicine } from "../domain/medicine";
import {
  createLog,
  slotId,
  type DoseLogSnapshot,
  type RecordedStatus,
  type SlotRef,
} from "../domain/doseLog";
import { doseLabel } from "../domain/doseLabel";
import { publish } from "./events";
import { doseLogRepository } from "../storage/doseLogRepository";
import { medicineRepository } from "../storage/medicineRepository";
import { deletedMedicineRepository } from "../storage/deletedMedicineRepository";

export const appActions = {
  saveMedicine(medicine: Medicine): void {
    medicineRepository.save(medicine);
    publish({ type: "medicine:saved", medicine });
  },

  removeMedicine(medicineId: string): void {
    const medicine = medicineRepository.list().find((item) => item.id === medicineId);
    if (medicine) {
      deletedMedicineRepository.save({
        id: medicine.id,
        name: medicine.name,
        formula: medicine.formula,
        type: medicine.type,
      });

      const allLogs = doseLogRepository.list();
      for (const log of allLogs) {
        if (log.medicineId === medicineId) {
          const doseIndex = medicine.doses.findIndex((d) => d.time === log.time);
          const dose = doseIndex !== -1 ? medicine.doses[doseIndex] : undefined;
          doseLogRepository.save({
            ...log,
            medicineName: log.medicineName || medicine.name,
            medicineFormula: log.medicineFormula || medicine.formula,
            medicineType: log.medicineType || medicine.type,
            amount: log.amount ?? dose?.amount,
            label: log.label || (dose ? doseLabel(dose, doseIndex + 1) : undefined),
          });
        }
      }
    }
    medicineRepository.remove(medicineId);
    publish({ type: "medicine:removed", medicineId });
  },

  recordDose(
    ref: SlotRef,
    status: RecordedStatus,
    now: Date = new Date(),
    customSnapshot?: DoseLogSnapshot,
  ): void {
    const medicine = medicineRepository.list().find((item) => item.id === ref.medicineId);
    let snapshot: DoseLogSnapshot | undefined = customSnapshot;
    if (!snapshot && medicine) {
      const index = medicine.doses.findIndex((d) => d.time === ref.time);
      const dose = index !== -1 ? medicine.doses[index] : undefined;
      snapshot = {
        medicineName: medicine.name,
        medicineFormula: medicine.formula,
        medicineType: medicine.type,
        amount: dose?.amount,
        label: dose ? doseLabel(dose, index + 1) : undefined,
      };
    }
    doseLogRepository.save(createLog(ref, status, now, snapshot));
    publish({ type: "dose:recorded", ref, status });
  },

  undoDose(ref: SlotRef): void {
    doseLogRepository.remove(slotId(ref));
    publish({ type: "dose:undone", ref });
  },
};
