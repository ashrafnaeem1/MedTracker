import {
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonModal,
  IonTitle,
  IonToolbar,
  useIonToast,
} from "@ionic/react";
import { checkmarkCircleOutline, medkitOutline, personOutline } from "ionicons/icons";
import { useState } from "react";
import {
  calculateBirthYearFromAgeOrYear,
  interpretAgeOrYearInput,
  type CaretakerProfile,
  type PatientProfile,
} from "../domain/caretaker";
import { syncPatientToCloud } from "./firebaseSync";
import { playSound } from "./sound";
import { caretakerRepository } from "../storage/caretakerRepository";
import { doseLogRepository } from "../storage/doseLogRepository";
import { medicineRepository } from "../storage/medicineRepository";

interface OnboardingModalProps {
  isOpen: boolean;
  onComplete: () => void;
}

export default function OnboardingModal({ isOpen, onComplete }: OnboardingModalProps) {
  const [presentToast] = useIonToast();
  const [name, setName] = useState("");
  const [ageOrYear, setAgeOrYear] = useState("");
  const [error, setError] = useState<string | null>(null);

  const interpretation = interpretAgeOrYearInput(ageOrYear);

  function handleSave() {
    setError(null);
    const cleanedName = name.trim();
    if (!cleanedName) {
      setError("Please enter your name.");
      return;
    }

    const birthYear = ageOrYear.trim()
      ? calculateBirthYearFromAgeOrYear(ageOrYear)
      : undefined;

    if (ageOrYear.trim() && !birthYear) {
      setError("Please enter a valid Age (e.g. 25) or Birth Year (e.g. 1961).");
      return;
    }

    const currentPatient = caretakerRepository.getPatientProfile();
    const currentCaretaker = caretakerRepository.getCaretakerProfile();

    const updatedPatient: PatientProfile = {
      ...currentPatient,
      name: cleanedName,
      birthYear: birthYear ?? currentPatient.birthYear,
    };

    const updatedCaretaker: CaretakerProfile = {
      ...currentCaretaker,
      name: cleanedName,
      birthYear: birthYear ?? currentCaretaker.birthYear,
    };

    caretakerRepository.savePatientProfile(updatedPatient);
    caretakerRepository.saveCaretakerProfile(updatedCaretaker);
    caretakerRepository.setOnboardingDone(true);

    void syncPatientToCloud(
      updatedPatient,
      medicineRepository.list(),
      doseLogRepository.list(),
    );

    playSound("save");
    void presentToast({
      message: `Welcome to MedTracker, ${cleanedName}!`,
      duration: 3000,
      position: "top",
      cssClass: "app-toast",
    });

    onComplete();
  }

  return (
    <IonModal isOpen={isOpen} backdropDismiss={false}>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Welcome to MedTracker 💊</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <div style={{ padding: 24, maxWidth: 400, margin: "0 auto" }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 28,
              background: "var(--app-chip-bg)",
              color: "var(--ion-color-primary, #2563eb)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: 16,
            }}
          >
            <IonIcon icon={medkitOutline} style={{ fontSize: 32 }} />
          </div>

          <h2 style={{ margin: "0 0 8px", fontSize: 22, fontWeight: 700 }}>
            Set Up Your Profile
          </h2>
          <p style={{ margin: "0 0 20px", fontSize: 14, color: "var(--app-muted-text, #64748b)" }}>
            Enter your details so dose reminders and CareCircle profiles show your name and age.
          </p>

          {error && (
            <p
              style={{
                color: "var(--ion-color-danger, #b42318)",
                fontWeight: 600,
                fontSize: 14,
                margin: "0 0 12px",
              }}
            >
              {error}
            </p>
          )}

          <IonItem
            style={{
              "--background": "var(--app-chip-bg)",
              "--border-radius": "12px",
              marginBottom: 16,
            }}
          >
            <IonLabel position="stacked" style={{ fontWeight: 700 }}>
              YOUR NAME *
            </IonLabel>
            <IonInput
              value={name}
              onIonInput={(e) => setName(e.detail.value ?? "")}
              placeholder="e.g. Alex or Mom"
              style={{ fontSize: 16, fontWeight: 600 }}
            />
          </IonItem>

          <IonItem
            style={{
              "--background": "var(--app-chip-bg)",
              "--border-radius": "12px",
              marginBottom: 4,
            }}
          >
            <IonLabel position="stacked" style={{ fontWeight: 700 }}>
              AGE OR BIRTH YEAR (OPTIONAL)
            </IonLabel>
            <IonInput
              type="text"
              value={ageOrYear}
              onIonInput={(e) => setAgeOrYear(e.detail.value ?? "")}
              placeholder="e.g. 65 or 1961"
              style={{ fontSize: 16, fontWeight: 600 }}
            />
          </IonItem>

          {interpretation.valid ? (
            <div
              style={{
                margin: "6px 0 20px 4px",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "6px 12px",
                borderRadius: 999,
                background: "var(--app-chip-bg)",
                color: "var(--ion-color-primary, #2563eb)",
                border: "1px solid var(--app-border)",
                fontSize: 13,
                fontWeight: 700,
              }}
            >
              <IonIcon icon={checkmarkCircleOutline} />
              App sees: {interpretation.label}
            </div>
          ) : interpretation.error ? (
            <p
              style={{
                fontSize: 12,
                color: "var(--ion-color-danger, #b42318)",
                margin: "6px 0 20px 4px",
                fontWeight: 600,
              }}
            >
              ⚠️ {interpretation.error}
            </p>
          ) : (
            <p
              style={{
                fontSize: 12,
                color: "var(--app-muted-text, #64748b)",
                margin: "6px 0 24px 4px",
              }}
            >
              Enter current Age (e.g. 65) or Birth Year (e.g. 1961). We store only birth year and display age dynamically.
            </p>
          )}

          <IonButton expand="block" style={{ minHeight: 48, fontWeight: 700 }} onClick={handleSave}>
            <IonIcon slot="start" icon={personOutline} />
            Get Started
          </IonButton>
        </div>
      </IonContent>
    </IonModal>
  );
}
