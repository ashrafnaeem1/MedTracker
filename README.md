# 💊 MedTracker

[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](https://opensource.org/licenses/Apache-2.0)
[![Platform](https://img.shields.io/badge/Platform-Android%20%7C%20Web%20%7C%20PWA-brightgreen)](https://github.com/ashrafnaeem1/MedTracker)
[![Tech Stack](https://img.shields.io/badge/Stack-Ionic%20React%20%7C%20TypeScript%20%7C%20Capacitor-blueviolet)](https://ionicframework.com/)

**MedTracker** is an open-source, privacy-first, cross-platform medication tracking and reminder application built for Android and Web. It ensures you never miss a dose through exact native alarms, full-screen lockscreen reminders, and a senior-accessible user experience.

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

- **📅 Daily Schedule & Timeline**: View your medicine doses chronologically with clear status indicators (**✓ Taken**, **✗ Missed**, **🔔 Due Now**). Features automatic viewport centering and pulsing card glow animations.
- **⏰ Native Exact Alarms & Lockscreen UI**: Scheduled via Android's `AlarmManager.setAlarmClock()`. Features a full-screen lockscreen alarm UI (`AlarmActivity`), foreground ringing service (`AlarmService`), and notification shade controls.
- **🛡️ Senior & Accessible Design**: Built with large touch targets, high-contrast typography, clear non-destructive **OPEN** actions, and a 15-minute grace period buffer before doses are flagged as late.
- **📜 Dose History & Archiving**: Complete searchable audit history of taken doses. Automatically archives names and formulas of deleted medicines so past history logs remain accurate.
- **🔄 Synergistic Plaintext Import & Export**: Export your complete history into a human-readable format (`YYYYMMDD{time: medicine name[*], ...}`). Supports native Android `DownloadManager` saving, web downloads, and direct `.txt` file importing.
- **🔒 100% Offline & Private**: No mandatory cloud servers, accounts, or data tracking. All medication data resides entirely on your local device.

---

## 🛠️ Tech Stack

- **Framework**: [Ionic React](https://ionicframework.com/) + [React 19](https://react.dev/)
- **Build Tool**: [Vite](https://vitejs.dev/) + [TypeScript](https://www.typescriptlang.org/)
- **Native Bridge**: [Capacitor 7](https://capacitorjs.com/) (Android Native Java Plugin)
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
│   ├── domain/                      # Core business logic (medicine, doseLog, history, reminders)
│   ├── features/
│   │   ├── today/                   # Timeline, SchedulePage, SlotCard, DateStrip
│   │   ├── history/                 # Dose History list, Plaintext Import/Export Modals
│   │   └── medicines/               # Medicine Wizard, Quantity Steppers, Dose Config
│   ├── shared/                      # Native alarm bridges, audio, events, theme tokens
│   ├── storage/                     # Repositories (medicineRepository, doseLogRepository)
│   └── App.tsx                      # Ionic React Navigation & Active Alarm Card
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

Copyright © 2026 Ashraf Naeem.

Licensed under the **Apache License, Version 2.0** (the "License"); you may not use this file except in compliance with the License. You may obtain a copy of the License at:

[http://www.apache.org/licenses/LICENSE-2.0](http://www.apache.org/licenses/LICENSE-2.0)

See the [LICENSE](LICENSE) file for full details.
