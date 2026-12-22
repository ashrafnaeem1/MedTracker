import {
  IonAlert,
  IonButton,
  IonContent,
  IonFab,
  IonFabButton,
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
import { addOutline, alertCircleOutline, medkitOutline, searchOutline } from "ionicons/icons";
import { useState } from "react";
import { doseLabel } from "../../domain/doseLabel";
import { formatDose, hasQuantity } from "../../domain/doseUnits";
import { describeRepeat } from "../../domain/repeat";
import {
  estimatedDaysRemaining,
  formatStock,
  getStockLevel,
  stockUnitLabel,
} from "../../domain/stock";
import {
  createMedicine,
  updateMedicine,
  type Medicine,
  type MedicineDraft,
} from "../../domain/medicine";
import { formatTime } from "../../domain/time";
import { appActions } from "../../shared/actions";
import { takePendingAdd, takePendingEdit } from "../../shared/pendingEdit";
import { playSound } from "../../shared/sound";
import { medicineRepository } from "../../storage/medicineRepository";
import { PALETTE } from "../today/palette";
import MedicineWizard from "./wizard/MedicineWizard";
import { useMedicines } from "./useMedicines";

function DoseLines({ medicine }: { medicine: Medicine }) {
  return (
    <>
      {medicine.doses.map((dose, index) => (
        <IonNote key={dose.time} style={{ display: "block" }}>
          {doseLabel(dose, index + 1)} · {formatTime(dose.time)}
          {hasQuantity(medicine.type) && ` · ${formatDose(dose.amount, medicine.type)}`}
        </IonNote>
      ))}
    </>
  );
}

export default function MedicinesPage() {
  const [presentToast] = useIonToast();
  const { items, refresh } = useMedicines();
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Medicine | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [refillingMed, setRefillingMed] = useState<Medicine | null>(null);

  const lowStockItems = items.filter(
    (med) => med.stock && getStockLevel(med.stock) !== "ok",
  );

  const filteredItems = items.filter((med) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase().trim();
    return (
      med.name.toLowerCase().includes(q) ||
      med.formula.toLowerCase().includes(q) ||
      med.type.toLowerCase().includes(q)
    );
  });

  function openAdd() {
    setEditing(null);
    setIsFormOpen(true);
  }

  function openEdit(medicine: Medicine) {
    setEditing(medicine);
    setIsFormOpen(true);
  }

  useIonViewWillEnter(() => {
    if (takePendingAdd()) {
      openAdd();
      return;
    }
    const requestedId = takePendingEdit();
    if (requestedId === null) {
      return;
    }
    const medicine = medicineRepository.list().find((item) => item.id === requestedId);
    if (medicine) {
      openEdit(medicine);
    }
  });

  function closeForm() {
    setIsFormOpen(false);
  }

  function save(draft: MedicineDraft) {
    playSound("save");
    appActions.saveMedicine(editing ? updateMedicine(editing, draft) : createMedicine(draft));
    refresh();
    closeForm();
  }

  function confirmDelete() {
    if (editing) {
      appActions.removeMedicine(editing.id);
      refresh();
    }
    closeForm();
  }

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Medicines</IonTitle>
        </IonToolbar>
        {items.length > 0 && (
          <IonToolbar>
            <IonSearchbar
              value={query}
              onIonInput={(e) => setQuery(e.detail.value ?? "")}
              placeholder="Search medicines, formula, or type..."
              debounce={150}
            />
          </IonToolbar>
        )}
      </IonHeader>

      <IonContent>
        {items.length === 0 ? (
          <div className="mt-empty">
            <IonIcon icon={medkitOutline} aria-hidden="true" style={{ fontSize: 56 }} />
            <h2 className="mt-name" style={{ margin: "16px 0 8px" }}>
              No medicines yet
            </h2>
            <IonText color="medium">
              <p>Add a medicine and its doses to see them on the Schedule tab.</p>
            </IonText>
            <IonButton style={{ marginTop: 24 }} onClick={openAdd}>
              <IonIcon slot="start" icon={addOutline} aria-hidden="true" />
              Add medicine
            </IonButton>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="mt-empty">
            <IonIcon icon={searchOutline} aria-hidden="true" style={{ fontSize: 56 }} />
            <h2 className="mt-name" style={{ margin: "16px 0 8px" }}>
              No matching medicines
            </h2>
            <IonText color="medium">
              <p>No medicines matched "{query}"</p>
            </IonText>
            <IonButton fill="outline" style={{ marginTop: 16 }} onClick={() => setQuery("")}>
              Clear search
            </IonButton>
          </div>
        ) : (
          <>
            {lowStockItems.length > 0 && (
              <div
                style={{
                  margin: "12px 16px 4px",
                  padding: "12px 14px",
                  borderRadius: 14,
                  background: "rgba(245, 158, 11, 0.12)",
                  border: "1px solid rgba(245, 158, 11, 0.45)",
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                }}
              >
                <IonIcon
                  icon={alertCircleOutline}
                  style={{ fontSize: 22, color: "#b45309", flexShrink: 0 }}
                />
                <div style={{ fontSize: 13, color: PALETTE.text }}>
                  <strong>
                    {lowStockItems.length}{" "}
                    {lowStockItems.length === 1 ? "medicine" : "medicines"}
                  </strong>{" "}
                  running low or out of stock:{" "}
                  {lowStockItems.map((m) => m.name).join(", ")}
                </div>
              </div>
            )}
            <IonListHeader>
              <IonLabel>
                {filteredItems.length} {filteredItems.length === 1 ? "medicine" : "medicines"}
                {query.trim() ? ` found for "${query}"` : ""}
              </IonLabel>
            </IonListHeader>
            <IonList lines="none">
              {filteredItems.map((medicine) => {
                const stock = medicine.stock;
                const level = stock ? getStockLevel(stock) : null;
                const daysLeft = estimatedDaysRemaining(medicine);
                return (
                  <IonItem
                    key={medicine.id}
                    button
                    detail
                    onClick={() => openEdit(medicine)}
                    className="mt-row"
                  >
                    <IonLabel className="ion-text-wrap">
                      <h2 className="mt-name">{medicine.name}</h2>
                      <IonNote>{medicine.formula || medicine.type}</IonNote>
                      <IonNote>{describeRepeat(medicine.repeat)}</IonNote>
                      <DoseLines medicine={medicine} />
                      {stock && level && (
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
                              : `Stock: ${formatStock(stock.remaining, medicine.type)}`}
                            {daysLeft !== null && level !== "empty" ? ` (~${daysLeft}d)` : ""}
                          </span>
                          <IonButton
                            size="small"
                            fill="outline"
                            onClick={(e) => {
                              e.stopPropagation();
                              setRefillingMed(medicine);
                            }}
                            style={{ height: 26, fontSize: 12, margin: 0 }}
                          >
                            + Refill
                          </IonButton>
                        </div>
                      )}
                    </IonLabel>
                  </IonItem>
                );
              })}
            </IonList>
          </>
        )}

        <IonFab slot="fixed" vertical="bottom" horizontal="end">
          <IonFabButton onClick={openAdd} aria-label="Add medicine">
            <IonIcon icon={addOutline} />
          </IonFabButton>
        </IonFab>

        <IonModal isOpen={isFormOpen} onDidDismiss={closeForm}>
          <MedicineWizard
            key={editing?.id ?? "new"}
            initial={editing ?? undefined}
            existing={items}
            onSubmit={save}
            onCancel={closeForm}
            onDelete={editing ? () => setIsConfirmOpen(true) : undefined}
          />
        </IonModal>

        <IonAlert
          isOpen={isConfirmOpen}
          onDidDismiss={() => setIsConfirmOpen(false)}
          header="Delete medicine?"
          message="Its dose history will be kept."
          buttons={[
            { text: "Cancel", role: "cancel" },
            { text: "Delete", role: "destructive", handler: confirmDelete },
          ]}
        />

        <IonAlert
          isOpen={refillingMed !== null}
          onDidDismiss={() => setRefillingMed(null)}
          header={refillingMed ? `Refill ${refillingMed.name}` : "Refill Stock"}
          message={
            refillingMed?.stock
              ? `Current stock: ${formatStock(refillingMed.stock.remaining, refillingMed.type)}. Enter amount to add:`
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
              text: "Add Stock",
              handler: (data: { amount?: string }) => {
                const add = Number(data?.amount);
                if (refillingMed && !isNaN(add) && add > 0) {
                  const updated = appActions.refillStock(refillingMed.id, add);
                  refresh();
                  playSound("save");
                  if (updated?.stock) {
                    void presentToast({
                      message: `${updated.name} stock updated to ${formatStock(updated.stock.remaining, updated.type)}`,
                      duration: 3000,
                      position: "top",
                      cssClass: "app-toast",
                    });
                  }
                }
              },
            },
          ]}
        />
      </IonContent>
    </IonPage>
  );
}
