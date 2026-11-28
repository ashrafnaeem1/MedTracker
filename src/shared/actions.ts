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
import { caretakerRepository } from "../storage/caretakerRepository";
import {
  removeDoseLogFromCloud,
  syncMedicinesToCloud,
  upsertDoseLogInCloud,
} from "./firebaseSync";

export const appActions = {
  saveMedicine(medicine: Medicine): void {
    medicineRepository.save(medicine);
    publish({ type: "medicine:saved", medicine });

    const profile = caretakerRepository.getPatientProfile();
    void syncMedicinesToCloud(profile, medicineRepository.list());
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

    const profile = caretakerRepository.getPatientProfile();
    void syncMedicinesToCloud(profile, medicineRepository.list());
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
    const log = createLog(ref, status, now, snapshot);
    doseLogRepository.save(log);
    publish({ type: "dose:recorded", ref, status });

    const profile = caretakerRepository.getPatientProfile();
    void upsertDoseLogInCloud(profile, log);
  },

  undoDose(ref: SlotRef): void {
    const id = slotId(ref);
    doseLogRepository.remove(id);
    publish({ type: "dose:undone", ref });

    const profile = caretakerRepository.getPatientProfile();
    void removeDoseLogFromCloud(profile, id);
  },
};
