# 🚀 FIREBASE DEPLOYMENT GUIDE - PURE FIREBASE SETUP

## ✅ What's Included

- **Hosting**: Firebase Hosting (CDN)
- **Backend**: Cloud Functions (Node.js 20)
- **Database**: Firestore (NoSQL)
- **Authentication**: Firebase Auth
- **Configuration**: 100% Firebase, no external dependencies

---

## 📋 Prerequisites

1. **Firebase Project Created**: `sigap-acervoprisionail`
2. **Firebase CLI**: `npm install -g firebase-tools`
3. **Node.js 20+**: Check with `node --version`
4. **Firebase Credentials**: From Firebase Console

---

## 🔑 Step 1: Get Firebase Credentials

### Option A: Using Firebase Console Web App Config

1. Go to: https://console.firebase.google.com/
2. Select project: **sigap-acervoprisionail**
3. Project Settings → Your Apps → Web app
4. Look for this config:

```javascript
const firebaseConfig = {
  apiKey: "AIxxxxxxxxxxxxx",
  authDomain: "sigap-acervoprisionail.firebaseapp.com",
  projectId: "sigap-acervoprisionail",
  storageBucket: "sigap-acervoprisionail.appspot.com",
  messagingSenderId: "123456789",
  appId: "1:123456789:web:abcdef123"
};
```

### Update `.env.production`

Replace the placeholder values with your real Firebase credentials:

```env
FIREBASE_API_KEY=YOUR_ACTUAL_API_KEY_HERE
FIREBASE_AUTH_DOMAIN=sigap-acervoprisionail.firebaseapp.com
FIREBASE_PROJECT_ID=sigap-acervoprisionail
FIREBASE_STORAGE_BUCKET=sigap-acervoprisionail.appspot.com
FIREBASE_MESSAGING_SENDER_ID=YOUR_MESSAGING_SENDER_ID
FIREBASE_APP_ID=YOUR_APP_ID

APP_URL=https://sigap-acervoprisionail.web.app
```

---

## 🔐 Step 2: Authenticate with Firebase

```bash
firebase login
```

This opens a browser to authenticate your account. You must be an Owner/Editor of the Firebase project.

---

## 📦 Step 3: Install Dependencies

```bash
# Install root dependencies
npm install

# Install Cloud Functions dependencies
npm run install-all
```

---

## 🧪 Step 4: Test Locally (Optional)

```bash
npm run firebase:serve
```

This starts Firebase Emulators for local testing:
- Functions: `http://localhost:5001/sigap-acervoprisionail/us-central1/api`
- Firestore: `http://localhost:8080`

---

## 🚀 Step 5: Deploy to Firebase

### Deploy Everything (Hosting + Functions + Firestore)

```bash
npm run firebase:deploy
```

### Or Deploy Separately

```bash
# Deploy only Cloud Functions
npm run firebase:deploy:functions

# Deploy only Hosting
npm run firebase:deploy:hosting

# Deploy only Firestore rules & indexes
npm run firebase:deploy:firestore
```

---

## ✅ Verify Deployment

After deployment, you should get:

```
✔ Deploy complete!

Project Console: https://console.firebase.google.com/project/sigap-acervoprisionail
Hosting URL: https://sigap-acervoprisionail.web.app
```

Visit the Hosting URL in your browser - your app should load!

---

## 🔍 Troubleshooting

### Error: "Permission denied"

- Ensure you're logged in: `firebase login`
- Ensure you're an Owner/Editor of the project
- Run: `firebase use sigap-acervoprisionail`

### Error: "Service Unavailable" on `/api/*`

- Check Cloud Functions deployed: `firebase functions:list`
- Check logs: `npm run firebase:logs`
- Redeploy functions: `npm run firebase:deploy:functions`

### Firestore Errors

- Check Firestore rules: `firebase deploy --only firestore`
- Visit: https://console.firebase.google.com → Firestore → Rules

### Frontend Not Loading

- Check HTML served: Visit hosting URL in browser
- Check browser console for errors
- Verify `.env.production` has correct Firebase credentials

---

## 📊 Project Structure

```
firebase/
├── 📁 functions-firebase/          ← Cloud Functions (backend)
│   ├── package.json
│   ├── index.js                    ← Main router
│   ├── helpers.js                  ← Utilities
│   └── api/                        ← API endpoints
│       ├── auth-login.js
│       ├── auth-logout.js
│       ├── sync.js
│       └── ...
│
├── firebase.json                   ← Firebase config
├── firestore.rules                 ← Security rules
├── firestore.indexes.json          ← Optimization indexes
├── firebase-config.js              ← Frontend config
├── .env.production                 ← Secrets (DO NOT COMMIT)
├── .firebaserc                     ← Project ID
│
├── app.js                          ← Main app
├── index.html                      ← HTML
├── styles.css                      ← Styles
├── manifest.webmanifest            ← PWA config
└── sw.js                           ← Service Worker
```

---

## 🎯 What's Next?

1. **Configure Firestore Security Rules**: Edit `firestore.rules` for production
2. **Add Users**: Via Firebase Console or your auth endpoint
3. **Backup Data**: Use `npm run firebase:logs` to monitor
4. **Custom Domain**: Firebase Console → Hosting → Connect Domain

---

## 📞 Need Help?

- Firebase Docs: https://firebase.google.com/docs
- Cloud Functions: https://firebase.google.com/docs/functions
- Firestore: https://firebase.google.com/docs/firestore
- CLI Reference: `firebase --help`

---

**Status**: ✅ Pure Firebase Setup - No External Dependencies
