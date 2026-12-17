import { useIonToast } from "@ionic/react";
import { useEffect } from "react";
import { appActions } from "./actions";
import { subscribeToRemoteMedicines, syncPatientToCloud } from "./firebaseSync";
import { playSound } from "./sound";
import { caretakerRepository } from "../storage/caretakerRepository";
import { doseLogRepository } from "../storage/doseLogRepository";
import { medicineRepository } from "../storage/medicineRepository";

export default function CloudSyncBridge() {
  const [presentToast] = useIonToast();

  useEffect(() => {
    const profile = caretakerRepository.getPatientProfile();

    void syncPatientToCloud(
      profile,
      medicineRepository.list(),
      doseLogRepository.list(),
    );

    const unsubscribe = subscribeToRemoteMedicines(profile.id, (request) => {
      const existed = medicineRepository
        .list()
        .some((item) => item.id === request.medicine.id);
      appActions.saveMedicine(request.medicine);
      playSound("save");
      void presentToast({
        message: existed
          ? `${request.addedByCaretakerName || "Caretaker"} updated ${request.medicine.name}.`
          : `${request.addedByCaretakerName || "Caretaker"} added ${request.medicine.name} to your schedule.`,
        duration: 4500,
        position: "top",
        cssClass: "app-toast",
      });
    });

    return () => {
      unsubscribe?.();
    };
  }, [presentToast]);

  return null;
}
