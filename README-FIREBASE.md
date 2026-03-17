# Migração para Firebase - Guia Completo

## 📋 Resumo

Este projeto foi preparado para rodar em **Firebase Hosting + Cloud Functions + Firestore**.

### O que foi alterado:
- ✅ Nova pasta `functions-firebase/` com Cloud Functions
- ✅ Firestore configuration (`firestore.rules`, `firestore.indexes.json`)
- ✅ Firebase configuration (`firebase.json`)
- ✅ Frontend configuration (`firebase-config.js`)
- ✅ Arquivo de setup (`FIREBASE_SETUP.md`)
- ❌ Pasta `netlify/` deixada **INTACTA** (seu outro projeto seguro)

### O que NÃO foi alterado:
- ❌ `netlify/` folder (projeto Vercel/Netlify seguro)
- ❌ HTML/CSS/Assets originais

---

## 🚀 Quick Start

### 1. Configurar Firebase Project

```bash
# Login (primeira vez)
firebase login

# Selecionar projeto
firebase use --add
# Escolha seu projeto Firebase ID
```

### 2. Deploy de Funções

```bash
cd functions-firebase
npm install
cd ..
firebase deploy --only functions
```

### 3. Deploy da App

```bash
firebase deploy --only hosting
```

### 4. Atualize Credenciais

Edite `.env.production` com valores reais do Firebase Console:

```env
FIREBASE_PROJECT_ID=seu-projeto-id
FIREBASE_API_KEY=sua-api-key
# ... outros valores
```

---

## 🏗️ Estrutura de Pastas

```
firebase/
├── 📁 functions-firebase/          ← NOVO: Cloud Functions
│   ├── package.json
│   ├── index.js
│   └── api/
│       ├── auth-login.js
│       ├── auth-logout.js
│       ├── sync.js
│       └── ... (outras funções)
│
├── 📁 netlify/                     ← MANTIDO: Projeto Netlify (INTACTO)
│
├── auth/                           ← Imagens/assets
├── styles.css
├── app.js
├── index.html
│
├── firebase.json                   ← NOVO: Config Firebase
├── firestore.rules                 ← NOVO: Regras Firestore
├── firestore.indexes.json          ← NOVO: Índices
├── firebase-config.js              ← NOVO: Config Frontend
├── .env.production                 ← NOVO: Variáveis
├── .firebaserc                     ← Gerado automaticamente
│
└── FIREBASE_SETUP.md               ← Instruções detalhadas
```

---

## 🔐 Variáveis de Ambiente

### `.env.production` (Obrigatório)

Copie do Firebase Console → Configurações do Projeto:

```env
FIREBASE_PROJECT_ID=seu-projeto
FIREBASE_API_KEY=AIzaSyD...
FIREBASE_AUTH_DOMAIN=seu-projeto.firebaseapp.com
FIREBASE_DATABASE_URL=https://seu-projeto.firebaseio.com
FIREBASE_STORAGE_BUCKET=seu-projeto.appspot.com
FIREBASE_MESSAGING_SENDER_ID=123456789
FIREBASE_APP_ID=1:123456789:web:...
APP_URL=https://seu-projeto.web.app
```

---

## 📊 Estrutura de Dados (Firestore)

```json
{
  "users": {
    "user-id": {
      "id": "user-id",
      "email": "user@example.com",
      "cpf": "12345678900",
      "matricula": "MAT-001",
      "fullName": "Nome Completo",
      "role": "DIRETOR|COMUM|MASTER",
      "unit": "PEA",
      "permissions": [],
      "passwordHash": "sha256-hash",
      "active": true,
      "createdAt": timestamp
    }
  },
  "sessions": {
    "token": {
      "userId": "user-id",
      "token": "token-string",
      "role": "DIRETOR",
      "unit": "PEA",
      "expiresAt": timestamp
    }
  },
  "units": {
    "PEA": {
      "events": { /* eventos de sincronização */ },
      "readers": { /* leitores */ },
      "books": { /* livros */ }
    }
  }
}
```

---

## 🔌 Endpoints API

Todos os endpoints em `/api/*`:

- `POST /api/auth/login` - Login
- `POST /api/auth/logout` - Logout
- `GET /api/auth/status` - Status de autenticação
- `POST /api/auth/change-password` - Mudar senha
- `POST /api/sync` - Sincronizar dados
- `GET /api/master-events` - Eventos do master
- `GET /api/master-report` - Relatório master
- `GET /api/health` - Health check

---

## 🐛 Debugging

### Local (Emuladores)

```bash
firebase emulators:start --only functions,firestore
# http://localhost:4000 - Emulator UI
# http://localhost:5001 - Functions
# http://localhost:8080 - Firestore
```

### Logs em Produção

```bash
firebase functions:log
# ou Firebase Console → Functions → Logs
```

### Firestore Console

Acesse: Firebase Console → Firestore Database → Documentos

---

## ⚠️ Pontos Importantes

1. **Netlify está SEGURO**: Pasta `netlify/` não foi tocada
2. **URL mudará**: Seu app migra de `seu-dominio-netlify.app` para `seu-projeto.web.app`
3. **Dados antigos**: Se quiser trazer dados do Neon PG, precisa de migração manual
4. **Credenciais**: Nunca commite `.env.production` com valores reais no git
5. **Regras Firestore**: Edite `firestore.rules` se precisar de permissões diferentes

---

## 📞 Próximos Passos

- [ ] Seguir [FIREBASE_SETUP.md](FIREBASE_SETUP.md)
- [ ] Deploy de funções: `firebase deploy --only functions`
- [ ] Deploy do app: `firebase deploy --only hosting`
- [ ] Testar login em produção
- [ ] Configurar custom domain (opcional)
- [ ] Backup automático (Firebase → Cloud Storage)

---

**Projeto pronto para Firebase! 🎉**
