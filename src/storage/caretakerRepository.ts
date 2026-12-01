import {
  generatePairingCode,
  generateUniqueId,
  type CaretakerProfile,
  type LinkedPatient,
  type PatientProfile,
  type UserRole,
} from "../domain/caretaker";

const KEY_ROLE = "medtracker.caretaker.role.v1";
const KEY_ROLE_CHOSEN = "medtracker.caretaker.roleChosen.v1";
const KEY_ONBOARDING_DONE = "medtracker.caretaker.onboardingDone.v1";
const KEY_PROFILE = "medtracker.caretaker.profile.v1";
const KEY_CARETAKER_PROFILE = "medtracker.caretaker.selfProfile.v1";
const KEY_LINKED = "medtracker.caretaker.linked.v1";

function normalizeLinkedPatient(raw: Partial<LinkedPatient> & { patientId: string }): LinkedPatient {
  return {
    patientId: raw.patientId,
    patientName: raw.patientName || "Patient",
    nickname: raw.nickname,
    pairingCode: raw.pairingCode || "",
    linkedAt: raw.linkedAt || new Date().toISOString(),
    medicines: Array.isArray(raw.medicines) ? raw.medicines : [],
    doseLogs: raw.doseLogs && typeof raw.doseLogs === "object" ? raw.doseLogs : {},
    lastSyncedAt: raw.lastSyncedAt,
  };
}

export const caretakerRepository = {
  getRole(): UserRole {
    const raw = localStorage.getItem(KEY_ROLE);
    return raw === "caretaker" ? "caretaker" : "patient";
  },

  setRole(role: UserRole): void {
    localStorage.setItem(KEY_ROLE, role);
    this.setHasChosenRole(true);
  },

  hasChosenRole(): boolean {
    return localStorage.getItem(KEY_ROLE_CHOSEN) === "true";
  },

  setHasChosenRole(chosen = true): void {
    localStorage.setItem(KEY_ROLE_CHOSEN, chosen ? "true" : "false");
  },

  isOnboardingDone(): boolean {
    return localStorage.getItem(KEY_ONBOARDING_DONE) === "true";
  },

  setOnboardingDone(done = true): void {
    localStorage.setItem(KEY_ONBOARDING_DONE, done ? "true" : "false");
  },

  getPatientProfile(): PatientProfile {
    const raw = localStorage.getItem(KEY_PROFILE);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as PatientProfile;
        if (parsed && parsed.id && parsed.pairingCode) {
          return parsed;
        }
      } catch {
        // Fallback to fresh profile creation below
      }
    }

    const newProfile: PatientProfile = {
      id: generateUniqueId("patient"),
      name: "Me",
      pairingCode: generatePairingCode(),
      createdAt: new Date().toISOString(),
    };
    this.savePatientProfile(newProfile);
    return newProfile;
  },

  savePatientProfile(profile: PatientProfile): void {
    localStorage.setItem(KEY_PROFILE, JSON.stringify(profile));
  },

  getCaretakerProfile(): CaretakerProfile {
    const raw = localStorage.getItem(KEY_CARETAKER_PROFILE);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as CaretakerProfile;
        if (parsed && parsed.id) {
          return parsed;
        }
      } catch {
        // Fallback to fresh caretaker profile
      }
    }

    const newProfile: CaretakerProfile = {
      id: generateUniqueId("caretaker"),
      name: "Caretaker",
    };
    this.saveCaretakerProfile(newProfile);
    return newProfile;
  },

  saveCaretakerProfile(profile: CaretakerProfile): void {
    localStorage.setItem(KEY_CARETAKER_PROFILE, JSON.stringify(profile));
  },

  getLinkedPatients(): LinkedPatient[] {
    const raw = localStorage.getItem(KEY_LINKED);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as Array<Partial<LinkedPatient> & { patientId: string }>;
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((p) => Boolean(p?.patientId)).map(normalizeLinkedPatient);
    } catch {
      return [];
    }
  },

  saveLinkedPatients(patients: LinkedPatient[]): void {
    localStorage.setItem(KEY_LINKED, JSON.stringify(patients));
  },

  addLinkedPatient(patient: LinkedPatient): void {
    const existingList = this.getLinkedPatients();
    const prev = existingList.find((p) => p.patientId === patient.patientId);
    const merged: LinkedPatient = {
      ...patient,
      nickname: patient.nickname ?? prev?.nickname,
    };
    const filtered = existingList.filter((p) => p.patientId !== patient.patientId);
    this.saveLinkedPatients([...filtered, merged]);
  },

  updateLinkedPatient(patientId: string, patch: Partial<LinkedPatient>): LinkedPatient[] {
    const updated = this.getLinkedPatients().map((item) =>
      item.patientId === patientId ? normalizeLinkedPatient({ ...item, ...patch }) : item,
    );
    this.saveLinkedPatients(updated);
    return updated;
  },

  removeLinkedPatient(patientId: string): void {
    const remaining = this.getLinkedPatients().filter((p) => p.patientId !== patientId);
    this.saveLinkedPatients(remaining);
  },
};
