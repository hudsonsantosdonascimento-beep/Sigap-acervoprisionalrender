# 🚀 FIREBASE QUICK START

## 3 PASSOS PARA DEPLOY

### 1️⃣ Update Credentials (2 min)

Edit `.env.production`:

```env
FIREBASE_API_KEY=YOUR_REAL_API_KEY
FIREBASE_AUTH_DOMAIN=sigap-acervoprisionail.firebaseapp.com
FIREBASE_PROJECT_ID=sigap-acervoprisionail
FIREBASE_STORAGE_BUCKET=sigap-acervoprisionail.appspot.com
FIREBASE_MESSAGING_SENDER_ID=YOUR_MESSAGING_ID
FIREBASE_APP_ID=YOUR_APP_ID
```

Get these from: **Firebase Console → Project Settings → Your Apps → Web**

---

### 2️⃣ Login to Firebase (1 min)

```bash
firebase login
```

---

### 3️⃣ Deploy (5 min)

```bash
npm run install-all
npm run firebase:deploy
```

---

## ✅ Done!

Your app is live at: **https://sigap-acervoprisionail.web.app**

---

## 📖 Full Guide

See: `FIREBASE_DEPLOYMENT_GUIDE.md`

---

## 💡 What Changed from Old Setup

✅ **KEPT**: All your code (app.js, HTML, API endpoints)
✅ **REMOVED**: Netlify/Neon references, postgres migration script
✅ **ADDED**: Pure Firebase config files
✅ **RESULT**: 100% Firebase - no mixed services

---

## 🎯 Current Status

```
Project ID: sigap-acervoprisionail
Hosting: Firebase CDN
Functions: Cloud Functions (Node 20)
Database: Firestore
Status: ✅ READY TO DEPLOY
```

Next: Update `.env.production` with your Firebase credentials and run `npm run firebase:deploy`
