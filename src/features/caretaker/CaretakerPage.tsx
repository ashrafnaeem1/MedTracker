import {
  IonAlert,
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonModal,
  IonPage,
  IonTitle,
  IonToolbar,
  useIonToast,
  useIonViewWillEnter,
} from "@ionic/react";
import {
  cameraOutline,
  chevronForwardOutline,
  closeOutline,
  createOutline,
  heartOutline,
  personAddOutline,
  personCircleOutline,
  qrCodeOutline,
  shieldCheckmarkOutline,
} from "ionicons/icons";
import { useEffect, useMemo, useState } from "react";
import {
  getPatientDisplayName,
  linkedPatientDoseLogs,
  parsePairingPayload,
  type CaretakerProfile,
  type LinkedPatient,
  type PatientProfile,
} from "../../domain/caretaker";
import { toIsoDate } from "../../domain/date";
import { buildDaySlots } from "../../domain/daySchedule";
import type { Medicine } from "../../domain/medicine";
import {
  fetchPatientByCode,
  registerCaretakerLink,
  subscribeToMyCaretakers,
  subscribeToPatientCloud,
  syncPatientToCloud,
  type LinkedCaretakerInfo,
} from "../../shared/firebaseSync";
import { playSound } from "../../shared/sound";
import { useNow } from "../../shared/useNow";
import { caretakerRepository } from "../../storage/caretakerRepository";
import { doseLogRepository } from "../../storage/doseLogRepository";
import { medicineRepository } from "../../storage/medicineRepository";
import { PALETTE } from "../today/palette";
import PatientDetailModal from "./PatientDetailModal";
import PatientQrModal from "./PatientQrModal";
import QrScannerModal from "./QrScannerModal";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "P";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function CaretakerPage() {
  const [presentToast] = useIonToast();
  const clock = useNow();
  const [profile, setProfile] = useState<PatientProfile>(() =>
    caretakerRepository.getPatientProfile(),
  );
  const [caretakerProfile, setCaretakerProfile] = useState<CaretakerProfile>(() =>
    caretakerRepository.getCaretakerProfile(),
  );
  const [linkedPatients, setLinkedPatients] = useState<LinkedPatient[]>(() =>
    caretakerRepository.getLinkedPatients(),
  );

  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isEditNameOpen, setIsEditNameOpen] = useState(false);

  const [pairingInput, setPairingInput] = useState("");
  const [nicknameInput, setNicknameInput] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [isLinking, setIsLinking] = useState(false);
  const [myCaretakers, setMyCaretakers] = useState<LinkedCaretakerInfo[]>([]);

  // Subscribe to the patient-facing caretakers list for this device's own patientId
  useEffect(() => {
    const currentProfile = caretakerRepository.getPatientProfile();
    const unsub = subscribeToMyCaretakers(currentProfile.id, setMyCaretakers);
    return () => { unsub?.(); };
  }, []);

  useIonViewWillEnter(() => {
    setProfile(caretakerRepository.getPatientProfile());
    setCaretakerProfile(caretakerRepository.getCaretakerProfile());
    setLinkedPatients(caretakerRepository.getLinkedPatients());
  });

  const linkedIdsKey = useMemo(
    () => linkedPatients.map((p) => p.patientId).sort().join(","),
    [linkedPatients],
  );

  useEffect(() => {
    if (!linkedIdsKey) return;
    const ids = linkedIdsKey.split(",").filter(Boolean);

    const unsubs = ids.map((patientId) => {
      return subscribeToPatientCloud(patientId, (update) => {
        const persisted = caretakerRepository.updateLinkedPatient(patientId, update);
        setLinkedPatients(persisted);
      });
    });

    return () => {
      unsubs.forEach((u) => u?.());
    };
  }, [linkedIdsKey]);

  const selectedPatient = useMemo(
    () => linkedPatients.find((p) => p.patientId === selectedPatientId) || null,
    [linkedPatients, selectedPatientId],
  );

  async function linkByRawCode(rawCode: string, customNickname?: string) {
    setLinkError(null);
    const normalized = parsePairingPayload(rawCode);
    if (!normalized) {
      setLinkError("Enter a valid Care Pairing Code (e.g. CARE-839201).");
      return;
    }

    setIsLinking(true);
    try {
      const patient = await fetchPatientByCode(normalized);
      if (!patient) {
        setLinkError(
          `No active patient found with code '${normalized}'. Ask the patient to open MedTracker with internet enabled.`,
        );
        return;
      }

      const nick = customNickname?.trim();
      const toSave: LinkedPatient = nick ? { ...patient, nickname: nick } : patient;
      caretakerRepository.addLinkedPatient(toSave);
      setLinkedPatients(caretakerRepository.getLinkedPatients());
      // Register the caretaker so the patient can see who is watching them
      void registerCaretakerLink(patient.patientId, caretakerProfile);
      playSound("save");
      void presentToast({
        message: `Linked ${getPatientDisplayName(toSave)}!`,
        duration: 3000,
        position: "top",
        cssClass: "app-toast",
      });
      setPairingInput("");
      setNicknameInput("");
      setIsLinkModalOpen(false);
    } finally {
      setIsLinking(false);
    }
  }

  function handleSaveMyName(newName: string) {
    const cleaned = newName.trim();
    if (!cleaned) return;

    const updatedPatient: PatientProfile = { ...profile, name: cleaned };
    const updatedCaretaker: CaretakerProfile = { ...caretakerProfile, name: cleaned };

    caretakerRepository.savePatientProfile(updatedPatient);
    caretakerRepository.saveCaretakerProfile(updatedCaretaker);
    setProfile(updatedPatient);
    setCaretakerProfile(updatedCaretaker);

    void syncPatientToCloud(
      updatedPatient,
      medicineRepository.list(),
      doseLogRepository.list(),
    );
    playSound("save");
    void presentToast({
      message: `Updated your display name to "${cleaned}"`,
      duration: 2500,
      position: "top",
      cssClass: "app-toast",
    });
  }

  function handleNicknameChange(patientId: string, nickname: string) {
    const updated = caretakerRepository.updateLinkedPatient(patientId, {
      nickname: nickname || undefined,
    });
    setLinkedPatients(updated);
    playSound("save");
  }

  function handleUnlinkPatient(patientId: string) {
    caretakerRepository.removeLinkedPatient(patientId);
    setLinkedPatients(caretakerRepository.getLinkedPatients());
    playSound("undo");
    void presentToast({
      message: "Unlinked patient account.",
      duration: 2500,
      position: "top",
      cssClass: "app-toast",
    });
  }

  function handleRemoteMedicineSent(patientId: string, medicine: Medicine) {
    const target = linkedPatients.find((p) => p.patientId === patientId);
    if (!target) return;
    const updatedMeds = [...(target.medicines || []), medicine];
    const updated = caretakerRepository.updateLinkedPatient(patientId, {
      medicines: updatedMeds,
    });
    setLinkedPatients(updated);
  }

  const todayIso = toIsoDate(clock.now);

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>CareCircle</IonTitle>
          <IonButton
            slot="end"
            fill="clear"
            onClick={() => setIsQrModalOpen(true)}
            title="My QR Pairing Code"
          >
            <IonIcon icon={qrCodeOutline} slot="icon-only" />
          </IonButton>
        </IonToolbar>
      </IonHeader>

      <IonContent style={{ "--padding-bottom": "80px" } as React.CSSProperties}>
        <div style={{ padding: 16 }}>
          {/* Own Identity & Share Card */}
          <div
            style={{
              padding: 16,
              borderRadius: 18,
              background: PALETTE.surface,
              border: "1px solid var(--app-border)",
              marginBottom: 20,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    background: PALETTE.pill.taken.background,
                    color: PALETTE.pill.taken.text,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <IonIcon icon={personCircleOutline} style={{ fontSize: 28 }} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <h3
                      style={{
                        margin: 0,
                        fontSize: 17,
                        fontWeight: 700,
                        color: PALETTE.text,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {profile.name}
                    </h3>
                    <IonButton
                      size="small"
                      fill="clear"
                      style={{ "--padding-start": "4px", "--padding-end": "4px", margin: 0 }}
                      onClick={() => setIsEditNameOpen(true)}
                      title="Edit my name"
                    >
                      <IonIcon icon={createOutline} slot="icon-only" style={{ fontSize: 16 }} />
                    </IonButton>
                  </div>
                  <p style={{ margin: 0, fontSize: 13, color: PALETTE.mutedText }}>
                    My Code: <strong>{profile.pairingCode}</strong>
                  </p>
                </div>
              </div>
              <IonButton size="small" fill="outline" onClick={() => setIsQrModalOpen(true)}>
                <IonIcon slot="start" icon={qrCodeOutline} />
                Share QR
              </IonButton>
            </div>
          </div>

          {/* My Caretakers – who is watching over this device's patient */}
          {myCaretakers.length > 0 && (
            <div
              style={{
                padding: 16,
                borderRadius: 18,
                background: PALETTE.surface,
                border: "1px solid var(--app-border)",
                marginBottom: 20,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                <IonIcon
                  icon={shieldCheckmarkOutline}
                  style={{ fontSize: 20, color: PALETTE.taken.text, flexShrink: 0 }}
                />
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: PALETTE.text }}>
                  Watching over you
                </h3>
              </div>
              <p style={{ margin: "0 0 10px", fontSize: 13, color: PALETTE.mutedText }}>
                These caretakers have linked to your account and can see your schedule.
              </p>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {myCaretakers.map((ct) => (
                  <div
                    key={ct.caretakerId}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      padding: "8px 12px",
                      borderRadius: 12,
                      background: "var(--app-chip-bg)",
                      border: "1px solid var(--app-border)",
                    }}
                  >
                    <div
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 17,
                        background: PALETTE.taken.background,
                        color: PALETTE.taken.text,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 13,
                        fontWeight: 800,
                        flexShrink: 0,
                      }}
                    >
                      {ct.caretakerName.trim().slice(0, 2).toUpperCase()}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 15,
                          fontWeight: 700,
                          color: PALETTE.text,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {ct.caretakerName}
                      </div>
                      <div style={{ fontSize: 12, color: PALETTE.mutedText }}>
                        Linked {new Date(ct.linkedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Patient Accounts Section */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              margin: "8px 0 12px",
            }}
          >
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: PALETTE.text }}>
              Patient Accounts ({linkedPatients.length})
            </h2>
            <IonButton size="small" color="primary" onClick={() => setIsLinkModalOpen(true)}>
              <IonIcon slot="start" icon={personAddOutline} />
              Add Patient
            </IonButton>
          </div>

          {linkedPatients.length === 0 ? (
            <div className="mt-empty" style={{ margin: "32px 0" }}>
              <IonIcon
                icon={heartOutline}
                aria-hidden="true"
                style={{ fontSize: 56, color: PALETTE.mutedText }}
              />
              <h2 className="mt-name" style={{ margin: "16px 0 8px", color: PALETTE.text }}>
                No patient accounts yet
              </h2>
              <p style={{ margin: "0 0 16px", fontSize: 15, color: PALETTE.mutedText, maxWidth: 290 }}>
                Scan a patient's QR code or enter their Care Code to view their schedule, add medicines, and export CSV reports.
              </p>
              <IonButton onClick={() => setIsScannerOpen(true)}>
                <IonIcon slot="start" icon={cameraOutline} />
                Scan Patient QR
              </IonButton>
            </div>
          ) : (
            linkedPatients.map((patient) => {
              const displayName = getPatientDisplayName(patient);
              const slots = buildDaySlots(
                patient.medicines || [],
                linkedPatientDoseLogs(patient),
                todayIso,
                clock.now,
              );
              const takenCount = slots.filter((s) => s.status === "taken").length;
              const missedCount = slots.filter((s) => s.status === "missed").length;
              const dueCount = slots.filter(
                (s) => s.status === "upcoming" || s.status === "unknown",
              ).length;

              return (
                <div
                  key={patient.patientId}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedPatientId(patient.patientId)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedPatientId(patient.patientId);
                    }
                  }}
                  style={{
                    padding: 16,
                    borderRadius: 18,
                    background: PALETTE.surface,
                    border: "1px solid var(--app-border)",
                    boxShadow: "0 4px 14px rgba(0,0,0,0.05)",
                    marginBottom: 14,
                    cursor: "pointer",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                      <div
                        style={{
                          width: 46,
                          height: 46,
                          borderRadius: 23,
                          background: "var(--ion-color-primary, #2563eb)",
                          color: "#ffffff",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 16,
                          fontWeight: 800,
                          flexShrink: 0,
                        }}
                      >
                        {getInitials(displayName)}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <h3
                          style={{
                            margin: 0,
                            fontSize: 18,
                            fontWeight: 700,
                            color: PALETTE.text,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {displayName}
                        </h3>
                        <p style={{ margin: "2px 0 0", fontSize: 12, color: PALETTE.mutedText }}>
                          {patient.nickname && patient.patientName !== patient.nickname
                            ? `${patient.patientName} · `
                            : ""}
                          {(patient.medicines || []).length} medicine(s) · {patient.pairingCode}
                        </p>
                      </div>
                    </div>
                    <IonIcon icon={chevronForwardOutline} style={{ fontSize: 20, color: PALETTE.mutedText }} />
                  </div>

                  {/* Today's Adherence Summary Pills */}
                  <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        padding: "4px 10px",
                        borderRadius: 999,
                        background: PALETTE.taken.background,
                        color: PALETTE.taken.text,
                      }}
                    >
                      {takenCount} Taken
                    </span>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        padding: "4px 10px",
                        borderRadius: 999,
                        background: "var(--app-chip-bg)",
                        color: PALETTE.text,
                      }}
                    >
                      {dueCount} Remaining
                    </span>
                    {missedCount > 0 && (
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          padding: "4px 10px",
                          borderRadius: 999,
                          background: PALETTE.missed.background,
                          color: PALETTE.missed.text,
                        }}
                      >
                        {missedCount} Missed
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <PatientQrModal
          isOpen={isQrModalOpen}
          profile={profile}
          onDismiss={() => setIsQrModalOpen(false)}
        />

        <QrScannerModal
          isOpen={isScannerOpen}
          onScan={(code) => {
            setIsScannerOpen(false);
            setPairingInput(code);
            void linkByRawCode(code, nicknameInput);
          }}
          onDismiss={() => setIsScannerOpen(false)}
        />

        <PatientDetailModal
          patient={selectedPatient}
          onDismiss={() => setSelectedPatientId(null)}
          onNicknameChange={handleNicknameChange}
          onUnlink={handleUnlinkPatient}
          onRemoteMedicineSent={handleRemoteMedicineSent}
        />

        <IonModal isOpen={isLinkModalOpen} onDidDismiss={() => setIsLinkModalOpen(false)}>
          <IonHeader>
            <IonToolbar>
              <IonTitle>Add Patient Account</IonTitle>
              <IonButton slot="end" fill="clear" onClick={() => setIsLinkModalOpen(false)}>
                <IonIcon icon={closeOutline} slot="icon-only" />
              </IonButton>
            </IonToolbar>
          </IonHeader>
          <IonContent>
            <div style={{ padding: 20 }}>
              <IonButton
                expand="block"
                color="secondary"
                style={{ minHeight: 48, marginBottom: 16 }}
                onClick={() => setIsScannerOpen(true)}
              >
                <IonIcon slot="start" icon={cameraOutline} />
                Scan Patient QR Code
              </IonButton>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  margin: "12px 0 16px",
                  color: PALETTE.sectionLabel,
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                <div style={{ flex: 1, borderTop: "1px solid var(--app-border)" }} />
                <span>OR ENTER CODE MANUALLY</span>
                <div style={{ flex: 1, borderTop: "1px solid var(--app-border)" }} />
              </div>

              {linkError && (
                <p
                  style={{
                    color: "var(--ion-color-danger, #b42318)",
                    fontWeight: 600,
                    fontSize: 14,
                    margin: "0 0 12px",
                  }}
                >
                  {linkError}
                </p>
              )}

              <IonItem
                style={{
                  "--background": "var(--app-chip-bg)",
                  "--border-radius": "12px",
                  marginBottom: 12,
                }}
              >
                <IonLabel position="stacked" style={{ fontWeight: 700 }}>
                  CARE PAIRING CODE
                </IonLabel>
                <IonInput
                  value={pairingInput}
                  onIonInput={(e) => setPairingInput(e.detail.value ?? "")}
                  placeholder="e.g. CARE-839201"
                  style={{ fontSize: 18, fontWeight: 700, letterSpacing: 1 }}
                />
              </IonItem>

              <IonItem
                style={{
                  "--background": "var(--app-chip-bg)",
                  "--border-radius": "12px",
                  marginBottom: 20,
                }}
              >
                <IonLabel position="stacked" style={{ fontWeight: 700 }}>
                  NICKNAME (OPTIONAL)
                </IonLabel>
                <IonInput
                  value={nicknameInput}
                  onIonInput={(e) => setNicknameInput(e.detail.value ?? "")}
                  placeholder="e.g. Mom, Dad, Grandpa"
                />
              </IonItem>

              <IonButton
                expand="block"
                disabled={isLinking}
                style={{ minHeight: 46 }}
                onClick={() => void linkByRawCode(pairingInput, nicknameInput)}
              >
                <IonIcon slot="start" icon={personAddOutline} />
                {isLinking ? "Connecting..." : "Connect Patient Account"}
              </IonButton>
            </div>
          </IonContent>
        </IonModal>

        <IonAlert
          isOpen={isEditNameOpen}
          onDidDismiss={() => setIsEditNameOpen(false)}
          header="Your Display Name"
          message="This name is shown to your caretakers and patients."
          inputs={[
            {
              name: "name",
              type: "text",
              value: profile.name,
              placeholder: "e.g. Dr. Hasan or Sarah",
            },
          ]}
          buttons={[
            { text: "Cancel", role: "cancel" },
            {
              text: "Save",
              handler: (data: { name?: string }) => {
                if (data?.name) handleSaveMyName(data.name);
              },
            },
          ]}
        />
      </IonContent>
    </IonPage>
  );
}
