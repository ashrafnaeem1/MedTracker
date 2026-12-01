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
  useIonViewDidEnter,
  useIonViewWillEnter,
} from "@ionic/react";
import { todayOutline } from "ionicons/icons";
import { useCallback, useEffect, useRef, useState } from "react";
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
  const contentRef = useRef<HTMLIonContentElement>(null);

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
      const firstKey = slotKey.split(",")[0];
      const [, date] = firstKey.split("|");
      if (date) {
        setSelected(date);
      }
      setFocusedKey(null);
      window.setTimeout(() => setFocusedKey(slotKey), 30);
      playSound("step");
      navigate("/schedule");
    },
    [navigate],
  );

  useSlotFocus(openFromReminder);

  // Listen for back button/gesture to return to Today's date if viewing another date
  useEffect(() => {
    function handleBackEvent(event: Event) {
      if (selected !== today) {
        event.preventDefault();
        setSelected(today);
        playSound("step");
        const customEvt = event as CustomEvent<{ onHandled?: () => void }>;
        customEvt.detail?.onHandled?.();
      }
    }

    window.addEventListener("medtracker:back", handleBackEvent);
    return () => {
      window.removeEventListener("medtracker:back", handleBackEvent);
    };
  }, [selected, today]);

  useEffect(() => {
    if (focusedKey === null) {
      return;
    }
    const targetKey = focusedKey.split(",")[0];
    const scrollTimer = window.setTimeout(() => {
      requestAnimationFrame(async () => {
        const element = document.querySelector<HTMLElement>(`[data-slot-key="${CSS.escape(targetKey)}"]`);
        const contentEl = contentRef.current || document.querySelector<HTMLIonContentElement>("ion-content");
        if (element && contentEl) {
          try {
            const scrollEl = await contentEl.getScrollElement();
            const containerRect = contentEl.getBoundingClientRect();
            const elementRect = element.getBoundingClientRect();
            const elementCenter = elementRect.top + elementRect.height / 2;
            const containerCenter = containerRect.top + containerRect.height / 2;
            const targetScrollTop = scrollEl.scrollTop + (elementCenter - containerCenter);
            await contentEl.scrollToPoint(0, Math.max(0, targetScrollTop), 300);
          } catch (e) {
            element.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        } else if (element) {
          element.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      });
    }, 120);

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

  useIonViewDidEnter(() => {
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

      <IonContent ref={contentRef}>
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
