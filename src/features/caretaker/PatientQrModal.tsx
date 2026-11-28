import {
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonModal,
  IonTitle,
  IonToolbar,
  useIonToast,
} from "@ionic/react";
import { checkmarkCircleOutline, closeOutline, copyOutline, qrCodeOutline } from "ionicons/icons";
import { useEffect, useState } from "react";
import { encodePairingQrValue, type PatientProfile } from "../../domain/caretaker";
import QrCode from "../../shared/QrCode";
import { syncPatientToCloud } from "../../shared/firebaseSync";
import { playSound } from "../../shared/sound";
import { doseLogRepository } from "../../storage/doseLogRepository";
import { medicineRepository } from "../../storage/medicineRepository";
import { PALETTE } from "../today/palette";

interface PatientQrModalProps {
  isOpen: boolean;
  profile: PatientProfile;
  onDismiss: () => void;
}

export default function PatientQrModal({ isOpen, profile, onDismiss }: PatientQrModalProps) {
  const [presentToast] = useIonToast();
  const [synced, setSynced] = useState(false);

  useEffect(() => {
    if (isOpen && profile) {
      void syncPatientToCloud(
        profile,
        medicineRepository.list(),
        doseLogRepository.list(),
      ).then((ok) => {
        setSynced(ok);
      });
    }
  }, [isOpen, profile]);

  function handleCopyCode() {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      void navigator.clipboard.writeText(profile.pairingCode);
    }
    playSound("save");
    void presentToast({
      message: `Pairing Code ${profile.pairingCode} copied to clipboard!`,
      duration: 3000,
      position: "top",
      cssClass: "app-toast",
    });
  }

  return (
    <IonModal isOpen={isOpen} onDidDismiss={onDismiss}>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Connect Caretaker</IonTitle>
          <IonButton slot="end" fill="clear" onClick={onDismiss}>
            <IonIcon icon={closeOutline} slot="icon-only" />
          </IonButton>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <div
          style={{
            padding: 24,
            textAlign: "center",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 28,
              background: PALETTE.pill.taken.background,
              color: PALETTE.pill.taken.text,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: 12,
            }}
          >
            <IonIcon icon={qrCodeOutline} style={{ fontSize: 32 }} />
          </div>

          <h2 style={{ margin: "0 0 6px", fontSize: 22, fontWeight: 700, color: PALETTE.text }}>
            {profile.name}
          </h2>
          <p style={{ margin: 0, fontSize: 15, color: PALETTE.mutedText, maxWidth: 300 }}>
            Have your caretaker scan this QR code or enter your Care Code to monitor your schedule in real-time.
          </p>

          <div style={{ margin: "24px 0 16px" }}>
            <QrCode value={encodePairingQrValue(profile.pairingCode)} size={220} />
          </div>

          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 12,
              padding: "10px 20px",
              borderRadius: 16,
              background: "var(--app-chip-bg)",
              border: "1px solid var(--app-border)",
              marginTop: 8,
            }}
          >
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: PALETTE.mutedText }}>
                CARE PAIRING CODE
              </div>
              <div
                style={{
                  fontSize: 24,
                  fontWeight: 800,
                  color: PALETTE.text,
                  letterSpacing: 2,
                  fontFamily: "monospace",
                }}
              >
                {profile.pairingCode}
              </div>
            </div>
            <IonButton fill="clear" onClick={handleCopyCode} title="Copy Code">
              <IonIcon icon={copyOutline} slot="icon-only" />
            </IonButton>
          </div>

          <p style={{ marginTop: 16, fontSize: 13, color: PALETTE.mutedText }}>
            {synced ? (
              <span style={{ color: PALETTE.taken.text, fontWeight: 600 }}>
                <IonIcon icon={checkmarkCircleOutline} style={{ verticalAlign: "middle", marginRight: 4 }} />
                Live Cloud Sync Active
              </span>
            ) : (
              "Ready to pair with caretaker"
            )}
          </p>
        </div>
      </IonContent>
    </IonModal>
  );
}
