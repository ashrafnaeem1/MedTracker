# 💊 MedTracker

[![Version](https://img.shields.io/badge/Version-v0.2.0-orange.svg)](package.json)
[![Codename](https://img.shields.io/badge/Codename-Rocket-blue.svg)](DOCUMENTATION.md)
[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](https://opensource.org/licenses/Apache-2.0)
[![Platform](https://img.shields.io/badge/Platform-Android%20%7C%20Web%20%7C%20PWA-brightgreen)](https://github.com/ashrafnaeem1/MedTracker)
[![Tech Stack](https://img.shields.io/badge/Stack-Ionic%20React%20%7C%20TypeScript%20%7C%20Capacitor%20%7C%20Firebase-blueviolet)](https://ionicframework.com/)

**MedTracker** is an open-source, privacy-first, cross-platform medication tracking and reminder application built for Android and Web. It ensures you never miss a dose through exact native alarms, full-screen lockscreen reminders, senior-accessible controls, stock tracking, and real-time patient-caretaker live monitoring.

---

## 📌 Table of Contents / Index

- [✨ Features](#-features)
- [🛠️ Tech Stack](#️-tech-stack)
- [🚀 Getting Started](#-getting-started)
  - [Prerequisites](#prerequisites)
  - [Installation & Development](#installation--development)
- [📱 Building for Android](#-building-for-android)
- [📂 Project Architecture](#-project-architecture)
- [🔄 Plaintext History Format](#-plaintext-history-format)
- [📄 License](#-license)

---

## ✨ Features

- **📅 Daily Schedule & Timeline**: View your medicine doses chronologically with clear status indicators (**✓ Taken**, **✗ Missed**, **🔔 Due Now**). Features automatic viewport centering and pulsing card glow animations during an active $\pm 30$-minute window.
- **⏰ Native Exact Alarms & Lockscreen UI**: Scheduled via Android's `AlarmManager.setAlarmClock()`. Features a full-screen lockscreen alarm UI (`AlarmActivity`), foreground ringing service (`AlarmService`), and notification shade controls.
- **💙 CareCircle Patient & Caretaker Live Sync**: Real-time remote monitoring for family members and caretakers powered by Firebase Cloud Firestore.
  - **Instant QR & Care Code Pairing**: Patients display a 6-digit Care Code (`CARE-XXXXXX`) or scannable 21x21 matrix SVG QR Code.
  - **Live Dose Activity**: Caretakers monitor live adherence feeds and dose status updates in **<100ms**.
  - **Patient Management & Search**: Caretakers can manage multiple patient accounts, filter accounts by patient name/nickname, send remote refills, and export patient adherence reports.
  - **First-Time Role Chooser**: Choose between **Patient Mode** or **Caretaker Mode** with an easy toggle.
- **📦 Stock Tracking & Low-Stock Alerts**:
  - **Automatic Stock Decrement**: Marking a dose as taken automatically decrements available pill/unit counts; undoing a dose restores stock.
  - **Low Stock Warnings & Refills**: Displays remaining days estimation (`~12d left`) and flags low or out-of-stock items (`⚠️ Low Stock`) on both patient and caretaker dashboards.
  - **One-Tap Refills**: Patients and caretakers can tap **`+ Refill`** next to any low-stock item to add new stock instantly.
- **🛡️ Senior & Accessible Design**:
  - **First-Time Onboarding**: Prompts for Name and Age or Birth Year.
  - **Real-Time Input Interpreter**: Accepts age (e.g. `65`) or birth year (e.g. `1961`), stores **only birth year**, and displays dynamic age across profiles (`Ashraf · Age 65`) with live input interpretation badges (`App sees: Age 65 (Birth Year 1961)`).
  - **Large Touch Targets**: Built with $48\text{dp}+$ height controls, high-contrast typography, clear non-destructive **OPEN** actions, global searchbar ellipsis fixes, and a 15-minute grace period buffer before doses are flagged as late.
- **📱 Adaptive Stack Escape Gesture Protocol**: Physical/gesture back button serves as a pure escape key for child overlays (Modals, ActionSheets, Alerts, Scanners), returning to Today's date on Schedule with zero tab jumping or route history popping.
- **📜 Dose History & Archiving**: Complete searchable audit history of taken doses. Automatically archives names and formulas of deleted medicines so past history logs remain accurate.
- **🔄 Synergistic Plaintext Import & Export**: Export your complete history into a human-readable format (`YYYYMMDD{time: medicine name[*], ...}`). Supports native Android `DownloadManager` saving, web downloads, direct `.txt` file importing, and a **strict pre-validation syntax checker** that refuses corrupted files before touching the database.
- **🔒 Offline First, Private & Localhost Compatible**: Core medication schedule and exact alarms run 100% locally on your device without requiring mandatory cloud accounts. Includes safe UUID generator fallbacks for non-secure HTTP PWA / localhost IP environments.

---

## 🛠️ Tech Stack

- **Framework**: [Ionic React](https://ionicframework.com/) + [React 19](https://react.dev/)
- **Build Tool**: [Vite](https://vitejs.dev/) + [TypeScript](https://www.typescriptlang.org/)
- **Native Bridge**: [Capacitor 7](https://capacitorjs.com/) (Android Native Java Plugin)
- **Live Sync**: [Firebase Cloud Firestore](https://firebase.google.com/products/firestore) (Web v10 SDK)
- **Audio & Media**: Custom Web Audio Synthesis & Native `AudioAttributes` (USAGE_ALARM)
- **Package Manager**: [pnpm](https://pnpm.io/)

---

## 🚀 Getting Started

### Prerequisites

- **Node.js**: v18 or later
- **pnpm**: `npm install -g pnpm`
- **Android Studio**: (Optional, for building native Android APKs)

### Installation & Development

1. **Clone the repository**:
   ```bash
   git clone https://github.com/ashrafnaeem1/MedTracker.git
   cd MedTracker
   ```

2. **Install dependencies**:
   ```bash
   pnpm install
   ```

3. **Start local web development server**:
   ```bash
   pnpm dev
   ```
   Open `http://localhost:5173` in your browser.

---

## 📱 Building for Android

1. **Build Web Assets**:
   ```bash
   pnpm build
   ```

2. **Sync with Capacitor**:
   ```bash
   npx cap sync android
   ```

3. **Open in Android Studio**:
   ```bash
   npx cap open android
   ```
   From Android Studio, build or run the app on an Android device or emulator.

---

## 📂 Project Architecture

```text
MedTracker/
├── android/                         # Capacitor Native Android Project
│   └── app/src/main/java/.../       # AlarmActivity, AlarmService, AlarmPlugin, AlarmReceiver
├── src/
│   ├── domain/                      # Core business logic (medicine, doseLog, history, caretaker, stock)
│   ├── features/
│   │   ├── today/                   # Timeline, SchedulePage, SlotCard, DateStrip
│   │   ├── history/                 # Dose History list, Plaintext Import/Export Modals
│   │   ├── medicines/               # Medicine Wizard, Quantity Steppers, Search
│   │   └── caretaker/               # CareCircle Dashboard, QR Scanner, Patient Detail
│   ├── shared/                      # Native alarm bridges, Firebase sync, onboarding, events, theme tokens
│   ├── storage/                     # Repositories (medicineRepository, doseLogRepository, caretakerRepository)
│   └── App.tsx                      # Ionic React Navigation, Onboarding & Active Alarm Card
├── public/                          # Static assets, sounds, icons, robots.txt
└── README.md
```

---

## 🔄 Plaintext History Format

MedTracker uses a compact, human-readable plaintext format for history backup & restore:

```text
20261114{08:00: Dolo 650[*], 14:00: Paracetamol[], 20:00: Amoxicillin[*]}
```
- `[*]` = Dose recorded as **Taken**.
- `[]` = Dose **Missed** or **Upcoming**.

---

## 📄 License

Copyright 2026 Ashraf Naeem.

Licensed under the **Apache License, Version 2.0** (the "License"); you may not use this file except in compliance with the License. You may obtain a copy of the License at:

[http://www.apache.org/licenses/LICENSE-2.0](http://www.apache.org/licenses/LICENSE-2.0)

See the [LICENSE](LICENSE) file for full details.
