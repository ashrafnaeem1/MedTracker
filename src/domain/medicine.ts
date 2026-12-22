export const MEDICINE_TYPES = [
  "Tablet",
  "Syrup",
  "Injection",
  "Drops",
  "Cream",
  "Inhaler",
  "Other",
] as const;

export type MedicineType = (typeof MEDICINE_TYPES)[number];

export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

export type Weekday = (typeof WEEKDAYS)[number];

export type Repeat = { kind: "daily" } | { kind: "weekly"; days: Weekday[] };

export interface Dose {
  time: string;
  amount: number;
  label?: string;
}

export interface MedicineStock {
  remaining: number;
  lowThreshold: number;
}

export interface Medicine {
  id: string;
  name: string;
  formula: string;
  type: MedicineType;
  repeat: Repeat;
  doses: Dose[];
  alarm?: boolean;
  stock?: MedicineStock;
  createdAt: string;
  updatedAt: string;
}

export type MedicineDraft = Pick<
  Medicine,
  "name" | "formula" | "type" | "repeat" | "doses" | "alarm" | "stock"
>;

export type MedicineErrors = Partial<
  Record<"name" | "times" | "amounts" | "days" | "stock", string>
>;

export function generateMedicineId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `med-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function validateDraft(draft: MedicineDraft): MedicineErrors {
  const errors: MedicineErrors = {};

  if (draft.name.trim() === "") {
    errors.name = "Please enter a name";
  }

  const times = draft.doses.map((dose) => dose.time);
  if (times.length === 0) {
    errors.times = "Choose how often to take it";
  } else if (times.some((time) => time === "")) {
    errors.times = "Every dose needs a time";
  } else if (new Set(times).size !== times.length) {
    errors.times = "Two doses cannot share the same time";
  }

  if (draft.doses.some((dose) => !(dose.amount > 0))) {
    errors.amounts = "Quantity must be more than 0";
  }

  if (draft.repeat.kind === "weekly" && draft.repeat.days.length === 0) {
    errors.days = "Choose at least one day";
  }

  if (draft.stock !== undefined) {
    if (
      isNaN(draft.stock.remaining) ||
      draft.stock.remaining < 0 ||
      isNaN(draft.stock.lowThreshold) ||
      draft.stock.lowThreshold < 0
    ) {
      errors.stock = "Stock quantities cannot be negative";
    }
  }

  return errors;
}

export function createMedicine(draft: MedicineDraft, now: Date = new Date()): Medicine {
  const stamp = now.toISOString();
  return { id: generateMedicineId(), ...normalise(draft), createdAt: stamp, updatedAt: stamp };
}

export function updateMedicine(
  existing: Medicine,
  draft: MedicineDraft,
  now: Date = new Date(),
): Medicine {
  const normalised = normalise(draft);
  return {
    ...existing,
    ...normalised,
    stock: normalised.stock,
    updatedAt: now.toISOString(),
  };
}

export function findDuplicateName(
  name: string,
  medicines: Medicine[],
  ignoreId?: string,
): Medicine | undefined {
  const key = name.trim().toLowerCase();
  return medicines.find((item) => item.id !== ignoreId && item.name.trim().toLowerCase() === key);
}

function normalise(draft: MedicineDraft): MedicineDraft {
  const selectedDays: Weekday[] = draft.repeat.kind === "weekly" ? draft.repeat.days : [];
  const repeat: Repeat =
    draft.repeat.kind === "weekly"
      ? { kind: "weekly", days: WEEKDAYS.filter((day) => selectedDays.includes(day)) }
      : { kind: "daily" };

  return {
    alarm: draft.alarm ?? false,
    name: draft.name.trim(),
    formula: draft.formula.trim(),
    type: draft.type,
    repeat,
    doses: [...draft.doses]
      .sort((a, b) => a.time.localeCompare(b.time))
      .map((dose) => ({ ...dose, label: dose.label?.trim() || undefined })),
    stock:
      draft.stock !== undefined
        ? {
            remaining: Math.round(Math.max(0, draft.stock.remaining) * 100) / 100,
            lowThreshold: Math.round(Math.max(0, draft.stock.lowThreshold) * 100) / 100,
          }
        : undefined,
  };
}
