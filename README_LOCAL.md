# Sentinel Local Deployment Guide

This application is designed to work both as a cloud-powered system and as a local tool for environments with limited internet.

## 1. Running Locally (Offline Mode)
While the frontend runs in the browser, it uses **Firebase Offline Persistence**.
- **Scans:** If a guard scans a QR code while offline, the scan is saved locally in the browser's database (IndexedDB).
- **Sync:** As soon as the device reconnects to Wi-Fi or LTE, the scans are automatically pushed to the central server.
- **WAMP:** To host this on a WAMP server, run `npm run build` and move the `dist/` folder contents to your `C:\wamp64\www\sentinel` directory.

## 2. Infrastructure
- **Frontend:** React + Tailwind CSS
- **Database:** Firebase Firestore (with Offline Cache)
- **Monitoring:** Gemini AI Analysis
- **Verification:** Real-time GPS + Timestamp hashing

## 3. QR Generation
Checkpoints generate unique identifiers. For the system to be secure, ensure you do not use the same QR code for different physical locations. Every "Post" must have its own printable label from the Supervisor Panel.

## 4. Mobile Access
For the best experience, open the URL on a mobile device. You will be prompted to allow **Camera** and **Location** permissions, which are required for valid patrol logs.
