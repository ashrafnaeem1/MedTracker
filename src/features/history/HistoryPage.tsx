import {
  IonAlert,
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonModal,
  IonNote,
  IonPage,
  IonSearchbar,
  IonText,
  IonTitle,
  IonToolbar,
  useIonToast,
  useIonViewWillEnter,
} from "@ionic/react";
import {
  checkmarkCircleOutline,
  closeOutline,
  cloudUploadOutline,
  copyOutline,
  downloadOutline,
  folderOpenOutline,
  shareOutline,
  timeOutline,
  trashOutline,
} from "ionicons/icons";
import { useRef, useState } from "react";
import { toIsoDate } from "../../domain/date";
import { isDoseLate } from "../../domain/doseLog";
import { formatDose, hasQuantity } from "../../domain/doseUnits";
import {
  exportHistoryAsPlaintext,
  importHistoryFromPlaintext,
  type ResolvedHistoryItem,
} from "../../domain/history";
import { formatInstant, formatTime } from "../../domain/time";
import { appActions } from "../../shared/actions";
import { downloadNativeFile } from "../../shared/nativeAlarm";
import { isNative } from "../../shared/nativeReminders";
import { playSound } from "../../shared/sound";
import { useNow } from "../../shared/useNow";
import { doseLogRepository } from "../../storage/doseLogRepository";
import { medicineRepository } from "../../storage/medicineRepository";
import { PALETTE } from "../today/palette";
import { useHistory } from "./useHistory";

function HistoryRow({
  item,
  onDeleteClick,
}: {
  item: ResolvedHistoryItem;
  onDeleteClick: (item: ResolvedHistoryItem) => void;
}) {
  return (
    <IonItem
      style={{
        "--background": PALETTE.surface,
        "--border-radius": "16px",
        marginBottom: 8,
        border: "1px solid var(--app-border)",
      }}
    >
      <div
        slot="start"
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          background: item.isDeleted ? "var(--app-chip-bg)" : PALETTE.taken.background,
          color: item.isDeleted ? PALETTE.mutedText : PALETTE.taken.text,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <IonIcon icon={item.isDeleted ? timeOutline : checkmarkCircleOutline} style={{ fontSize: 22 }} />
      </div>

      <IonLabel style={{ margin: "10px 0" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <h3
            style={{
              margin: 0,
              fontSize: 17,
              fontWeight: 700,
              color: PALETTE.text,
            }}
          >
            {item.medicineName}
          </h3>
          {item.isDeleted && (
            <span
              style={{
                fontSize: 12,
                fontWeight: 600,
                padding: "2px 8px",
                borderRadius: 999,
                background: "var(--app-chip-bg)",
                color: PALETTE.mutedText,
                border: "1px solid var(--app-border)",
              }}
            >
              Deleted medicine
            </span>
          )}
        </div>

        {item.medicineFormula && (
          <p style={{ margin: "2px 0 0", fontSize: 13, color: PALETTE.mutedText }}>
            {item.medicineFormula}
          </p>
        )}

        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
          <span style={{ fontSize: 13, color: PALETTE.mutedText }}>{item.label}</span>
          {item.medicineType && hasQuantity(item.medicineType) && (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                padding: "1px 6px",
                borderRadius: 999,
                border: `1px solid ${PALETTE.quantityChip.border}`,
                background: PALETTE.quantityChip.background,
                color: PALETTE.quantityChip.text,
                fontSize: 12,
                fontWeight: 600,
                whiteSpace: "nowrap",
              }}
            >
              {formatDose(item.amount ?? 1, item.medicineType)}
            </span>
          )}
        </div>

        <IonNote style={{ display: "block", marginTop: 4, fontSize: 13, color: PALETTE.mutedText }}>
          Scheduled for {formatTime(item.time)} · Taken at {formatInstant(item.loggedAt)}
          {isDoseLate(item.date, item.time, item.loggedAt) ? " (logged late)" : ""}
        </IonNote>
      </IonLabel>

      <IonButton
        slot="end"
        fill="clear"
        color={item.isDeleted ? "danger" : "medium"}
        onClick={() => onDeleteClick(item)}
        title={
          item.isDeleted
            ? "Delete dose history record"
            : "Deletion not allowed for active medicines"
        }
      >
        <IonIcon slot="icon-only" icon={trashOutline} />
      </IonButton>
    </IonItem>
  );
}

