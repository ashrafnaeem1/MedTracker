import type { Medicine } from "../domain/medicine";
import {
  createLog,
  slotId,
  type DoseLogSnapshot,
  type RecordedStatus,
  type SlotRef,
} from "../domain/doseLog";
import { doseLabel } from "../domain/doseLabel";
import { adjustMedicineStock } from "../domain/stock";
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
    const prevLog = doseLogRepository.get(ref);
    const medicine = medicineRepository.list().find((item) => item.id === ref.medicineId);
    const index = medicine ? medicine.doses.findIndex((d) => d.time === ref.time) : -1;
    const dose = medicine && index !== -1 ? medicine.doses[index] : undefined;

    let snapshot: DoseLogSnapshot | undefined = customSnapshot;
    if (!snapshot && medicine) {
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

    if (medicine?.stock) {
      const doseAmount = dose?.amount ?? prevLog?.amount ?? 1;
      let stockDelta = 0;
      if (status === "taken" && prevLog?.status !== "taken") {
        stockDelta = -doseAmount;
      } else if (status !== "taken" && prevLog?.status === "taken") {
        stockDelta = doseAmount;
      }

      if (stockDelta !== 0) {
        const updatedMed = adjustMedicineStock(medicine, stockDelta, now);
        medicineRepository.save(updatedMed);
        publish({ type: "medicine:saved", medicine: updatedMed });
        void syncMedicinesToCloud(profile, medicineRepository.list());
      }
    }
  },

  undoDose(ref: SlotRef): void {
    const id = slotId(ref);
    const prevLog = doseLogRepository.get(id);
    doseLogRepository.remove(id);
    publish({ type: "dose:undone", ref });

    const profile = caretakerRepository.getPatientProfile();
    void removeDoseLogFromCloud(profile, id);

    if (prevLog?.status === "taken") {
      const medicine = medicineRepository.list().find((item) => item.id === ref.medicineId);
      if (medicine?.stock) {
        const dose = medicine.doses.find((d) => d.time === ref.time);
        const doseAmount = dose?.amount ?? prevLog.amount ?? 1;
        const updatedMed = adjustMedicineStock(medicine, doseAmount);
        medicineRepository.save(updatedMed);
        publish({ type: "medicine:saved", medicine: updatedMed });
        void syncMedicinesToCloud(profile, medicineRepository.list());
      }
    }
  },

  refillStock(medicineId: string, addAmount: number): Medicine | undefined {
    const medicine = medicineRepository.list().find((item) => item.id === medicineId);
    if (!medicine || isNaN(addAmount) || addAmount <= 0) return undefined;

    const updated: Medicine = medicine.stock
      ? adjustMedicineStock(medicine, addAmount)
      : {
          ...medicine,
          stock: { remaining: Math.max(0, addAmount), lowThreshold: 5 },
          updatedAt: new Date().toISOString(),
        };

    medicineRepository.save(updated);
    publish({ type: "medicine:saved", medicine: updated });

    const profile = caretakerRepository.getPatientProfile();
    void syncMedicinesToCloud(profile, medicineRepository.list());
    return updated;
  },
};
