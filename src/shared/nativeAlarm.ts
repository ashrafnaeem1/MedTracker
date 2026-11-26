import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { isNative, snoozeDose } from "./nativeReminders";
import { requestSlotFocus } from "./pendingEdit";

export interface AlarmActionEvent {
  action: string;
  slotKey: string;
  medicineName: string;
}

export interface ActiveAlarmInfo {
  ringing: boolean;
  slotKey?: string;
  medicineName?: string;
  time?: string;
  formula?: string;
}

export interface LaunchSlotInfo {
  slotKey?: string;
  action?: string;
}

export interface NativeAlarmPlugin {
  setAlarm(options: {
    requestCode: number;
    timestamp: number;
    medicineName: string;
    formula?: string;
    time?: string;
    slotKey?: string;
  }): Promise<{ success: boolean; exact?: boolean }>;

  cancelAlarm(options: { requestCode: number }): Promise<{ success: boolean }>;

  stopRinging(): Promise<{ success: boolean }>;

  getActiveAlarm?(): Promise<ActiveAlarmInfo>;

  getPendingLaunchSlot?(): Promise<LaunchSlotInfo>;

  checkExactAlarmPermission?(): Promise<{ granted: boolean }>;

  requestExactAlarmPermission?(): Promise<{ success: boolean }>;

  downloadFile?(options: {
    fileName: string;
    content: string;
    mimeType?: string;
  }): Promise<{ success: boolean; path?: string }>;

  addListener(
    eventName: "alarmAction",
    listenerFunc: (event: AlarmActionEvent) => void,
  ): Promise<PluginListenerHandle>;

  addListener(
    eventName: "alarmState",
    listenerFunc: (event: ActiveAlarmInfo) => void,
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

export async function checkNativeExactAlarmPermission(): Promise<boolean> {
  if (!isNative()) {
    return true;
  }
  try {
    if (NativeAlarm.checkExactAlarmPermission) {
      const res = await NativeAlarm.checkExactAlarmPermission();
      return res.granted;
    }
    return true;
  } catch (e) {
    console.warn("Failed to check exact alarm permission:", e);
    return true;
  }
}

export async function requestNativeExactAlarmPermission(): Promise<boolean> {
  if (!isNative()) {
    return true;
  }
  try {
    if (NativeAlarm.requestExactAlarmPermission) {
      await NativeAlarm.requestExactAlarmPermission();
      return true;
    }
    return false;
  } catch (e) {
    console.warn("Failed to request exact alarm permission:", e);
    return false;
  }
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

export async function fetchActiveAlarmState(): Promise<ActiveAlarmInfo | null> {
  if (!isNative()) {
    return null;
  }
  try {
    if (NativeAlarm.getActiveAlarm) {
      return await NativeAlarm.getActiveAlarm();
    }
  } catch (e) {
    console.warn("Failed to fetch active alarm state:", e);
  }
  return null;
}

export async function checkPendingLaunchSlot(): Promise<LaunchSlotInfo | null> {
  if (!isNative()) {
    return null;
  }
  try {
    if (NativeAlarm.getPendingLaunchSlot) {
      const res = await NativeAlarm.getPendingLaunchSlot();
      if (res && res.slotKey) {
        return res;
      }
    }
  } catch (e) {
    console.warn("Failed to check pending launch slot:", e);
  }
  return null;
}

export function startActiveAlarmListener(
  onChange: (info: ActiveAlarmInfo) => void,
): (() => void) | undefined {
  if (!isNative()) {
    return undefined;
  }
  let handle: PluginListenerHandle | undefined;
  void fetchActiveAlarmState().then((info) => {
    if (info) onChange(info);
  });
  void NativeAlarm.addListener("alarmState", (data) => {
    onChange(data);
  }).then((h) => {
    handle = h;
  });
  return () => {
    void handle?.remove();
  };
}

export async function downloadNativeFile(
  fileName: string,
  content: string,
  mimeType = "text/plain",
): Promise<boolean> {
  if (!isNative()) {
    return false;
  }
  try {
    if (NativeAlarm.downloadFile) {
      await NativeAlarm.downloadFile({ fileName, content, mimeType });
      return true;
    }
    return false;
  } catch (e) {
    console.warn("Failed native download:", e);
    return false;
  }
}

export function startNativeAlarmListener(navigate?: (path: string) => void): void {
  if (!isNative()) {
    return;
  }
  void NativeAlarm.addListener("alarmAction", (event) => {
    if (!event || !event.slotKey) return;
    const action = (event.action || "").toUpperCase();

    if (action.includes("OPEN") || action.includes("TAKE") || action.includes("TAKEN")) {
      requestSlotFocus(event.slotKey);
      if (navigate) {
        navigate("/schedule");
      }
    } else if (action.includes("SNOOZE")) {
      void snoozeDose(event.slotKey);
    }
  });
}
