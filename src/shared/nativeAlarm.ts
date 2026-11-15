import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { slotRefFromKey } from "../domain/doseLog";
import { appActions } from "./actions";
import { isNative, snoozeDose } from "./nativeReminders";
import { requestSlotFocus } from "./pendingEdit";

export interface AlarmActionEvent {
  action: string;
  slotKey: string;
  medicineName: string;
}

export interface NativeAlarmPlugin {
  setAlarm(options: {
    requestCode: number;
    timestamp: number;
    medicineName: string;
    formula?: string;
    time?: string;
    slotKey?: string;
  }): Promise<{ success: boolean }>;

  cancelAlarm(options: { requestCode: number }): Promise<{ success: boolean }>;

  stopRinging(): Promise<{ success: boolean }>;

  addListener(
    eventName: "alarmAction",
    listenerFunc: (event: AlarmActionEvent) => void,
  ): Promise<PluginListenerHandle>;
}

const NativeAlarm = registerPlugin<NativeAlarmPlugin>("NativeAlarm");

function hashCode(str: string): number {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) || 1;
}

export async function scheduleNativeExactAlarm(
  timestamp: number,
  medicineName: string,
  formula: string,
  time: string,
  slotKey: string,
): Promise<boolean> {
  if (!isNative()) {
    return false;
  }
  try {
    const requestCode = hashCode(slotKey);
    await NativeAlarm.setAlarm({
      requestCode,
      timestamp,
      medicineName,
      formula,
      time,
      slotKey,
    });
    return true;
  } catch (e) {
    console.warn("Failed to schedule native exact alarm:", e);
    return false;
  }
}

export async function cancelNativeExactAlarm(slotKey: string): Promise<boolean> {
  if (!isNative()) {
    return false;
  }
  try {
    const requestCode = hashCode(slotKey);
    await NativeAlarm.cancelAlarm({ requestCode });
    return true;
  } catch (e) {
    console.warn("Failed to cancel native exact alarm:", e);
    return false;
  }
}

export async function stopNativeAlarmRinging(): Promise<void> {
  if (!isNative()) {
    return;
  }
  try {
    await NativeAlarm.stopRinging();
  } catch (e) {
    console.warn("Failed to stop native alarm ringing:", e);
  }
}

export function startNativeAlarmListener(navigate?: (path: string) => void): void {
  if (!isNative()) {
    return;
  }
  void NativeAlarm.addListener("alarmAction", (event) => {
    if (!event || !event.slotKey) return;
    const ref = slotRefFromKey(event.slotKey);
    if (!ref) return;

    const action = (event.action || "").toUpperCase();

    if (action.includes("TAKE") || action.includes("TAKEN")) {
      appActions.recordDose(ref, "taken");
      requestSlotFocus(event.slotKey);
      if (navigate) {
        navigate("/schedule");
      }
    } else if (action.includes("MISSED")) {
      appActions.recordDose(ref, "missed");
    } else if (action.includes("SNOOZE")) {
      void snoozeDose(event.slotKey);
    }
  });
}