export default function HistoryPage() {
  const clock = useNow();
  const { totalCount, todayCount, grouped, query, setQuery, undo, refresh } = useHistory(
    clock.now,
  );
  const [presentToast] = useIonToast();

  const [activeItem, setActiveItem] = useState<ResolvedHistoryItem | null>(null);
  const [isNotAllowedOpen, setIsNotAllowedOpen] = useState(false);
  const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);

  const [isExportOpen, setIsExportOpen] = useState(false);
  const [exportText, setExportText] = useState("");

  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useIonViewWillEnter(() => {
    clock.refresh();
    refresh();
  });

  function handleDeleteClick(item: ResolvedHistoryItem) {
    setActiveItem(item);
    if (!item.isDeleted) {
      setIsNotAllowedOpen(true);
    } else {
      setIsConfirmDeleteOpen(true);
    }
  }

  function handleConfirmDelete(item: ResolvedHistoryItem) {
    playSound("undo");
    const snapshot = {
      medicineName: item.medicineName,
      medicineFormula: item.medicineFormula,
      medicineType: item.medicineType,
      amount: item.amount,
      label: item.label,
    };
    undo(item.ref);
    presentToast({
      message: `Deleted history entry for ${item.medicineName}`,
      duration: 5000,
      position: "top",
      cssClass: "app-toast",
      buttons: [
        {
          text: "Undo",
          handler: () => {
            playSound("save");
            appActions.recordDose(item.ref, "taken", new Date(item.loggedAt), snapshot);
            refresh();
          },
        },
      ],
    });
  }

  function handleOpenExport() {
    const text = exportHistoryAsPlaintext(
      doseLogRepository.list(),
      medicineRepository.list(),
      clock.now,
    );
    setExportText(text);
    setIsExportOpen(true);
  }

  function handleCopyExport() {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      void navigator.clipboard.writeText(exportText);
    } else {
      const textarea = document.createElement("textarea");
      textarea.value = exportText;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      try {
        document.execCommand("copy");
      } catch (e) {
        console.warn("execCommand copy fallback failed:", e);
      }
      document.body.removeChild(textarea);
    }
    playSound("save");
    presentToast({
      message: "History plaintext copied to clipboard!",
      duration: 3000,
      position: "top",
      cssClass: "app-toast",
    });
  }

  async function handleDownloadExport() {
    const fileName = `medtracker_history_${toIsoDate(clock.now).replace(/-/g, "")}.txt`;

    if (isNative()) {
      try {
        const ok = await downloadNativeFile(fileName, exportText, "text/plain");
        if (ok) {
          playSound("save");
          presentToast({
            message: `Saved ${fileName} to Downloads folder`,
            duration: 4000,
            position: "top",
            cssClass: "app-toast",
          });
          return;
        }
      } catch (e) {
        console.warn("Native download failed, trying web blob fallback:", e);
      }
    }

    try {
      const blob = new Blob([exportText], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      playSound("save");
      presentToast({
        message: `Downloaded ${fileName}`,
        duration: 3000,
        position: "top",
        cssClass: "app-toast",
      });
      return;
    } catch (e) {
      console.warn("Blob download failed, copying to clipboard:", e);
    }

    handleCopyExport();
    presentToast({
      message: "File download unavailable. Plaintext history copied to clipboard!",
      duration: 5000,
      position: "top",
      cssClass: "app-toast",
    });
  }

  function handleOpenImport() {
    setImportText("");
    setImportError(null);
    setIsImportOpen(true);
  }

  function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportError(null);
    const reader = new FileReader();
    reader.onload = (evt) => {
      const content = evt.target?.result as string;
      if (!content) return;

      setImportText(content);
      const result = importHistoryFromPlaintext(content, medicineRepository.list(), clock.now);
      if (result.errors.length > 0) {
        setImportError(result.errors.join(" "));
        return;
      }
      if (result.importedCount > 0) {
        playSound("save");
        presentToast({
          message: `Successfully imported ${result.importedCount} record(s) from ${file.name}!`,
          duration: 4000,
          position: "top",
          cssClass: "app-toast",
        });
        refresh();
        setIsImportOpen(false);
      } else {
        setImportError(`No records found in ${file.name}. Expected format: YYYYMMDD{time: medicine name[*], ...}`);
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  function handlePerformImport() {
    setImportError(null);
    if (!importText.trim()) {
      setImportError("Please enter or upload plaintext history to import.");
      return;
    }

    const result = importHistoryFromPlaintext(importText, medicineRepository.list(), clock.now);
    if (result.errors.length > 0) {
      setImportError(result.errors.join(" "));
      return;
    }

    if (result.importedCount > 0) {
      playSound("save");
      presentToast({
        message: `Successfully imported ${result.importedCount} history record(s)!`,
        duration: 3500,
        position: "top",
        cssClass: "app-toast",
      });
      refresh();
      setIsImportOpen(false);
    } else {
      setImportError("No valid history records were found in the provided text.");
    }
  }

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Dose History</IonTitle>
          <IonButton slot="end" fill="clear" onClick={handleOpenExport} title="Export History">
            <IonIcon icon={shareOutline} slot="icon-only" />
          </IonButton>
          <IonButton slot="end" fill="clear" onClick={handleOpenImport} title="Import History">
            <IonIcon icon={cloudUploadOutline} slot="icon-only" />
          </IonButton>
        </IonToolbar>
        <IonToolbar>
          <IonSearchbar
            value={query}
            onIonInput={(e) => setQuery(e.detail.value ?? "")}
            placeholder="Search taken doses or medicines..."
            debounce={150}
          />
        </IonToolbar>
      </IonHeader>

      <IonContent style={{ "--padding-bottom": "80px" } as React.CSSProperties}>
        {grouped.length > 0 && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-around",
              padding: 16,
              margin: "12px 16px",
              borderRadius: 16,
              background: PALETTE.surface,
              border: "1px solid var(--app-border)",
              textAlign: "center",
            }}
          >
            <div>
              <div style={{ fontSize: 22, fontWeight: 700, color: PALETTE.text }}>
                {totalCount}
              </div>
              <div style={{ fontSize: 13, fontWeight: 600, color: PALETTE.mutedText }}>
                Total Taken
              </div>
            </div>
            <div
              style={{
                width: 1,
                height: 32,
                background: "var(--app-border)",
              }}
            />
            <div>
              <div style={{ fontSize: 22, fontWeight: 700, color: PALETTE.text }}>
                {todayCount}
              </div>
              <div style={{ fontSize: 13, fontWeight: 600, color: PALETTE.mutedText }}>
                Taken Today
              </div>
            </div>
          </div>
        )}

        {grouped.length === 0 ? (
          <div className="mt-empty">
            <IonIcon icon={timeOutline} aria-hidden="true" style={{ fontSize: 56, color: PALETTE.mutedText }} />
            <h2 className="mt-name" style={{ margin: "16px 0 8px", color: PALETTE.text }}>
              {query.trim() ? "No matching history" : "No taken doses yet"}
            </h2>
            <IonText color="medium">
              <p style={{ margin: 0, fontSize: 16 }}>
                {query.trim()
                  ? `No taken doses matched "${query}"`
                  : "Doses you mark as taken on the Schedule tab will appear here in your history."}
              </p>
            </IonText>
          </div>
        ) : (
          grouped.map((group) => (
            <div key={group.date}>
              <IonListHeader style={{ minHeight: 36, paddingLeft: 16, paddingRight: 16, background: "transparent" }}>
                <IonLabel style={{ fontSize: 14, fontWeight: 700, color: PALETTE.sectionLabel }}>
                  {group.dateDisplay} ({group.items.length})
                </IonLabel>
              </IonListHeader>
              <IonList lines="none" style={{ background: "transparent", padding: 0 }}>
                {group.items.map((item) => (
                  <HistoryRow key={item.id} item={item} onDeleteClick={handleDeleteClick} />
                ))}
              </IonList>
            </div>
          ))
        )}

        <IonAlert
          isOpen={isNotAllowedOpen}
          onDidDismiss={() => {
            setIsNotAllowedOpen(false);
            setActiveItem(null);
          }}
          header="Cannot Delete History"
          message="Deleting dose history for active medicines is not allowed for safety purposes."
          buttons={[{ text: "OK", role: "cancel" }]}
        />

        <IonAlert
          isOpen={isConfirmDeleteOpen}
          onDidDismiss={() => {
            setIsConfirmDeleteOpen(false);
            setActiveItem(null);
          }}
          header="Delete history entry?"
          message={
            activeItem
              ? `Are you sure you want to delete this dose history entry for ${activeItem.medicineName}? This action cannot be undone.`
              : ""
          }
          buttons={[
            { text: "Cancel", role: "cancel" },
            {
              text: "Delete",
              role: "destructive",
              handler: () => {
                if (activeItem) {
                  handleConfirmDelete(activeItem);
                }
              },
            },
          ]}
        />

        <IonModal isOpen={isExportOpen} onDidDismiss={() => setIsExportOpen(false)}>
          <IonHeader>
            <IonToolbar>
              <IonTitle>Export History</IonTitle>
              <IonButton slot="end" fill="clear" onClick={() => setIsExportOpen(false)}>
                <IonIcon icon={closeOutline} slot="icon-only" />
              </IonButton>
            </IonToolbar>
          </IonHeader>
          <IonContent>
            <div style={{ padding: 16 }}>
              <p style={{ marginTop: 0, marginBottom: 8, color: PALETTE.mutedText, fontSize: 14 }}>
                Plaintext format: <code>YYYYMMDD&#123;time: medicine name[*], ...&#125;</code> (<code>[*]</code> = taken, <code>[]</code> = missed/upcoming)
              </p>
              <textarea
                readOnly
                value={exportText}
                style={{
                  width: "100%",
                  height: 220,
                  padding: 12,
                  borderRadius: 12,
                  border: "1px solid var(--app-border)",
                  background: "var(--app-chip-bg)",
                  color: PALETTE.text,
                  fontFamily: "monospace",
                  fontSize: 13,
                  resize: "none",
                  outline: "none",
                  boxSizing: "border-box",
                }}
              />
              <div style={{ display: "flex", gap: 12, marginTop: 16 }}>
                <IonButton expand="block" style={{ flex: 1 }} onClick={handleCopyExport}>
                  <IonIcon slot="start" icon={copyOutline} />
                  Copy
                </IonButton>
                <IonButton expand="block" fill="outline" style={{ flex: 1 }} onClick={handleDownloadExport}>
                  <IonIcon slot="start" icon={downloadOutline} />
                  Download
                </IonButton>
              </div>
            </div>
          </IonContent>
        </IonModal>

        <IonModal isOpen={isImportOpen} onDidDismiss={() => setIsImportOpen(false)}>
          <IonHeader>
            <IonToolbar>
              <IonTitle>Import History</IonTitle>
              <IonButton slot="end" fill="clear" onClick={() => setIsImportOpen(false)}>
                <IonIcon icon={closeOutline} slot="icon-only" />
              </IonButton>
            </IonToolbar>
          </IonHeader>
          <IonContent>
            <div style={{ padding: 16 }}>
              <p style={{ marginTop: 0, marginBottom: 12, color: PALETTE.mutedText, fontSize: 14 }}>
                Import history directly from an exported <code>.txt</code> file or paste history plaintext below.
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,text/plain"
                style={{ display: "none" }}
                onChange={handleFileSelected}
              />

              <div style={{ marginBottom: 16 }}>
                <IonButton
                  expand="block"
                  fill="outline"
                  onClick={() => fileInputRef.current?.click()}
                  style={{ minHeight: 46, fontWeight: 700 }}
                >
                  <IonIcon slot="start" icon={folderOpenOutline} />
                  Select .txt File to Import
                </IonButton>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  margin: "12px 0 16px",
                  color: PALETTE.sectionLabel,
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                <div style={{ flex: 1, borderTop: "1px solid var(--app-border)" }} />
                <span>OR PASTE PLAINTEXT</span>
                <div style={{ flex: 1, borderTop: "1px solid var(--app-border)" }} />
              </div>

              {importError && (
                <p style={{ color: "var(--ion-color-danger, #b42318)", fontWeight: 600, fontSize: 14, margin: "4px 0 8px" }}>
                  {importError}
                </p>
              )}
              <textarea
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder="e.g. 20261114{11:34: Dolo 650[*]}"
                style={{
                  width: "100%",
                  height: 180,
                  padding: 12,
                  borderRadius: 12,
                  border: "1px solid var(--app-border)",
                  background: "var(--app-chip-bg)",
                  color: PALETTE.text,
                  fontFamily: "monospace",
                  fontSize: 13,
                  resize: "none",
                  outline: "none",
                  boxSizing: "border-box",
                }}
              />
              <div style={{ display: "flex", gap: 12, marginTop: 16 }}>
                <IonButton expand="block" style={{ flex: 1 }} onClick={handlePerformImport}>
                  <IonIcon slot="start" icon={cloudUploadOutline} />
                  Import Text
                </IonButton>
                <IonButton expand="block" fill="outline" style={{ flex: 1 }} onClick={() => setIsImportOpen(false)}>
                  Cancel
                </IonButton>
              </div>
            </div>
          </IonContent>
        </IonModal>
      </IonContent>
    </IonPage>
  );
}
