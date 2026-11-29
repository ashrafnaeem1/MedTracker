import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  deleteDoc,
  deleteField,
  collection,
  onSnapshot,
  type Firestore,
} from "firebase/firestore";
import {
  generatePairingCode,
  type CaretakerProfile,
  type CloudDoseLog,
  type LinkedPatient,
  type PatientProfile,
  type RemoteMedicineRequest,
} from "../domain/caretaker";
import type { DoseLog } from "../domain/doseLog";
import type { Medicine } from "../domain/medicine";
import { caretakerRepository } from "../storage/caretakerRepository";

const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;
const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
const authDomain =
  import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ||
  (projectId ? `${projectId}.firebaseapp.com` : undefined);
const storageBucket =
  import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ||
  (projectId ? `${projectId}.appspot.com` : undefined);
const messagingSenderId = import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID;
const appId = import.meta.env.VITE_FIREBASE_APP_ID;

let app: FirebaseApp | undefined;
let db: Firestore | undefined;

if (apiKey && projectId) {
  try {
    const firebaseConfig = {
      apiKey,
      projectId,
      authDomain,
      storageBucket,
      messagingSenderId,
      appId,
    };
    app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
    db = getFirestore(app);
  } catch (e) {
    console.warn("Firebase initialization warning:", e);
  }
} else {
  console.info(
    "Firebase Cloud Sync is inactive. Configure VITE_FIREBASE_API_KEY and VITE_FIREBASE_PROJECT_ID in your .env file to enable Caretaker live sync.",
  );
}

export function isCloudSyncEnabled(): boolean {
  return Boolean(db);
}

function toCloudDoseLogMap(logs: DoseLog[]): Record<string, CloudDoseLog> {
  const map: Record<string, CloudDoseLog> = {};
  for (const log of logs) {
    map[log.id] = {
      slotKey: log.id,
      medicineId: log.medicineId,
      date: log.date,
      time: log.time,
      status: log.status,
      loggedAt: log.loggedAt,
      ...(log.medicineName !== undefined ? { medicineName: log.medicineName } : {}),
      ...(log.medicineFormula !== undefined ? { medicineFormula: log.medicineFormula } : {}),
      ...(log.medicineType !== undefined ? { medicineType: log.medicineType } : {}),
      ...(log.amount !== undefined ? { amount: log.amount } : {}),
      ...(log.label !== undefined ? { label: log.label } : {}),
    };
  }
  return map;
}

/**
 * Ensures the patient's pairing code is uniquely claimed by `profile.id`
 * in `pairingCodes/{code}` so two different users never collide on the same doc.
 */
async function ensureUniquePairingCode(profile: PatientProfile): Promise<PatientProfile> {
  if (!db) return profile;

  let activeProfile = profile;
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = activeProfile.pairingCode.toUpperCase();
    const codeRef = doc(db, "pairingCodes", code);
    const snap = await getDoc(codeRef);

    if (!snap.exists() || snap.data()?.patientId === activeProfile.id) {
      await setDoc(
        codeRef,
        {
          patientId: activeProfile.id,
          pairingCode: code,
          updatedAt: new Date().toISOString(),
        },
        { merge: true },
      );
      return activeProfile;
    }

    // Collision detected with another patientId: regenerate code locally and retry
    activeProfile = {
      ...activeProfile,
      pairingCode: generatePairingCode(),
    };
    caretakerRepository.savePatientProfile(activeProfile);
  }

  return activeProfile;
}

export async function syncPatientToCloud(
  profile: PatientProfile,
  medicines?: Medicine[],
  logs?: DoseLog[],
): Promise<boolean> {
  if (!db) return false;
  try {
    const uniqueProfile = await ensureUniquePairingCode(profile);
    const patientRef = doc(db, "patients", uniqueProfile.id);

    const payload: Record<string, unknown> = {
      patientId: uniqueProfile.id,
      patientName: uniqueProfile.name,
      pairingCode: uniqueProfile.pairingCode.toUpperCase(),
      updatedAt: new Date().toISOString(),
    };

    if (medicines !== undefined) {
      payload.medicines = medicines;
    }
    if (logs !== undefined) {
      payload.doseLogs = toCloudDoseLogMap(logs);
    }

    await setDoc(patientRef, payload, { merge: true });
    return true;
  } catch (e) {
    console.warn("Failed to sync patient profile to cloud:", e);
    return false;
  }
}

