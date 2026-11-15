import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { futureReminders, type ReminderPlan } from "../domain/reminders";
import { doseLogRepository } from "../storage/doseLogRepository";
import { medicineRepository } from "../storage/medicineRepository";
import {
  cancelNativeExactAlarm,
  scheduleNativeExactAlarm,
  startNativeAlarmListener,
} from "./nativeAlarm";
import { subscribe } from "./events";

const REMINDER_CHANNEL_ID = "dose-reminders";
const ALARM_CHANNEL_ID = "dose-alarms-v2";
const OLD_ALARM_CHANNEL_ID = "dose-alarms";
const ALARM_SOUND = "dose_alarm";
const ALARM_ACTION_TYPE = "DOSE_ALARM";
const TITLE = "Time for your medicine";
const ICON = "ic_stat_reminder";
const HORIZON_DAYS = 7;
const SNOOZE_MINUTES = 10;
const STORED_IDS_KEY = "medtracker.nativeReminderIds.v1";
const SNOOZES_KEY = "medtracker.nativeSnoozes.v1";

interface Snooze {
  id: number;
  slotKey: string;
  at: string;
}

export function isNative(): boolean {
  return Capacitor.isNativePlatform();
}

function notificationId(value: string): number {
  let hash = 5381;
  for (let i = 0; i < value.length; i++) {
    hash = ((hash << 5) + hash + value.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) || 1;
}

function readJson<T>(key: string, fallback: T): T {
  const raw = localStorage.getItem(key);
  return raw ? (JSON.parse(raw) as T) : fallback;
}

function reminder(id: number, channelId: string, actionTypeId: string, at: Date, slotKey: string) {
  return {
    id,
    title: TITLE,
    body: "",
    channelId,
    actionTypeId,
    smallIcon: ICON,
    schedule: { at, allowWhileIdle: true },
    extra: { slotKey },
  };
}

export async function setupNativeReminders(): Promise<void> {
  if (!isNative()) {
    return;
  }
  await LocalNotifications.createChannel({
    id: REMINDER_CHANNEL_ID,
    name: "Dose reminders",
    description: "Reminds you when a dose is due",
    importance: 4,
    visibility: 1,
    vibration: true,
  });
  await LocalNotifications.deleteChannel({ id: OLD_ALARM_CHANNEL_ID });
  await LocalNotifications.createChannel({
    id: ALARM_CHANNEL_ID,
    name: "Dose alarms",
    description: "Dose alarms that repeat until you respond",
    importance: 5,
    visibility: 1,
    vibration: true,
    sound: ALARM_SOUND,
  });
  await LocalNotifications.registerActionTypes({
    types: [
      {
        id: ALARM_ACTION_TYPE,
        actions: [
          { id: "taken", title: "Take" },
          { id: "snooze", title: "Snooze" },
          { id: "missed", title: "Missed" },
        ],
      },
    ],
  });
}

export async function hasNativePermission(): Promise<boolean> {
  if (!isNative()) {
    return false;
  }
  const status = await LocalNotifications.checkPermissions();
  return status.display === "granted";
}

export async function ensureNativePermissions(): Promise<boolean> {
  if (!isNative()) {
    return false;
  }
  if (!(await hasNativePermission())) {
    const requested = await LocalNotifications.requestPermissions();
    if (requested.display !== "granted") {
      return false;
    }
  }
  const exact = await LocalNotifications.checkExactNotificationSetting();
  if (exact.exact_alarm !== "granted") {
    await LocalNotifications.changeExactNotificationSetting();
  }
  return true;
}

function buildNotifications(plans: ReminderPlan[]) {
  const notifications = [];
  for (const plan of plans) {
    if (!plan.alarm) {
      notifications.push(
        reminder(notificationId(plan.key), REMINDER_CHANNEL_ID, "", plan.at, plan.key),
      );
    }
  }
  return notifications;
}

export async function clearSnoozeForSlot(slotKey: string): Promise<void> {
  if (!isNative()) {
    return;
  }
  const snoozes = readJson<Snooze[]>(SNOOZES_KEY, []);
  const matching = snoozes.filter((item) => item.slotKey === slotKey);
  if (matching.length > 0) {
    const toCancelIds = matching.map((item) => item.id);
    await LocalNotifications.cancel({ notifications: toCancelIds.map((id) => ({ id })) });
    void cancelNativeExactAlarm(`${slotKey}#snooze`);

    const remainingSnoozes = snoozes.filter((item) => item.slotKey !== slotKey);
    localStorage.setItem(SNOOZES_KEY, JSON.stringify(remainingSnoozes));
  }
}

export async function syncNativeReminders(): Promise<void> {
  if (!isNative()) {
    return;
  }

  const now = Date.now();
  const loggedKeys = new Set(doseLogRepository.list().map((log) => log.id));
  const snoozes = readJson<Snooze[]>(SNOOZES_KEY, []);
  const keptSnoozes = snoozes.filter(
    (item) => !loggedKeys.has(item.slotKey) && new Date(item.at).getTime() > now,
  );
  const expiredSnoozes = snoozes.filter((item) => !keptSnoozes.includes(item));

  if (expiredSnoozes.length > 0) {
    const toCancelIds = expiredSnoozes.map((item) => item.id);
    await LocalNotifications.cancel({ notifications: toCancelIds.map((id) => ({ id })) });
    for (const item of expiredSnoozes) {
      void cancelNativeExactAlarm(`${item.slotKey}#snooze`);
    }
  }

  const toCancel = [...readJson<number[]>(STORED_IDS_KEY, [])];
  if (toCancel.length > 0) {
    await LocalNotifications.cancel({ notifications: toCancel.map((id) => ({ id })) });
  }

  const plans = futureReminders(
    medicineRepository.list(),
    doseLogRepository.list(),
    new Date(now),
    HORIZON_DAYS,
  );

  const activeMedicines = new Map(medicineRepository.list().map((m) => [m.id, m]));

  for (const plan of plans) {
    const [medicineId, , time] = plan.key.split("|");
    if (loggedKeys.has(plan.key)) {
      void cancelNativeExactAlarm(plan.key);
      void clearSnoozeForSlot(plan.key);
      continue;
    }

    if (plan.alarm) {
      const medicine = activeMedicines.get(medicineId);
      const name = medicine ? medicine.name : "Medicine";
      const formula = medicine ? medicine.formula : "";
      void scheduleNativeExactAlarm(
        plan.at.getTime(),
        name,
        formula,
        time,
        plan.key,
      );
    }
  }

  const notifications = buildNotifications(plans);
  if (notifications.length > 0) {
    await LocalNotifications.schedule({ notifications });
  }

  localStorage.setItem(STORED_IDS_KEY, JSON.stringify(notifications.map((item) => item.id)));
  localStorage.setItem(SNOOZES_KEY, JSON.stringify(keptSnoozes));
}

export async function snoozeDose(slotKey: string): Promise<void> {
  if (!isNative()) {
    return;
  }
  const at = new Date(Date.now() + SNOOZE_MINUTES * 60_000);
  const id = notificationId(`${slotKey}#snooze#${at.getTime()}`);

  const [medicineId, , time] = slotKey.split("|");
  const medicine = medicineRepository.list().find((m) => m.id === medicineId);
  const name = medicine ? medicine.name : "Medicine";
  const formula = medicine ? medicine.formula : "";
  void scheduleNativeExactAlarm(
    at.getTime(),
    name,
    formula,
    time,
    `${slotKey}#snooze`,
  );

  const snoozes = readJson<Snooze[]>(SNOOZES_KEY, []);
  localStorage.setItem(
    SNOOZES_KEY,
    JSON.stringify([...snoozes, { id, slotKey, at: at.toISOString() }]),
  );
}

export function startNativeReminders(navigate?: (path: string) => void): () => void {
  startNativeAlarmListener(navigate);
  void syncNativeReminders();
  return subscribe((event) => {
    if (event.type === "dose:recorded") {
      const slotKey = `${event.ref.medicineId}|${event.ref.date}|${event.ref.time}`;
      void clearSnoozeForSlot(slotKey);
    }
    void syncNativeReminders();
  });
}
