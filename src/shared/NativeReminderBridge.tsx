import type { PluginListenerHandle } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { slotRefFromKey } from "../domain/doseLog";
import { appActions } from "./actions";
import {
  isNative,
  setupNativeReminders,
  snoozeDose,
  startNativeReminders,
} from "./nativeReminders";
import { requestSlotFocus } from "./pendingEdit";

export default function NativeReminderBridge() {
  const navigate = useNavigate();

  useEffect(() => {
    if (!isNative()) {
      return;
    }

    let stopSync: (() => void) | undefined;
    let handle: PluginListenerHandle | undefined;

    void setupNativeReminders().then(() => {
      stopSync = startNativeReminders(navigate);
    });

    void LocalNotifications.addListener("localNotificationActionPerformed", (action) => {
      const slotKey = action.notification.extra?.slotKey;
      if (typeof slotKey !== "string") {
        return;
      }

      if (action.actionId === "taken" || action.actionId === "missed") {
        const ref = slotRefFromKey(slotKey);
        if (ref) {
          appActions.recordDose(ref, action.actionId === "taken" ? "taken" : "missed");
          requestSlotFocus(slotKey);
          navigate("/schedule");
        }
        return;
      }

      if (action.actionId === "snooze") {
        void snoozeDose(slotKey);
        return;
      }

      requestSlotFocus(slotKey);
      navigate("/schedule");
    }).then((listener) => {
      handle = listener;
    });

    return () => {
      stopSync?.();
      void handle?.remove();
    };
  }, [navigate]);

  return null;
}
