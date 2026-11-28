import {
  IonApp,
  IonIcon,
  IonLabel,
  IonRouterOutlet,
  IonTabBar,
  IonTabButton,
  IonTabs,
  setupIonicReact,
} from "@ionic/react";
import { IonReactRouter } from "@ionic/react-router";
import { Navigate, Route } from "react-router-dom";
import { calendarOutline, medkitOutline, timeOutline } from "ionicons/icons";
import SchedulePage from "./features/today/SchedulePage";
import HistoryPage from "./features/history/HistoryPage";
import MedicinesPage from "./features/medicines/MedicinesPage";
import { useReminders } from "./shared/reminders";
import { playSound } from "./shared/sound";
import NativeReminderBridge from "./shared/NativeReminderBridge";
import ActiveAlarmCard from "./shared/ActiveAlarmCard";

setupIonicReact();

export default function App() {
  useReminders();
  return (
    <IonApp>
      <IonReactRouter>
        <NativeReminderBridge />
        <ActiveAlarmCard />
        <IonTabs>
          <IonRouterOutlet>
            <Route path="/schedule" element={<SchedulePage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/medicines" element={<MedicinesPage />} />
            <Route path="/" element={<Navigate to="/schedule" replace />} />
          </IonRouterOutlet>

          <IonTabBar slot="bottom">
            <IonTabButton tab="schedule" href="/schedule" onClick={() => playSound("tab")}>
              <IonIcon icon={calendarOutline} />
              <IonLabel>Schedule</IonLabel>
            </IonTabButton>
            <IonTabButton tab="history" href="/history" onClick={() => playSound("tab")}>
              <IonIcon icon={timeOutline} />
              <IonLabel>History</IonLabel>
            </IonTabButton>
            <IonTabButton tab="medicines" href="/medicines" onClick={() => playSound("tab")}>
              <IonIcon icon={medkitOutline} />
              <IonLabel>Medicines</IonLabel>
            </IonTabButton>
          </IonTabBar>
        </IonTabs>
      </IonReactRouter>
    </IonApp>
  );
}
