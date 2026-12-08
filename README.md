# AutoFix AI

AI-powered automotive education and intelligent vehicle diagnostics platform built with React, TypeScript, Vite, and Tailwind CSS.

## Features

- **Landing & Multilingual Support**: Full support for English (`en`), Amharic (`am`), Afaan Oromo (`om`), and Sidama (`sid`).
- **Authentication & Role-Based Dashboards**: Student, Instructor, TVET School Admin, Department Admin, Garage Admin, Mechanic, and Global Admin workspaces.
- **Learning Academy & Virtual Lab**: Interactive automotive modules, simulated OBD-II and multimeter lab exercises (`LabEngine` and `VirtualLab`), and Amharic AI Tutor panel.
- **AI Diagnostics & Repair Library**: Symptom-based diagnostic analysis, diagnostic history, step-by-step repair guides, and vehicle maintenance tracking.
- **Persistence**: Supports Appwrite backend when `VITE_APPWRITE_*` environment variables are configured, with automatic `localStorage` persistence and local AI/diagnostic fallbacks for standalone browser sessions.
- **3D TVET Workshop Emulator** (`/workshop`): interactive 3D vehicle with exterior/engine-bay/wiring-and-sensors/interior/undercarriage views, openable hood/doors/trunk, a hydraulic lift and engine hoist, selectable components (including clickable wiring loom segments), 12 practical modules (oil service, engine inspection, brakes, battery, spark plugs, cooling, electrical faults, OBD-II), a simulated electrical circuit and mechanical state, multimeter (DC volts, voltage drop, resistance, continuity, amps, AC ripple), oscilloscope and OBD tools, and a bilingual AI coach.
- **Instructor Exercise Studio** (`/instructor/studio`): upload a TVET course document (`.pdf`/`.txt`/`.md`), and it is parsed into a bilingual English/Amharic practical exercise with matched 3D components, required tools, fault scenario and quiz. PDF text is extracted client-side with PDF.js. Published exercises appear in the workshop task selector and are stored locally.

## Getting Started

```bash
npm install
npm run dev
```

The development server runs on `http://0.0.0.0:3000`.
