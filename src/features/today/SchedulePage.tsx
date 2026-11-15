import {
  IonButton,
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  IonPage,
  IonTitle,
  IonToolbar,
  useIonToast,
  useIonViewWillEnter,
} from "@ionic/react";
import { todayOutline } from "ionicons/icons";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toIsoDate } from "../../domain/date";
import type { RecordedStatus, SlotRef } from "../../domain/doseLog";
import { requestAdd, requestEdit, takePendingSlotFocus } from "../../shared/pendingEdit";
import { playSound } from "../../shared/sound";
import ReminderPrompt from "../../shared/ReminderPrompt";
import { useNow } from "../../shared/useNow";
import DateStrip from "./DateStrip";
import Timeline from "./Timeline";
import { useDaySlots } from "./useDaySlots";
import { useSlotFocus } from "./useSlotFocus";

const FOCUS_DURATION_MS = 10_000;
const UNDO_DURATION_MS = 5_000;

export default function SchedulePage() {
  const navigate = useNavigate();
  const clock = useNow();
  const today = toIsoDate(clock.now);
  const [selected, setSelected] = useState(today);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const { slots, record, undo, refresh: refreshSlots } = useDaySlots(selected, clock.now);
  const [presentToast] = useIonToast();

  function undoWithSound(ref: SlotRef) {
    playSound("undo");
    undo(ref);
  }

  function recordWithToast(ref: SlotRef, status: RecordedStatus) {
    record(ref, status);
    playSound(status === "taken" ? "taken" : "missed");
    presentToast({
      message: status === "taken" ? "Dose marked as taken" : "Dose marked as missed",
      duration: UNDO_DURATION_MS,
      position: "top",
      cssClass: "app-toast",
      buttons: [{ text: "Undo", handler: () => undoWithSound(ref) }],
    });
  }

  const openFromReminder = useCallback(
    (slotKey: string) => {
      const [, date] = slotKey.split("|");
      if (date) {
        setSelected(date);
      }
      setFocusedKey(null);
      window.setTimeout(() => setFocusedKey(slotKey), 50);
      playSound("step");
      navigate("/schedule");
    },
    [navigate],
  );

  useSlotFocus(openFromReminder);

  useEffect(() => {
    if (focusedKey === null) {
      return;
    }
    const targetKey = focusedKey.split(",")[0];
    const scrollTimer = window.setTimeout(() => {
      const element = document.querySelector(`[data-slot-key="${CSS.escape(targetKey)}"]`);
      element?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 200);
    const clearTimer = window.setTimeout(() => setFocusedKey(null), FOCUS_DURATION_MS);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [focusedKey]);

  useIonViewWillEnter(() => {
    clock.refresh();
    refreshSlots();
    const pendingSlot = takePendingSlotFocus();
    if (pendingSlot) {
      openFromReminder(pendingSlot);
    }
  });

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Schedule</IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent>
        <DateStrip selected={selected} today={today} onChange={setSelected} />
        <ReminderPrompt />
        <Timeline
          slots={slots}
          today={today}
          focusedKey={focusedKey}
          onRecord={recordWithToast}
          onUndo={undoWithSound}
          onEdit={(medicineId) => {
            requestEdit(medicineId);
            navigate("/medicines");
          }}
          onAdd={() => {
            requestAdd();
            navigate("/medicines");
          }}
          now={clock.now}
        />
      </IonContent>

      {selected !== today && (
        <IonFooter>
          <IonToolbar style={{ padding: 8 }}>
            <IonButton
              expand="block"
              fill="outline"
              style={{ minHeight: 44 }}
              onClick={() => setSelected(today)}
            >
              <IonIcon slot="start" icon={todayOutline} aria-hidden="true" />
              Back to today
            </IonButton>
          </IonToolbar>
        </IonFooter>
      )}
    </IonPage>
  );
}
