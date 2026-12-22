import {
  IonAlert,
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonModal,
  IonNote,
  IonSegment,
  IonSegmentButton,
  IonTitle,
  IonToolbar,
  useIonToast,
} from "@ionic/react";
import {
  addOutline,
  alertCircleOutline,
  checkmarkCircleOutline,
  closeCircleOutline,
  closeOutline,
  createOutline,
  downloadOutline,
  medkitOutline,
  timeOutline,
  trashOutline,
} from "ionicons/icons";
import { useMemo, useState } from "react";
import { exportPatientHistoryAsCsv } from "../../domain/csv";
import {
  getPatientDisplayName,
  linkedPatientDoseLogs,
  type LinkedPatient,
} from "../../domain/caretaker";
import { toIsoDate } from "../../domain/date";
import { buildDaySlots } from "../../domain/daySchedule";
import { doseLabel } from "../../domain/doseLabel";
import { formatDose, hasQuantity } from "../../domain/doseUnits";
import { createMedicine, type Medicine, type MedicineDraft } from "../../domain/medicine";
import { describeRepeat } from "../../domain/repeat";
import {
  adjustMedicineStock,
  estimatedDaysRemaining,
  formatStock,
  getStockLevel,
  stockUnitLabel,
} from "../../domain/stock";
import { formatInstant, formatTime } from "../../domain/time";
import { pushRemoteMedicineToPatient } from "../../shared/firebaseSync";
import { downloadNativeFile } from "../../shared/nativeAlarm";
import { isNative } from "../../shared/nativeReminders";
import { playSound } from "../../shared/sound";
import { useNow } from "../../shared/useNow";
import { caretakerRepository } from "../../storage/caretakerRepository";
import MedicineWizard from "../medicines/wizard/MedicineWizard";
import { PALETTE } from "../today/palette";

interface PatientDetailModalProps {
  patient: LinkedPatient | null;
  onDismiss: () => void;
  onNicknameChange: (patientId: string, nickname: string) => void;
  onUnlink: (patientId: string) => void;
  onRemoteMedicineSent: (patientId: string, medicine: ReturnType<typeof createMedicine>) => void;
}

type DetailTab = "today" | "medicines" | "history";

