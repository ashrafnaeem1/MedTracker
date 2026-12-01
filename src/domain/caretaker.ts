import type { DoseLog, DoseLogSnapshot, RecordedStatus } from "./doseLog";
import type { Medicine } from "./medicine";

export type UserRole = "patient" | "caretaker";

export interface PatientProfile {
  id: string;
  name: string;
  birthYear?: number;
  pairingCode: string;
  createdAt: string;
}

export interface CaretakerProfile {
  id: string;
  name: string;
  birthYear?: number;
}

export function getDisplayAge(
  birthYear?: number,
  currentYear = new Date().getFullYear(),
): number | null {
  if (!birthYear || isNaN(birthYear) || birthYear <= 1900 || birthYear > currentYear) {
    return null;
  }
  return currentYear - birthYear;
}

export function calculateBirthYearFromAgeOrYear(
  input: string,
  currentYear = new Date().getFullYear(),
): number | null {
  const num = Number(input.trim());
  if (isNaN(num) || num <= 0) return null;
  if (num <= 120) {
    // Input is Age (e.g. 25 or 70) -> Store birth year
    return currentYear - num;
  }
  if (num >= 1900 && num <= currentYear) {
    // Input is Birth Year (e.g. 1961 or 1999) -> Store birth year directly
    return num;
  }
  return null;
}

export interface InputInterpretation {
  valid: boolean;
  kind?: "age" | "year";
  age?: number;
  birthYear?: number;
  label?: string;
  error?: string;
}

export function interpretAgeOrYearInput(
  input: string,
  currentYear = new Date().getFullYear(),
): InputInterpretation {
  const trimmed = input.trim();
  if (!trimmed) {
    return { valid: false };
  }

  const num = Number(trimmed);
  if (isNaN(num) || num <= 0) {
    return {
      valid: false,
      error: "Enter numbers for Age (e.g. 65) or Birth Year (e.g. 1961).",
    };
  }

  if (num <= 120) {
    const birthYear = currentYear - num;
    return {
      valid: true,
      kind: "age",
      age: num,
      birthYear,
      label: `Age ${num} (Birth Year ${birthYear})`,
    };
  }

  if (num >= 1900 && num <= currentYear) {
    const age = currentYear - num;
    return {
      valid: true,
      kind: "year",
      age,
      birthYear: num,
      label: `Born in ${num} (Age ${age})`,
    };
  }

  return {
    valid: false,
    error: `Enter an Age (1–120) or Birth Year (1900–${currentYear}).`,
  };
}

export interface CloudDoseLog extends DoseLogSnapshot {
  slotKey: string;
  medicineId: string;
  date: string;
  time: string;
  status: RecordedStatus;
  loggedAt: string;
}

export interface RemoteMedicineRequest {
  id: string;
  medicine: Medicine;
  addedByCaretakerId: string;
  addedByCaretakerName: string;
  createdAt: string;
}

export interface LinkedPatient {
  patientId: string;
  patientName: string;
  nickname?: string;
  pairingCode: string;
  linkedAt: string;
  medicines: Medicine[];
  doseLogs: Record<string, CloudDoseLog>;
  lastSyncedAt?: string;
}

export function generateUniqueId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function generatePairingCode(): string {
  const chars = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  let result = "CARE-";
  for (let i = 0; i < 6; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

export function getPatientDisplayName(
  patient: Pick<LinkedPatient, "nickname" | "patientName">,
): string {
  const nick = patient.nickname?.trim();
  if (nick) return nick;
  const name = patient.patientName?.trim();
  return name || "Patient";
}

export function encodePairingQrValue(pairingCode: string): string {
  return `medtracker://pair?code=${pairingCode.trim().toUpperCase()}`;
}

export function linkedPatientDoseLogs(patient: LinkedPatient): DoseLog[] {
  return Object.values(patient.doseLogs || {}).map((cl) => ({
    id: cl.slotKey,
    medicineId: cl.medicineId,
    date: cl.date,
    time: cl.time,
    status: cl.status,
    loggedAt: cl.loggedAt,
    medicineName: cl.medicineName,
    medicineFormula: cl.medicineFormula,
    medicineType: cl.medicineType,
    amount: cl.amount,
    label: cl.label,
  }));
}

export function parsePairingPayload(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Handle URI format: medtracker://pair?code=CARE-XXXXXX
  if (trimmed.toLowerCase().startsWith("medtracker://")) {
    try {
      const url = new URL(trimmed);
      const codeParam = url.searchParams.get("code");
      if (codeParam) {
        return normalizePairingCode(codeParam);
      }
    } catch {
      const match = /code=([A-Za-z0-9-]+)/i.exec(trimmed);
      if (match?.[1]) return normalizePairingCode(match[1]);
    }
  }

  // Handle JSON payload if any
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as { code?: string; pairingCode?: string };
      const candidate = parsed.code || parsed.pairingCode;
      if (candidate) return normalizePairingCode(candidate);
    } catch {
      // Ignore malformed JSON
    }
  }

  return normalizePairingCode(trimmed);
}

function normalizePairingCode(input: string): string | null {
  const upper = input.trim().toUpperCase();
  if (/^CARE-[A-Z0-9]{4,10}$/.test(upper)) {
    return upper;
  }
  if (/^[A-Z0-9]{6}$/.test(upper)) {
    return `CARE-${upper}`;
  }
  return null;
}
