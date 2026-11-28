import { IonButton, IonIcon } from "@ionic/react";
import {
  closeCircleOutline,
  notificationsOutline,
  openOutline,
} from "ionicons/icons";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  fetchActiveAlarmState,
  startActiveAlarmListener,
  stopNativeAlarmRinging,
  type ActiveAlarmInfo,
} from "./nativeAlarm";
import { PALETTE } from "./palette";
import { requestSlotFocus } from "./pendingEdit";

export default function ActiveAlarmCard() {
  const navigate = useNavigate();
  const [alarmInfo, setAlarmInfo] = useState<ActiveAlarmInfo | null>(null);

  useEffect(() => {
    void fetchActiveAlarmState().then((info) => {
      if (info && (info.ringing || info.slotKey)) {
        setAlarmInfo(info);
      }
    });

    const cleanup = startActiveAlarmListener((info) => {
      if (info && (info.ringing || info.slotKey || info.medicineName)) {
        setAlarmInfo(info);
      } else if (info && !info.ringing && !info.slotKey) {
        setAlarmInfo(null);
      }
    });
    return () => {
      cleanup?.();
    };
  }, []);

  if (!alarmInfo || (!alarmInfo.ringing && !alarmInfo.slotKey)) {
    return null;
  }

  function handleOpen() {
    if (alarmInfo?.slotKey) {
      requestSlotFocus(alarmInfo.slotKey);
    }
    void stopNativeAlarmRinging();
    setAlarmInfo(null);
    navigate("/schedule");
  }

  function handleStop() {
    void stopNativeAlarmRinging();
    setAlarmInfo(null);
  }

  return (
    <div
      onClick={handleOpen}
      style={{
        position: "fixed",
        bottom: 64,
        left: 12,
        right: 12,
        zIndex: 9999,
        padding: "12px 16px",
        borderRadius: 16,
        background: PALETTE.surface,
        border: `2px solid ${PALETTE.pill.taken.border}`,
        boxShadow: "0 8px 24px rgba(0, 0, 0, 0.35)",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        cursor: "pointer",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
        <div
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            background: PALETTE.pill.taken.background,
            color: PALETTE.pill.taken.text,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <IonIcon icon={notificationsOutline} style={{ fontSize: 20 }} />
        </div>
        <div style={{ minWidth: 0 }}>
          <h3
            style={{
              margin: 0,
              fontSize: 16,
              fontWeight: 700,
              color: PALETTE.text,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {alarmInfo.medicineName || "Active Alarm"}
          </h3>
          <p
            style={{
              margin: "2px 0 0",
              fontSize: 13,
              color: PALETTE.mutedText,
            }}
          >
            {alarmInfo.time ? `Due at ${alarmInfo.time} · ` : ""}Tap to open schedule
          </p>
        </div>
      </div>

      <div
        style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}
        onClick={(e) => e.stopPropagation()}
      >
        <IonButton
          size="small"
          color="primary"
          onClick={handleOpen}
          style={{ "--border-radius": "10px", fontWeight: 700 }}
        >
          <IonIcon slot="start" icon={openOutline} />
          Open
        </IonButton>
        <IonButton
          size="small"
          fill="clear"
          color="danger"
          onClick={handleStop}
          title="Dismiss Alarm"
        >
          <IonIcon slot="icon-only" icon={closeCircleOutline} />
        </IonButton>
      </div>
    </div>
  );
}
