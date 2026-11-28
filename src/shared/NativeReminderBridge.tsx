import type { PluginListenerHandle } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { checkPendingLaunchSlot } from "./nativeAlarm";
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

    const checkLaunchIntent = async () => {
      const pending = await checkPendingLaunchSlot();
      if (pending && pending.slotKey) {
        requestSlotFocus(pending.slotKey);
        navigate("/schedule");
      }
    };

    void checkLaunchIntent();

    void setupNativeReminders().then(() => {
      stopSync = startNativeReminders(navigate);
    });

    void LocalNotifications.addListener("localNotificationActionPerformed", (action) => {
      const slotKey = action.notification.extra?.slotKey;
      if (typeof slotKey !== "string") {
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
