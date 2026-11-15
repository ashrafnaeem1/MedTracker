import { shiftDate, slotMoment, toIsoDate } from "./date";
import type { DoseLog } from "./doseLog";
import { slotId } from "./doseLog";
import type { Medicine } from "./medicine";
import { appliesOn } from "./repeat";

export interface ReminderPlan {
  key: string;
  at: Date;
  alarm?: boolean;
}

export interface MergedReminderPlan {
  slotKeys: string[];
  key: string;
  at: Date;
  alarm: boolean;
  medicineNames: string[];
  formulas: string[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
const GRACE_MS = 5 * 60 * 1000;

export function upcomingReminders(
  medicines: Medicine[],
  logs: DoseLog[],
  now: Date,
): ReminderPlan[] {
  const loggedKeys = new Set(logs.map((log) => log.id));
  const today = toIsoDate(now);
  const plans: ReminderPlan[] = [];

  for (const date of [today, shiftDate(today, 1)]) {
    for (const medicine of medicines) {
      if (!appliesOn(medicine.repeat, date)) {
        continue;
      }
      for (const dose of medicine.doses) {
        if (dose.time === "") {
          continue;
        }
        const key = slotId({ medicineId: medicine.id, date, time: dose.time });
        const at = slotMoment(date, dose.time);
        const untilDue = at.getTime() - now.getTime();
        if (untilDue <= -GRACE_MS || untilDue > DAY_MS || loggedKeys.has(key)) {
          continue;
        }
        plans.push({ key, at });
      }
    }
  }

  return plans;
}

export function futureReminders(
  medicines: Medicine[],
  logs: DoseLog[],
  now: Date,
  days: number,
): ReminderPlan[] {
  const loggedKeys = new Set(logs.map((log) => log.id));
  const today = toIsoDate(now);
  const plans: ReminderPlan[] = [];

  for (let offset = 0; offset <= days; offset++) {
    const date = shiftDate(today, offset);
    for (const medicine of medicines) {
      if (!appliesOn(medicine.repeat, date)) {
        continue;
      }
      for (const dose of medicine.doses) {
        if (dose.time === "") {
          continue;
        }
        const key = slotId({ medicineId: medicine.id, date, time: dose.time });
        const at = slotMoment(date, dose.time);
        if (at.getTime() <= now.getTime() || loggedKeys.has(key)) {
          continue;
        }
        plans.push({ key, at, alarm: medicine.alarm === true });
      }
    }
  }

  return plans;
}

export function groupCloseReminderPlans(
  plans: ReminderPlan[],
  medicines: Medicine[],
  windowMs: number = 5 * 60 * 1000,
): MergedReminderPlan[] {
  if (plans.length === 0) return [];

  const medicineMap = new Map(medicines.map((m) => [m.id, m]));
  const sorted = [...plans].sort((a, b) => a.at.getTime() - b.at.getTime());
  const merged: MergedReminderPlan[] = [];

  let currentGroup: ReminderPlan[] = [];

  for (const plan of sorted) {
    if (currentGroup.length === 0) {
      currentGroup.push(plan);
      continue;
    }

    const firstInGroup = currentGroup[0];
    const diff = plan.at.getTime() - firstInGroup.at.getTime();

    if (diff <= windowMs) {
      currentGroup.push(plan);
    } else {
      merged.push(createMergedPlan(currentGroup, medicineMap));
      currentGroup = [plan];
    }
  }

  if (currentGroup.length > 0) {
    merged.push(createMergedPlan(currentGroup, medicineMap));
  }

  return merged;
}

function createMergedPlan(
  group: ReminderPlan[],
  medicineMap: Map<string, Medicine>,
): MergedReminderPlan {
  const first = group[0];
  const slotKeys = group.map((p) => p.key);
  const key = slotKeys.join(",");
  const hasAlarm = group.some((p) => p.alarm === true);

  const medicineNames: string[] = [];
  const formulas: string[] = [];

  for (const plan of group) {
    const [medId] = plan.key.split("|");
    const med = medicineMap.get(medId);
    if (med) {
      if (!medicineNames.includes(med.name)) {
        medicineNames.push(med.name);
      }
      if (med.formula && !formulas.includes(med.formula)) {
        formulas.push(med.formula);
      }
    }
  }

  return {
    slotKeys,
    key,
    at: first.at,
    alarm: hasAlarm,
    medicineNames,
    formulas,
  };
}
