import { IonButton, IonIcon, IonText } from "@ionic/react";
import { addOutline, calendarOutline } from "ionicons/icons";
import { PALETTE } from "../../shared/palette";

interface EmptyScheduleProps {
  onAdd: () => void;
}

export default function EmptySchedule({ onAdd }: EmptyScheduleProps) {
  return (
    <div className="mt-empty">
      <IonIcon
        icon={calendarOutline}
        aria-hidden="true"
        style={{ fontSize: 56, color: PALETTE.mutedText }}
      />
      <h2 className="mt-name" style={{ margin: "16px 0 8px", color: PALETTE.text }}>
        Nothing scheduled
      </h2>
      <IonText color="medium">
        <p style={{ margin: 0, fontSize: 16 }}>There are no doses for this day.</p>
      </IonText>
      <IonButton style={{ marginTop: 24, minHeight: 44 }} onClick={onAdd}>
        <IonIcon slot="start" icon={addOutline} aria-hidden="true" />
        Add medicine
      </IonButton>
    </div>
  );
}