export default function PatientDetailModal({
  patient,
  onDismiss,
  onNicknameChange,
  onUnlink,
  onRemoteMedicineSent,
}: PatientDetailModalProps) {
  const [presentToast] = useIonToast();
  const clock = useNow();
  const [activeTab, setActiveTab] = useState<DetailTab>("today");
  const [isAddMedOpen, setIsAddMedOpen] = useState(false);
  const [isRenameOpen, setIsRenameOpen] = useState(false);
  const [isUnlinkOpen, setIsUnlinkOpen] = useState(false);
  const [refillingMed, setRefillingMed] = useState<Medicine | null>(null);

  const logs = useMemo(() => (patient ? linkedPatientDoseLogs(patient) : []), [patient]);
  const todayIso = toIsoDate(clock.now);

  const todaySlots = useMemo(() => {
    if (!patient) return [];
    return buildDaySlots(patient.medicines || [], logs, todayIso, clock.now);
  }, [patient, logs, todayIso, clock.now]);

  const sortedHistory = useMemo(() => {
    return [...logs].sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        b.time.localeCompare(a.time) ||
        b.loggedAt.localeCompare(a.loggedAt),
    );
  }, [logs]);

  const lowStockMeds = useMemo(
    () => (patient?.medicines || []).filter((m) => m.stock && getStockLevel(m.stock) !== "ok"),
    [patient],
  );

  if (!patient) {
    return <IonModal isOpen={false} onDidDismiss={onDismiss} />;
  }

  const displayName = getPatientDisplayName(patient);

  async function handleDownloadCsv() {
    if (!patient) return;
    const csv = exportPatientHistoryAsCsv(patient, clock.now);
    const safeName = displayName.toLowerCase().replace(/[^a-z0-9]+/g, "_");
    const fileName = `medtracker_${safeName}_${todayIso.replace(/-/g, "")}.csv`;

    if (isNative()) {
      try {
        const ok = await downloadNativeFile(fileName, csv, "text/csv");
        if (ok) {
          playSound("save");
          void presentToast({
            message: `Saved ${fileName} to Downloads folder`,
            duration: 3500,
            position: "top",
            cssClass: "app-toast",
          });
          return;
        }
      } catch (e) {
        console.warn("Native CSV download failed, trying web fallback:", e);
      }
    }

    try {
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      playSound("save");
      void presentToast({
        message: `Downloaded ${fileName}`,
        duration: 3000,
        position: "top",
        cssClass: "app-toast",
      });
    } catch (e) {
      console.warn("CSV download failed:", e);
      void presentToast({
        message: "Could not download CSV on this device.",
        duration: 3000,
        position: "top",
        cssClass: "app-toast",
      });
    }
  }

  async function handleAddRemoteMedicine(draft: MedicineDraft) {
    if (!patient) return;
    const medicine = createMedicine(draft);
    const caretaker = caretakerRepository.getCaretakerProfile();
    const ok = await pushRemoteMedicineToPatient(patient.patientId, medicine, caretaker);
    setIsAddMedOpen(false);
    if (ok) {
      onRemoteMedicineSent(patient.patientId, medicine);
      playSound("save");
      void presentToast({
        message: `Sent ${medicine.name} to ${displayName}'s schedule!`,
        duration: 3500,
        position: "top",
        cssClass: "app-toast",
      });
    } else {
      void presentToast({
        message: "Cloud sync is offline. Could not send medicine.",
        duration: 3500,
        position: "top",
        cssClass: "app-toast",
      });
    }
  }

  return (
    <IonModal isOpen={Boolean(patient)} onDidDismiss={onDismiss}>
      <IonHeader>
        <IonToolbar>
          <IonTitle>{displayName}</IonTitle>
          <IonButton slot="end" fill="clear" onClick={() => setIsRenameOpen(true)} title="Nickname">
            <IonIcon icon={createOutline} slot="icon-only" />
          </IonButton>
          <IonButton slot="end" fill="clear" onClick={handleDownloadCsv} title="Download CSV">
            <IonIcon icon={downloadOutline} slot="icon-only" />
          </IonButton>
          <IonButton
            slot="end"
            fill="clear"
            color="danger"
            onClick={() => setIsUnlinkOpen(true)}
            title="Unlink"
          >
            <IonIcon icon={trashOutline} slot="icon-only" />
          </IonButton>
          <IonButton slot="end" fill="clear" onClick={onDismiss} title="Close">
            <IonIcon icon={closeOutline} slot="icon-only" />
          </IonButton>
        </IonToolbar>
        <IonToolbar>
          <IonSegment
            value={activeTab}
            onIonChange={(e) => setActiveTab((e.detail.value as DetailTab) || "today")}
          >
            <IonSegmentButton value="today">
              <IonLabel>Today ({todaySlots.length})</IonLabel>
            </IonSegmentButton>
            <IonSegmentButton value="medicines">
              <IonLabel>Medicines ({patient.medicines?.length || 0})</IonLabel>
            </IonSegmentButton>
            <IonSegmentButton value="history">
              <IonLabel>History ({sortedHistory.length})</IonLabel>
            </IonSegmentButton>
          </IonSegment>
        </IonToolbar>
      </IonHeader>

      <IonContent>
        <div style={{ padding: 16 }}>
          <div
            style={{
              padding: "10px 14px",
              borderRadius: 12,
              background: "var(--app-chip-bg)",
              border: "1px solid var(--app-border)",
              marginBottom: 16,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            <span style={{ fontSize: 13, color: PALETTE.mutedText }}>
              Account: <strong>{patient.patientName}</strong> · Code: <strong>{patient.pairingCode}</strong>
            </span>
            {patient.lastSyncedAt && (
              <span style={{ fontSize: 12, color: PALETTE.mutedText }}>
                Synced {formatInstant(patient.lastSyncedAt)}
              </span>
            )}
          </div>

          {lowStockMeds.length > 0 && (
            <div
              style={{
                padding: "12px 14px",
                borderRadius: 14,
                background: "rgba(245, 158, 11, 0.14)",
                border: "1px solid rgba(245, 158, 11, 0.45)",
                marginBottom: 16,
                display: "flex",
                alignItems: "center",
                gap: 10,
              }}
            >
              <IonIcon icon={alertCircleOutline} style={{ fontSize: 22, color: "#b45309", flexShrink: 0 }} />
              <div style={{ fontSize: 13, color: PALETTE.text, flex: 1 }}>
                <strong>{displayName}</strong> has {lowStockMeds.length} medicine(s) running low or out of stock:{" "}
                {lowStockMeds.map((m) => m.name).join(", ")}. Tap <strong>+ Refill</strong> to send stock.
              </div>
            </div>
          )}

          {activeTab === "today" && (
            <>
              {todaySlots.length === 0 ? (
                <div className="mt-empty" style={{ margin: "32px 0" }}>
                  <IonIcon icon={timeOutline} style={{ fontSize: 48, color: PALETTE.mutedText }} />
                  <h3 style={{ margin: "12px 0 6px", color: PALETTE.text }}>No doses scheduled today</h3>
                  <p style={{ margin: 0, fontSize: 14, color: PALETTE.mutedText }}>
                    Add a medicine in the Medicines tab to build {displayName}'s schedule.
                  </p>
                </div>
              ) : (
                <IonList lines="none" style={{ background: "transparent", padding: 0 }}>
                  {todaySlots.map((slot) => {
                    const isTaken = slot.status === "taken";
                    const isMissed = slot.status === "missed";
                    const badgeBg = isTaken
                      ? PALETTE.taken.background
                      : isMissed
                        ? PALETTE.missed.background
                        : "var(--app-chip-bg)";
                    const badgeFg = isTaken
                      ? PALETTE.taken.text
                      : isMissed
                        ? PALETTE.missed.text
                        : PALETTE.mutedText;
                    const statusText =
                      slot.status === "taken"
                        ? "Taken"
                        : slot.status === "missed"
                          ? "Missed"
                          : slot.status === "upcoming"
                            ? "Upcoming"
                            : "Due now";

                    return (
                      <IonItem
                        key={slot.key}
                        style={{
                          "--background": PALETTE.surface,
                          "--border-radius": "14px",
                          border: "1px solid var(--app-border)",
                          marginBottom: 10,
                        }}
                      >
                        <div
                          slot="start"
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: 18,
                            background: badgeBg,
                            color: badgeFg,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <IonIcon
                            icon={
                              isTaken
                                ? checkmarkCircleOutline
                                : isMissed
                                  ? closeCircleOutline
                                  : timeOutline
                            }
                            style={{ fontSize: 20 }}
                          />
                        </div>
                        <IonLabel>
                          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: PALETTE.text }}>
                            {slot.medicine.name}
                          </h3>
                          <p style={{ margin: "2px 0 0", fontSize: 13, color: PALETTE.mutedText }}>
                            {formatTime(slot.ref.time)}
                            {hasQuantity(slot.medicine.type) &&
                              ` · ${formatDose(slot.dose.amount, slot.medicine.type)}`}
                            {slot.label ? ` · ${slot.label}` : ""}
                          </p>
                          {slot.medicine.stock && (() => {
                            const level = getStockLevel(slot.medicine.stock);
                            return (
                              <p
                                style={{
                                  margin: "3px 0 0",
                                  fontSize: 12,
                                  fontWeight: 600,
                                  color:
                                    level === "empty"
                                      ? PALETTE.missed.text
                                      : level === "low"
                                        ? "#b45309"
                                        : PALETTE.mutedText,
                                }}
                              >
                                {level === "empty"
                                  ? "Out of stock"
                                  : `Stock: ${formatStock(slot.medicine.stock.remaining, slot.medicine.type)} left`}
                              </p>
                            );
                          })()}
                        </IonLabel>
                        <span
                          slot="end"
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            padding: "4px 10px",
                            borderRadius: 999,
                            background: badgeBg,
                            color: badgeFg,
                          }}
                        >
                          {statusText}
                        </span>
                      </IonItem>
                    );
                  })}
                </IonList>
              )}
            </>
          )}

          {activeTab === "medicines" && (
            <>
              <div style={{ marginBottom: 16 }}>
                <IonButton expand="block" onClick={() => setIsAddMedOpen(true)}>
                  <IonIcon slot="start" icon={addOutline} />
                  Add Medicine for {displayName}
                </IonButton>
              </div>

              {(patient.medicines || []).length === 0 ? (
                <div className="mt-empty" style={{ margin: "32px 0" }}>
                  <IonIcon icon={medkitOutline} style={{ fontSize: 48, color: PALETTE.mutedText }} />
                  <h3 style={{ margin: "12px 0 6px", color: PALETTE.text }}>No medicines yet</h3>
                  <p style={{ margin: 0, fontSize: 14, color: PALETTE.mutedText }}>
                    Tap "Add Medicine" above to remotely add one to {displayName}'s device.
                  </p>
                </div>
              ) : (
                <IonList lines="none" style={{ background: "transparent", padding: 0 }}>
                  {patient.medicines.map((med) => (
                    <IonItem
                      key={med.id}
                      style={{
                        "--background": PALETTE.surface,
                        "--border-radius": "14px",
                        border: "1px solid var(--app-border)",
                        marginBottom: 10,
                      }}
                    >
                      <IonLabel style={{ margin: "10px 0" }}>
                        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: PALETTE.text }}>
                          {med.name}
                        </h3>
                        {med.formula && (
                          <IonNote style={{ display: "block", fontSize: 13 }}>{med.formula}</IonNote>
                        )}
                        <IonNote style={{ display: "block", fontSize: 13, marginTop: 2 }}>
                          {med.type} · {describeRepeat(med.repeat)}
                        </IonNote>
                        {med.doses.map((dose, idx) => (
                          <IonNote key={dose.time} style={{ display: "block", fontSize: 12 }}>
                            {doseLabel(dose, idx + 1)} · {formatTime(dose.time)}
                            {hasQuantity(med.type) && ` · ${formatDose(dose.amount, med.type)}`}
                          </IonNote>
                        ))}
                        {med.stock && (() => {
                          const level = getStockLevel(med.stock);
                          const daysLeft = estimatedDaysRemaining(med);
                          return (
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                                marginTop: 6,
                                flexWrap: "wrap",
                              }}
                            >
                              <span
                                style={{
                                  fontSize: 12,
                                  fontWeight: 700,
                                  padding: "2px 8px",
                                  borderRadius: 999,
                                  background:
                                    level === "empty"
                                      ? PALETTE.missed.background
                                      : level === "low"
                                        ? "rgba(245, 158, 11, 0.16)"
                                        : PALETTE.taken.background,
                                  color:
                                    level === "empty"
                                      ? PALETTE.missed.text
                                      : level === "low"
                                        ? "#b45309"
                                        : PALETTE.taken.text,
                                }}
                              >
                                {level === "empty"
                                  ? "Out of stock"
                                  : `Stock: ${formatStock(med.stock.remaining, med.type)}`}
                                {daysLeft !== null && level !== "empty" ? ` (~${daysLeft}d)` : ""}
                              </span>
                              <IonButton
                                size="small"
                                fill="outline"
                                onClick={() => setRefillingMed(med)}
                                style={{ height: 26, fontSize: 12, margin: 0 }}
                              >
                                + Refill
                              </IonButton>
                            </div>
                          );
                        })()}
                      </IonLabel>
                    </IonItem>
                  ))}
                </IonList>
              )}
            </>
          )}

          {activeTab === "history" && (
            <>
              <div style={{ marginBottom: 16 }}>
                <IonButton expand="block" fill="outline" onClick={handleDownloadCsv}>
                  <IonIcon slot="start" icon={downloadOutline} />
                  Download {displayName}'s History (CSV)
                </IonButton>
              </div>

              {sortedHistory.length === 0 ? (
                <div className="mt-empty" style={{ margin: "32px 0" }}>
                  <IonIcon icon={timeOutline} style={{ fontSize: 48, color: PALETTE.mutedText }} />
                  <h3 style={{ margin: "12px 0 6px", color: PALETTE.text }}>No recorded history</h3>
                  <p style={{ margin: 0, fontSize: 14, color: PALETTE.mutedText }}>
                    Doses marked taken or missed will appear here.
                  </p>
                </div>
              ) : (
                <IonList lines="none" style={{ background: "transparent", padding: 0 }}>
                  {sortedHistory.slice(0, 100).map((log) => {
                    const isTaken = log.status === "taken";
                    return (
                      <IonItem
                        key={log.id}
                        style={{
                          "--background": PALETTE.surface,
                          "--border-radius": "14px",
                          border: "1px solid var(--app-border)",
                          marginBottom: 8,
                        }}
                      >
                        <div
                          slot="start"
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 17,
                            background: isTaken ? PALETTE.taken.background : PALETTE.missed.background,
                            color: isTaken ? PALETTE.taken.text : PALETTE.missed.text,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <IonIcon
                            icon={isTaken ? checkmarkCircleOutline : closeCircleOutline}
                            style={{ fontSize: 18 }}
                          />
                        </div>
                        <IonLabel>
                          <h4 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: PALETTE.text }}>
                            {log.medicineName || "Medicine"}
                          </h4>
                          <p style={{ margin: "2px 0 0", fontSize: 12, color: PALETTE.mutedText }}>
                            {log.date} · {formatTime(log.time)} ·{" "}
                            {isTaken ? "Taken" : "Missed"} (logged {formatInstant(log.loggedAt)})
                          </p>
                        </IonLabel>
                      </IonItem>
                    );
                  })}
                </IonList>
              )}
            </>
          )}
        </div>
      </IonContent>

      <IonModal isOpen={isAddMedOpen} onDidDismiss={() => setIsAddMedOpen(false)}>
        <MedicineWizard
          existing={patient.medicines || []}
          onSubmit={(draft) => void handleAddRemoteMedicine(draft)}
          onCancel={() => setIsAddMedOpen(false)}
        />
      </IonModal>

      <IonAlert
        isOpen={isRenameOpen}
        onDidDismiss={() => setIsRenameOpen(false)}
        header="Set Patient Nickname"
        message={`Give ${patient.patientName} a clear nickname (e.g. Mom, Dad).`}
        inputs={[
          {
            name: "nickname",
            type: "text",
            value: patient.nickname || "",
            placeholder: patient.patientName || "Nickname",
          },
        ]}
        buttons={[
          { text: "Cancel", role: "cancel" },
          {
            text: "Save",
            handler: (data: { nickname?: string }) => {
              onNicknameChange(patient.patientId, (data?.nickname || "").trim());
            },
          },
        ]}
      />

      <IonAlert
        isOpen={isUnlinkOpen}
        onDidDismiss={() => setIsUnlinkOpen(false)}
        header={`Unlink ${displayName}?`}
        message="You will no longer receive live updates for this patient."
        buttons={[
          { text: "Cancel", role: "cancel" },
          {
            text: "Unlink",
            role: "destructive",
            handler: () => {
              onUnlink(patient.patientId);
              onDismiss();
            },
          },
        ]}
      />

      <IonAlert
        isOpen={refillingMed !== null}
        onDidDismiss={() => setRefillingMed(null)}
        header={refillingMed ? `Refill ${refillingMed.name}` : "Refill Stock"}
        message={
          refillingMed?.stock
            ? `Current stock: ${formatStock(refillingMed.stock.remaining, refillingMed.type)}. Enter amount to add remotely:`
            : undefined
        }
        inputs={[
          {
            name: "amount",
            type: "number",
            min: 1,
            placeholder: refillingMed
              ? `Amount in ${stockUnitLabel(refillingMed.type)}`
              : "Amount",
          },
        ]}
        buttons={[
          { text: "Cancel", role: "cancel" },
          {
            text: "Send Refill",
            handler: (data: { amount?: string }) => {
              const add = Number(data?.amount);
              if (refillingMed && !isNaN(add) && add > 0) {
                const updated = adjustMedicineStock(refillingMed, add, clock.now);
                const caretaker = caretakerRepository.getCaretakerProfile();
                void pushRemoteMedicineToPatient(patient.patientId, updated, caretaker).then(
                  (ok) => {
                    if (ok) {
                      onRemoteMedicineSent(patient.patientId, updated);
                      playSound("save");
                      void presentToast({
                        message: `Sent refill for ${updated.name} to ${displayName}!`,
                        duration: 3000,
                        position: "top",
                        cssClass: "app-toast",
                      });
                    } else {
                      void presentToast({
                        message: "Cloud sync is offline. Could not send refill.",
                        duration: 3000,
                        position: "top",
                        cssClass: "app-toast",
                      });
                    }
                  },
                );
              }
            },
          },
        ]}
      />
    </IonModal>
  );
}
