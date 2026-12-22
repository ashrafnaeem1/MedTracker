import {
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonModal,
  IonPage,
  IonSearchbar,
  IonSegment,
  IonSegmentButton,
  IonTitle,
  IonToolbar,
  useIonToast,
  useIonViewWillEnter,
} from "@ionic/react";
import {
  alertCircleOutline,
  cameraOutline,
  checkmarkCircleOutline,
  chevronForwardOutline,
  closeOutline,
  createOutline,
  heartOutline,
  personAddOutline,
  personCircleOutline,
  qrCodeOutline,
  searchOutline,
  shieldCheckmarkOutline,
} from "ionicons/icons";
import { useEffect, useMemo, useState } from "react";
import {
  calculateBirthYearFromAgeOrYear,
  getDisplayAge,
  getPatientDisplayName,
  interpretAgeOrYearInput,
  linkedPatientDoseLogs,
  parsePairingPayload,
  type CaretakerProfile,
  type LinkedPatient,
  type PatientProfile,
  type UserRole,
} from "../../domain/caretaker";
import { toIsoDate } from "../../domain/date";
import { buildDaySlots } from "../../domain/daySchedule";
import type { Medicine } from "../../domain/medicine";
import { formatStock, getStockLevel } from "../../domain/stock";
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

  const [role, setRoleState] = useState<UserRole>(() => caretakerRepository.getRole());
  const [isRolePromptOpen, setIsRolePromptOpen] = useState(
    () => !caretakerRepository.hasChosenRole(),
  );

  const [patientQuery, setPatientQuery] = useState("");
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isEditNameOpen, setIsEditNameOpen] = useState(false);

  const [editNameInput, setEditNameInput] = useState("");
  const [editAgeInput, setEditAgeInput] = useState("");

  const [pairingInput, setPairingInput] = useState("");
  const [nicknameInput, setNicknameInput] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [isLinking, setIsLinking] = useState(false);
  const [myCaretakers, setMyCaretakers] = useState<LinkedCaretakerInfo[]>([]);

  const editInterpretation = interpretAgeOrYearInput(editAgeInput);

  const filteredPatients = useMemo(() => {
    if (!patientQuery.trim()) return linkedPatients;
    const q = patientQuery.toLowerCase().trim();
    return linkedPatients.filter((p) => {
      const displayName = getPatientDisplayName(p).toLowerCase();
      const fullName = p.patientName.toLowerCase();
      const nick = (p.nickname || "").toLowerCase();
      const code = p.pairingCode.toLowerCase();
      return (
        displayName.includes(q) ||
        fullName.includes(q) ||
        nick.includes(q) ||
        code.includes(q)
      );
    });
  }, [linkedPatients, patientQuery]);

  useEffect(() => {
    const currentProfile = caretakerRepository.getPatientProfile();
    const unsub = subscribeToMyCaretakers(currentProfile.id, setMyCaretakers);
    return () => {
      unsub?.();
    };
  }, []);

  useIonViewWillEnter(() => {
    const p = caretakerRepository.getPatientProfile();
    setProfile(p);
    setCaretakerProfile(caretakerRepository.getCaretakerProfile());
    setLinkedPatients(caretakerRepository.getLinkedPatients());
    setRoleState(caretakerRepository.getRole());
    setEditNameInput(p.name);
    setEditAgeInput(p.birthYear ? String(new Date().getFullYear() - p.birthYear) : "");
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

  function handleSaveMyProfile(newName: string, ageOrYearStr?: string) {
    const cleaned = newName.trim();
    if (!cleaned) return;

    const birthYear = ageOrYearStr?.trim()
      ? calculateBirthYearFromAgeOrYear(ageOrYearStr) ?? profile.birthYear
      : profile.birthYear;

    const updatedPatient: PatientProfile = { ...profile, name: cleaned, birthYear };
    const updatedCaretaker: CaretakerProfile = { ...caretakerProfile, name: cleaned, birthYear };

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
      message: `Updated profile for "${cleaned}"`,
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
  const displayAge = getDisplayAge(profile.birthYear);

  const hasAnyLowStock = linkedPatients.some((p) =>
    (p.medicines || []).some((m) => m.stock && getStockLevel(m.stock) !== "ok"),
  );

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

        <IonToolbar>
          <IonSegment
            value={role}
            onIonChange={(e) => {
              const newRole = (e.detail.value as UserRole) || "patient";
              caretakerRepository.setRole(newRole);
              setRoleState(newRole);
            }}
          >
            <IonSegmentButton value="patient">
              <IonLabel style={{ fontWeight: 700 }}>Patient Mode</IonLabel>
            </IonSegmentButton>
            <IonSegmentButton value="caretaker">
              <IonLabel style={{ fontWeight: 700 }}>Caretaker Mode</IonLabel>
            </IonSegmentButton>
          </IonSegment>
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
                      {displayAge ? ` · Age ${displayAge}` : ""}
                    </h3>
                    <IonButton
                      size="small"
                      fill="clear"
                      style={{ "--padding-start": "4px", "--padding-end": "4px", margin: 0 }}
                      onClick={() => {
                        setEditNameInput(profile.name);
                        setEditAgeInput(
                          profile.birthYear
                            ? String(new Date().getFullYear() - profile.birthYear)
                            : "",
                        );
                        setIsEditNameOpen(true);
                      }}
                      title="Edit my profile"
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

          {/* Role-Specific Mode Content */}
          {role === "patient" ? (
            /* PATIENT MODE: Show caretaker list watching over this patient */
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                <IonIcon
                  icon={shieldCheckmarkOutline}
                  style={{ fontSize: 22, color: PALETTE.taken.text, flexShrink: 0 }}
                />
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: PALETTE.text }}>
                  Caretakers Watching Over You ({myCaretakers.length})
                </h2>
              </div>

              {myCaretakers.length === 0 ? (
                <div className="mt-empty" style={{ margin: "24px 0" }}>
                  <IonIcon
                    icon={heartOutline}
                    aria-hidden="true"
                    style={{ fontSize: 48, color: PALETTE.mutedText }}
                  />
                  <p style={{ margin: "12px 0 16px", fontSize: 14, color: PALETTE.mutedText }}>
                    No caretakers linked yet. Tap "Share QR" above so a family member or caretaker can scan your code.
                  </p>
                  <IonButton onClick={() => setIsQrModalOpen(true)}>
                    <IonIcon slot="start" icon={qrCodeOutline} />
                    Show My Pairing QR
                  </IonButton>
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {myCaretakers.map((ct) => (
                    <div
                      key={ct.caretakerId}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        padding: "12px 16px",
                        borderRadius: 16,
                        background: PALETTE.surface,
                        border: "1px solid var(--app-border)",
                      }}
                    >
                      <div
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: 20,
                          background: PALETTE.taken.background,
                          color: PALETTE.taken.text,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 14,
                          fontWeight: 800,
                          flexShrink: 0,
                        }}
                      >
                        {getInitials(ct.caretakerName)}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: 16,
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
                          Connected caretaker
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* CARETAKER MODE: Show Monitored Patients List */
            <div>
              {/* Instant Low-Stock Summary Banner for Caretakers */}
              {hasAnyLowStock && (
                <div
                  style={{
                    padding: "12px 16px",
                    borderRadius: 16,
                    background: "rgba(245, 158, 11, 0.14)",
                    border: "1px solid rgba(245, 158, 11, 0.45)",
                    marginBottom: 16,
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                  }}
                >
                  <IonIcon
                    icon={alertCircleOutline}
                    style={{ fontSize: 24, color: "#b45309", flexShrink: 0 }}
                  />
                  <div style={{ fontSize: 13, color: PALETTE.text }}>
                    <strong style={{ color: "#b45309" }}>Low Stock Alert:</strong> One or more
                    monitored patients need medication refills soon. Tap patient card to view or send
                    refill.
                  </div>
                </div>
              )}

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  margin: "8px 0 12px",
                }}
              >
                <h2 style={{ margin: 0, fontSize: 19, fontWeight: 700, color: PALETTE.text }}>
                  Monitored Patients ({filteredPatients.length})
                </h2>
                <IonButton size="small" color="primary" onClick={() => setIsLinkModalOpen(true)}>
                  <IonIcon slot="start" icon={personAddOutline} />
                  Add Patient
                </IonButton>
              </div>

              {linkedPatients.length > 0 && (
                <IonSearchbar
                  value={patientQuery}
                  onIonInput={(e) => setPatientQuery(e.detail.value ?? "")}
                  placeholder="Search patients by name, nickname, or code..."
                  debounce={150}
                  style={{ padding: 0, marginBottom: 12 }}
                />
              )}

              {linkedPatients.length === 0 ? (
                <div className="mt-empty" style={{ margin: "24px 0" }}>
                  <IonIcon
                    icon={heartOutline}
                    aria-hidden="true"
                    style={{ fontSize: 52, color: PALETTE.mutedText }}
                  />
                  <h3 className="mt-name" style={{ margin: "12px 0 6px", color: PALETTE.text }}>
                    No patient accounts yet
                  </h3>
                  <p
                    style={{
                      margin: "0 0 16px",
                      fontSize: 14,
                      color: PALETTE.mutedText,
                      maxWidth: 290,
                    }}
                  >
                    Scan a patient's QR code or enter their Care Code to monitor their schedule and live adherence.
                  </p>
                  <IonButton onClick={() => setIsScannerOpen(true)}>
                    <IonIcon slot="start" icon={cameraOutline} />
                    Scan Patient QR
                  </IonButton>
                </div>
              ) : filteredPatients.length === 0 ? (
                <div className="mt-empty" style={{ margin: "24px 0" }}>
                  <IonIcon
                    icon={searchOutline}
                    aria-hidden="true"
                    style={{ fontSize: 48, color: PALETTE.mutedText }}
                  />
                  <h3 className="mt-name" style={{ margin: "12px 0 6px", color: PALETTE.text }}>
                    No matching patients
                  </h3>
                  <p style={{ margin: "0 0 12px", fontSize: 14, color: PALETTE.mutedText }}>
                    No patient accounts matched "{patientQuery}"
                  </p>
                  <IonButton fill="outline" size="small" onClick={() => setPatientQuery("")}>
                    Clear search
                  </IonButton>
                </div>
              ) : (
                filteredPatients.map((patient) => {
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
                  const lowStockMeds = (patient.medicines || []).filter(
                    (m) => m.stock && getStockLevel(m.stock) !== "ok",
                  );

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
                        border:
                          lowStockMeds.length > 0
                            ? "1.5px solid rgba(245, 158, 11, 0.5)"
                            : "1px solid var(--app-border)",
                        boxShadow:
                          lowStockMeds.length > 0
                            ? "0 4px 16px rgba(245, 158, 11, 0.15)"
                            : "0 4px 14px rgba(0,0,0,0.05)",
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
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 12,
                            minWidth: 0,
                          }}
                        >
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
                            <p
                              style={{
                                margin: "2px 0 0",
                                fontSize: 12,
                                color: PALETTE.mutedText,
                              }}
                            >
                              {(patient.medicines || []).length} medicine(s) · {patient.pairingCode}
                            </p>
                          </div>
                        </div>
                        <IonIcon
                          icon={chevronForwardOutline}
                          style={{ fontSize: 20, color: PALETTE.mutedText }}
                        />
                      </div>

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
                        {lowStockMeds.map((m) => {
                          const level = m.stock ? getStockLevel(m.stock) : "ok";
                          const labelText =
                            level === "empty"
                              ? `🚨 Out of stock: ${m.name}`
                              : `⚠️ Low: ${m.name} (${formatStock(m.stock!.remaining, m.type)})`;
                          return (
                            <span
                              key={m.id}
                              style={{
                                fontSize: 12,
                                fontWeight: 700,
                                padding: "4px 10px",
                                borderRadius: 999,
                                background:
                                  level === "empty"
                                    ? PALETTE.missed.background
                                    : "rgba(245, 158, 11, 0.16)",
                                color: level === "empty" ? PALETTE.missed.text : "#b45309",
                                border:
                                  level === "empty"
                                    ? `1px solid ${PALETTE.missed.border}`
                                    : "1px solid rgba(245, 158, 11, 0.45)",
                              }}
                            >
                              {labelText}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Role First-Time Selection Modal */}
        <IonModal isOpen={isRolePromptOpen} backdropDismiss={false}>
          <IonHeader>
            <IonToolbar>
              <IonTitle>Choose Your Role 💙</IonTitle>
            </IonToolbar>
          </IonHeader>
          <IonContent>
            <div style={{ padding: 24, textAlign: "center" }}>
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
                  margin: "0 auto 16px",
                }}
              >
                <IonIcon icon={heartOutline} style={{ fontSize: 32 }} />
              </div>
              <h2 style={{ fontSize: 22, fontWeight: 700, margin: "0 0 8px" }}>
                How will you use MedTracker?
              </h2>
              <p style={{ fontSize: 14, color: PALETTE.mutedText, margin: "0 0 24px" }}>
                Choose your primary role. You can switch modes anytime.
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <IonButton
                  expand="block"
                  style={{ minHeight: 56, fontWeight: 700, fontSize: 16 }}
                  onClick={() => {
                    caretakerRepository.setRole("patient");
                    setRoleState("patient");
                    setIsRolePromptOpen(false);
                  }}
                >
                  <IonIcon slot="start" icon={personCircleOutline} />
                  I am a Patient (I take medications)
                </IonButton>

                <IonButton
                  expand="block"
                  fill="outline"
                  style={{ minHeight: 56, fontWeight: 700, fontSize: 16 }}
                  onClick={() => {
                    caretakerRepository.setRole("caretaker");
                    setRoleState("caretaker");
                    setIsRolePromptOpen(false);
                  }}
                >
                  <IonIcon slot="start" icon={personAddOutline} />
                  I am a Caretaker (I monitor family)
                </IonButton>
              </div>
            </div>
          </IonContent>
        </IonModal>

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

        {/* Profile Edit Modal */}
        <IonModal isOpen={isEditNameOpen} onDidDismiss={() => setIsEditNameOpen(false)}>
          <IonHeader>
            <IonToolbar>
              <IonTitle>Edit Profile</IonTitle>
              <IonButton slot="end" fill="clear" onClick={() => setIsEditNameOpen(false)}>
                <IonIcon icon={closeOutline} slot="icon-only" />
              </IonButton>
            </IonToolbar>
          </IonHeader>
          <IonContent>
            <div style={{ padding: 20 }}>
              <IonItem
                style={{
                  "--background": "var(--app-chip-bg)",
                  "--border-radius": "12px",
                  marginBottom: 16,
                }}
              >
                <IonLabel position="stacked" style={{ fontWeight: 700 }}>
                  DISPLAY NAME
                </IonLabel>
                <IonInput
                  value={editNameInput}
                  onIonInput={(e) => setEditNameInput(e.detail.value ?? "")}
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
                  AGE OR BIRTH YEAR
                </IonLabel>
                <IonInput
                  value={editAgeInput}
                  onIonInput={(e) => setEditAgeInput(e.detail.value ?? "")}
                  placeholder="e.g. 65 or 1961"
                  style={{ fontSize: 16, fontWeight: 600 }}
                />
              </IonItem>

              {editInterpretation.valid ? (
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
                  App sees: {editInterpretation.label}
                </div>
              ) : editInterpretation.error ? (
                <p
                  style={{
                    fontSize: 12,
                    color: "var(--ion-color-danger, #b42318)",
                    margin: "6px 0 20px 4px",
                    fontWeight: 600,
                  }}
                >
                  ⚠️ {editInterpretation.error}
                </p>
              ) : (
                <p style={{ fontSize: 12, color: PALETTE.mutedText, margin: "6px 0 24px 4px" }}>
                  Enter current Age (e.g. 65) or Birth Year (e.g. 1961). We store only birth year.
                </p>
              )}

              <IonButton
                expand="block"
                style={{ minHeight: 46, fontWeight: 700 }}
                onClick={() => {
                  handleSaveMyProfile(editNameInput, editAgeInput);
                  setIsEditNameOpen(false);
                }}
              >
                Save Profile Changes
              </IonButton>
            </div>
          </IonContent>
        </IonModal>
      </IonContent>
    </IonPage>
  );
}