export async function syncMedicinesToCloud(
  profile: PatientProfile,
  medicines: Medicine[],
): Promise<boolean> {
  if (!db) return false;
  try {
    const patientRef = doc(db, "patients", profile.id);
    await setDoc(
      patientRef,
      {
        patientId: profile.id,
        patientName: profile.name,
        pairingCode: profile.pairingCode.toUpperCase(),
        medicines,
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );
    return true;
  } catch (e) {
    console.warn("Failed to sync medicines to cloud:", e);
    return false;
  }
}

export async function upsertDoseLogInCloud(
  profile: PatientProfile,
  log: DoseLog,
): Promise<boolean> {
  if (!db) return false;
  try {
    const patientRef = doc(db, "patients", profile.id);
    const cloudLog: CloudDoseLog = {
      slotKey: log.id,
      medicineId: log.medicineId,
      date: log.date,
      time: log.time,
      status: log.status,
      loggedAt: log.loggedAt,
      ...(log.medicineName !== undefined ? { medicineName: log.medicineName } : {}),
      ...(log.medicineFormula !== undefined ? { medicineFormula: log.medicineFormula } : {}),
      ...(log.medicineType !== undefined ? { medicineType: log.medicineType } : {}),
      ...(log.amount !== undefined ? { amount: log.amount } : {}),
      ...(log.label !== undefined ? { label: log.label } : {}),
    };

    await setDoc(
      patientRef,
      {
        patientId: profile.id,
        patientName: profile.name,
        pairingCode: profile.pairingCode.toUpperCase(),
        doseLogs: {
          [log.id]: cloudLog,
        },
        lastLoggedAt: log.loggedAt,
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );
    return true;
  } catch (e) {
    console.warn("Failed to upsert dose log in cloud:", e);
    return false;
  }
}

export async function removeDoseLogFromCloud(
  profile: PatientProfile,
  slotKey: string,
): Promise<boolean> {
  if (!db) return false;
  try {
    const patientRef = doc(db, "patients", profile.id);
    await setDoc(
      patientRef,
      {
        doseLogs: {
          [slotKey]: deleteField(),
        },
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );
    return true;
  } catch (e) {
    console.warn("Failed to remove dose log from cloud:", e);
    return false;
  }
}

export async function fetchPatientByCode(pairingCode: string): Promise<LinkedPatient | null> {
  if (!db) return null;
  try {
    const code = pairingCode.trim().toUpperCase();
    const codeRef = doc(db, "pairingCodes", code);
    const codeSnap = await getDoc(codeRef);

    let patientId: string | undefined;
    if (codeSnap.exists()) {
      patientId = codeSnap.data()?.patientId as string | undefined;
    }

    const patientRef = patientId ? doc(db, "patients", patientId) : doc(db, "patients", code);
    const snap = await getDoc(patientRef);

    if (snap.exists()) {
      const data = snap.data();
      return {
        patientId: (data.patientId as string) || patientId || `patient-${code}`,
        patientName: (data.patientName as string) || "Patient",
        pairingCode: code,
        linkedAt: new Date().toISOString(),
        medicines: Array.isArray(data.medicines) ? (data.medicines as Medicine[]) : [],
        doseLogs:
          data.doseLogs && typeof data.doseLogs === "object"
            ? (data.doseLogs as Record<string, CloudDoseLog>)
            : {},
        lastSyncedAt: (data.updatedAt as string) || new Date().toISOString(),
      };
    }
  } catch (e) {
    console.warn("Failed to fetch patient by pairing code:", e);
  }
  return null;
}

export function subscribeToPatientCloud(
  patientId: string,
  onUpdate: (data: Partial<LinkedPatient>) => void,
): (() => void) | undefined {
  if (!db || !patientId) return undefined;
  try {
    const docRef = doc(db, "patients", patientId);
    const unsubscribe = onSnapshot(docRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        onUpdate({
          patientName: (data.patientName as string) || "Patient",
          pairingCode: data.pairingCode as string | undefined,
          medicines: Array.isArray(data.medicines) ? (data.medicines as Medicine[]) : [],
          doseLogs:
            data.doseLogs && typeof data.doseLogs === "object"
              ? (data.doseLogs as Record<string, CloudDoseLog>)
              : {},
          lastSyncedAt: (data.updatedAt as string) || new Date().toISOString(),
        });
      }
    });
    return unsubscribe;
  } catch (e) {
    console.warn("Failed to subscribe to live patient updates:", e);
    return undefined;
  }
}

export interface LinkedCaretakerInfo {
  caretakerId: string;
  caretakerName: string;
  linkedAt: string;
}

/**
 * Called by the caretaker side after successfully linking a patient.
 * Writes a small record into the patient's doc so the patient can see
 * who is monitoring them.
 */
export async function registerCaretakerLink(
  patientId: string,
  caretaker: CaretakerProfile,
): Promise<boolean> {
  if (!db || !patientId) return false;
  try {
    const ref = doc(db, "patients", patientId, "caretakers", caretaker.id);
    await setDoc(ref, {
      caretakerId: caretaker.id,
      caretakerName: caretaker.name,
      linkedAt: new Date().toISOString(),
    });
    return true;
  } catch (e) {
    console.warn("Failed to register caretaker link:", e);
    return false;
  }
}

/**
 * Called on the patient side: live list of caretakers watching this patient.
 */
export function subscribeToMyCaretakers(
  patientId: string,
  onChange: (caretakers: LinkedCaretakerInfo[]) => void,
): (() => void) | undefined {
  if (!db || !patientId) return undefined;
  try {
    const colRef = collection(db, "patients", patientId, "caretakers");
    return onSnapshot(colRef, (snap) => {
      const list: LinkedCaretakerInfo[] = snap.docs
        .map((d) => d.data() as LinkedCaretakerInfo)
        .filter((c) => c?.caretakerId && c?.caretakerName);
      onChange(list);
    });
  } catch (e) {
    console.warn("Failed to subscribe to caretakers list:", e);
    return undefined;
  }
}

export async function pushRemoteMedicineToPatient(
  patientId: string,
  medicine: Medicine,
  caretaker: CaretakerProfile,
): Promise<boolean> {
  if (!db || !patientId) return false;
  try {
    const reqRef = doc(db, "patients", patientId, "remoteMedicines", medicine.id);
    const payload: RemoteMedicineRequest = {
      id: medicine.id,
      medicine,
      addedByCaretakerId: caretaker.id,
      addedByCaretakerName: caretaker.name,
      createdAt: new Date().toISOString(),
    };
    await setDoc(reqRef, payload);
    return true;
  } catch (e) {
    console.warn("Failed to push remote medicine to patient:", e);
    return false;
  }
}

export function subscribeToRemoteMedicines(
  patientId: string,
  onMedicineReceived: (request: RemoteMedicineRequest) => void,
): (() => void) | undefined {
  if (!db || !patientId) return undefined;
  try {
    const colRef = collection(db, "patients", patientId, "remoteMedicines");
    const unsubscribe = onSnapshot(colRef, (snapshot) => {
      for (const change of snapshot.docChanges()) {
        if (change.type === "added" || change.type === "modified") {
          const data = change.doc.data() as RemoteMedicineRequest;
          if (data?.medicine?.id) {
            onMedicineReceived(data);
            void deleteDoc(change.doc.ref).catch((err) => {
              console.warn("Failed to acknowledge remote medicine:", err);
            });
          }
        }
      }
    });
    return unsubscribe;
  } catch (e) {
    console.warn("Failed to subscribe to remote medicines:", e);
    return undefined;
  }
}
