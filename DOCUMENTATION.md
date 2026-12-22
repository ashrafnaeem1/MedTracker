# 📖 MedTracker: Comprehensive Technical & UI/UX Documentation

**Version**: `v0.0.1` (Codename: Launchpad)  
**License**: Apache License, Version 2.0  
**Stack**: Ionic React (`@ionic/react` v9), React 19, TypeScript v6, Vite v8, Capacitor 7, Firebase Cloud Firestore  

---

## 📌 Table of Contents

1. [Executive Summary & Core Philosophy](#1-executive-summary--core-philosophy)
2. [UI/UX Design System & Ergonomics](#2-uiux-design-system--ergonomics)
3. [System Architecture & Component Mapping](#3-system-architecture--component-mapping)
4. [Key Technical & Architectural Decisions](#4-key-technical--architectural-decisions)
5. [CareCircle Caretaker & Cloud Sync Engine](#5-carecircle-caretaker--cloud-sync-engine)
6. [Stock Tracking & Refill Subsystem](#6-stock-tracking--refill-subsystem)
7. [Current Scope vs. Future Roadmap](#7-current-scope-vs-future-roadmap)

---

## 1. Executive Summary & Core Philosophy

**MedTracker** is an open-source, privacy-first, cross-platform medication tracking and reminder application engineered for Android and Web (PWA).

### Core Pillars:

- **100% Offline-First & Private**: Core medication scheduling, local repositories, and exact alarms operate 100% on-device without mandatory cloud accounts or tracking.
- **Safety-First Design**: Non-destructive alarm flows ensure doses are never accidentally logged as taken simply by opening or dismissing a notification.
- **Senior-Accessible Ergonomics**: Large touch targets ($48\text{dp}+$ height), high-contrast typography, and everyday language designed for elderly or non-tech-savvy users.

---

## 2. UI/UX Design System & Ergonomics

### 2.1 Arthro-Ergonomic Touch Targets
- **Target Sizes**: All buttons, form controls, day selection chips, and alarm controls feature a minimum height of **$48\text{dp} \text{--} 52\text{dp}$**, allowing seniors or users with stiff/shaky fingers to tap comfortably without misclicking.

### 2.2 Adaptive Light/Dark Theme Tokens (`src/theme/tokens.css`)
- Custom CSS variable architecture providing automatic contrast and legibility across Light Mode and Dark Mode:
  - `--app-surface`: Adaptive card backgrounds.
  - `--app-text` & `--app-muted`: High-contrast primary and secondary typography.
  - `--app-pill-taken-*`, `--app-pill-missed-*`, `--app-pill-unknown-*`: Semantic status colors.

### 2.3 Real-Time Input Interpreter (`OnboardingModal.tsx` & `CaretakerPage.tsx`)
- Accepts either current Age (e.g., `65`) or Birth Year (e.g., `1961`).
- Displays a real-time interpretation badge as the user types:
  - Typing `65` $\rightarrow$ **`✓ App sees: Age 65 (Birth Year 1961)`**
  - Typing `1961` $\rightarrow$ **`✓ App sees: Born in 1961 (Age 65)`**
- Tracks **only `birthYear`** in local storage, calculating and displaying age dynamically (`currentYear - birthYear`).

### 2.4 Global Searchbar Ergonomics
- Custom CSS overrides (`padding-inline-start: 42px !important`) ensure magnifying glass icons never overlap placeholder text.
- Applies `text-overflow: ellipsis !important` and `white-space: nowrap !important` across all searchbars (History, Medicines, Caretaker), ensuring long placeholder strings truncate with a clean ellipsis.

---

## 3. System Architecture & Component Mapping

```text
MedTracker/
├── android/app/src/main/java/com/ashrafnaeem1/medtracker/
│   ├── AlarmActivity.java           # Lockscreen translucent ringing UI
│   ├── AlarmService.java            # Foreground USAGE_ALARM ringing service & notifications
│   ├── AlarmPlugin.java             # Capacitor 7 Java bridge (alarms, download, launch intent)
│   ├── AlarmReceiver.java           # BroadcastReceiver triggering exact alarms
│   └── MainActivity.java            # BridgeActivity handling launch intents & REORDER_TO_FRONT
├── src/
│   ├── domain/                      # Pure business logic (medicine, doseLog, history, caretaker, stock)
│   │   ├── date.ts                  # ISO date shifts, slotMoment, parseIsoDate
│   │   ├── doseLog.ts               # SlotRef, DoseLog, isDoseLate (15-min buffer)
│   │   ├── history.ts               # buildHistoryItems, validateImportSyntax
│   │   ├── medicine.ts              # Medicine, Dose, MedicineStock, validateDraft
│   │   ├── stock.ts                 # getStockLevel, formatStock, adjustMedicineStock
│   │   └── caretaker.ts             # PatientProfile, CaretakerProfile, LinkedPatient
│   ├── storage/                     # Local storage repositories (localStorage / DDD)
│   │   ├── medicineRepository.ts
│   │   ├── doseLogRepository.ts
│   │   ├── deletedMedicineRepository.ts
│   │   └── caretakerRepository.ts
│   ├── features/
│   │   ├── today/                   # SchedulePage, SlotCard, Timeline, DateStrip
│   │   ├── history/                 # HistoryPage, HistoryRow, Import/Export Modals
│   │   ├── medicines/               # MedicinesPage, MedicineWizard, Search
│   │   └── caretaker/               # CaretakerPage, PatientDetailModal, PatientQrModal
│   ├── shared/                      # Global bridges & utilities
│   │   ├── nativeAlarm.ts           # Capacitor plugin TypeScript bridge
│   │   ├── nativeReminders.ts       # Local notification scheduling & sync
│   │   ├── firebaseSync.ts          # Firestore live real-time sync engine
│   │   ├── QrCode.tsx               # Crisp 21x21 SVG matrix QR generator
│   │   ├── ActiveAlarmCard.tsx      # In-app persistent active alarm toast card
│   │   ├── OnboardingModal.tsx      # First-launch onboarding wizard
│   │   ├── AdaptiveBackButtonBridge.tsx # Adaptive stack escape back-button handler
│   │   └── actions.ts               # Application actions (recordDose, refillStock, undoDose)
│   └── App.tsx                      # Ionic React Router & Tab Navigation
└── README.md
```

---

## 4. Key Technical & Architectural Decisions

### 4.1 Non-Destructive "OPEN" Alarm Interaction
- **Problem**: Accidental dose logging caused by tapping notification dismiss buttons.
- **Solution**: Primary alarm action is **OPEN**. Tapping **OPEN** immediately stops audio ringing and brings the user to the Schedule tab, centering and decorating the slot card without automatically recording a taken log. The user inspects the medicine and records the dose deliberately.

### 4.2 Adaptive Stack Escape Back-Button Protocol (`AdaptiveBackButtonBridge.tsx`)
- **Ionic Router Fix**: Configured `setupIonicReact({ hardwareBackButton: false })` to prevent Ionic React from executing automatic `history.back()` or jumping tabs.
- **Escape Order**:
  1. **Topmost Overlay**: Dismisses open Modals, ActionSheets, Alerts, or Scanners first.
  2. **Date Reset**: On Schedule tab, if viewing another date (`selected !== today`), switches back to Today.
  3. **Pure Escape**: No route jumping or exit confirmation popups.

### 4.3 Transactional Pre-Validation Plaintext Import (`validateImportSyntax`)
- Performs a strict regex and date/time range pre-pass over imported history strings (`YYYYMMDD{HH:MM: Name[*], ...}`).
- **Refusal Guarantee**: If any syntax or structural error is detected, the import is refused immediately with zero database mutations.

### 4.4 Non-Secure Context Compatibility (`generateMedicineId`)
- Solves `TypeError: crypto.randomUUID is not a function` in localhost PWA or non-secure HTTP IP environments by providing a safe fallback ID generator (`med-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`).

---

## 5. CareCircle Caretaker & Cloud Sync Engine

### 5.1 Architecture & Flow
- **Patient Side**: Generates a 6-digit Care Code (`CARE-XXXXXX`) or displays a crisp 21x21 SVG matrix QR code.
- **Caretaker Side**: Scans QR code or enters Care Code to link patient.
- **Live Streaming**: Firestore `onSnapshot` updates caretaker dashboards in **<100ms** whenever a patient logs a dose.

### 5.2 Required Firestore Security Rules
```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /pairingCodes/{code} {
      allow read, write: if true;
    }
    match /patients/{patientId} {
      allow read, write: if true;
    }
    match /patients/{patientId}/{document=**} {
      allow read, write: if true;
    }
  }
}
```

---

## 6. Stock Tracking & Refill Subsystem

1. **Automatic Decrement/Restoration**:
   - Marking dose taken: `adjustMedicineStock(medicine, -doseAmount)`.
   - Undoing dose: `adjustMedicineStock(medicine, +doseAmount)`.
2. **Stock Levels**:
   - `"ok"`: Remaining stock $> \text{lowThreshold}$.
   - `"low"`: Remaining stock $\le \text{lowThreshold}$ (`⚠️ Low Stock`).
   - `"empty"`: Remaining stock $\le 0$ (`🚨 Out of stock`).
3. **One-Tap Refills**:
   - **Patients**: Tap `+ Refill` on Medicines tab.
   - **Caretakers**: Tap `+ Refill` on patient detail modal to dispatch a remote refill over Cloud Sync.

---

## 7. Current Scope vs. Future Roadmap

### 🎯 Current Scope (`v0.0.1 Launchpad`):
- ✅ Complete offline medication scheduling & exact native clock alarms.
- ✅ Fullscreen lockscreen alarm UI (`AlarmActivity`) with non-destructive OPEN actions.
- ✅ Senior-accessible UI with onboarding & real-time age interpreter.
- ✅ CareCircle patient-caretaker live monitoring with QR code pairing & Firestore sync.
- ✅ Stock tracking, low-stock warnings, and 1-tap refills.
- ✅ Plaintext import/export backup with strict transactional pre-validation syntax checking.

### 🚀 Future Roadmap:
- [ ] **AI Prescription Scanner**: Snap a photo of a prescription to auto-extract medicines and schedule via Gemini Vision API.
- [ ] **Encrypted SQLite Storage**: Upgrade from `localStorage` to `@capacitor-community/sqlite` with SQLCipher AES-256 encryption.
- [ ] **Doctor PDF Export**: Formatted adherence summary PDF export for medical appointments.
- [ ] **Wear OS Extension**: Watch tile for viewing upcoming doses and dismissing alarms from the wrist.
