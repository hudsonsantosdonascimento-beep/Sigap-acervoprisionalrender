// INSTRUÇÕES DE SETUP - FIREBASE MIGRATION

## 🔧 Configurando o Projeto para Firebase

### Pré-requisitos
- Node.js 18+
- Conta Google/Firebase
- Firebase CLI (`npm install -g firebase-tools`)

### Passo 1: Criar Projeto Firebase

1. Acesse [Firebase Console](https://console.firebase.google.com/)
2. Clique "Criar projeto"
3. Nome: `sigap-production` (ou similar)
4. Aceite os termos
5. Aguarde a criação

### Passo 2: Obter Credenciais Firebase

1. No Firebase Console, vá para "Configurações do projeto"
2. Na aba "Seu apps", clique em "</>" (Web)
3. Registre a app com nome "SiGAP Web"
4. **Copie o objeto de configuração** que aparecerá
5. Cole no arquivo `.env.production`:

```env
FIREBASE_PROJECT_ID=seu-projeto-firebase
FIREBASE_API_KEY=AIzaSyD...
FIREBASE_AUTH_DOMAIN=seu-projeto.firebaseapp.com
FIREBASE_DATABASE_URL=https://seu-projeto.firebaseio.com
FIREBASE_STORAGE_BUCKET=seu-projeto.appspot.com
FIREBASE_MESSAGING_SENDER_ID=123456789
FIREBASE_APP_ID=1:123456789:web:abcd123...
APP_URL=https://seu-projeto.web.app
```

### Passo 3: Ativar Firestore

1. No Firebase Console, vá para "Firestore Database"
2. Clique "Criar banco de dados"
3. Selecione "Iniciar em modo teste"
4. Escolha região: `us-central1` (ou mais próxima)
5. Clique "Criar"

### Passo 4: Configurar Autenticação

1. Vá para "Authentication"
2. Clique "Começar"
3. Habilite "Email/Senha"

### Passo 5: Instalar Dependências

```bash
cd functions-firebase
npm install
cd ..
```

### Passo 6: Login no Firebase CLI

```bash
firebase login
firebase use --add
# Selecione seu projeto
```

### Passo 7: Deploy de Funções

```bash
firebase deploy --only functions
```

### Passo 8: Deploy do App

```bash
firebase deploy --only hosting
```

### Passo 9: Atualizar Configuração do Frontend

1. Edite `.env.production` com seus valores Firebase reais
2. Edite `firebase-config.js` se necessário
3. No `index.html`, atualize a tag:

```html
<script>
  window.FIREBASE_PROJECT_ID = 'seu-projeto-firebase';
  window.API_BASE_URL = 'https://seu-projeto.web.app';
</script>
```

### Passo 10: Importar Dados do Banco Antigo (OPCIONAL)

Se você tem dados do Neon PostgreSQL, crie um script de migração:

```bash
node migrate-from-postgres.js
```

## 🔐 Variáveis de Ambiente

Crie arquivo `.env.local` para desenvolvimento:

```env
FIREBASE_PROJECT_ID=seu-projeto-firebase
FIREBASE_API_KEY=...
VITE_EMULATOR_HOST=localhost
VITE_EMULATOR_FIRESTORE_PORT=8080
VITE_EMULATOR_FUNCTIONS_PORT=5001
```

## 📱 Testando Localmente

```bash
# Terminal 1: Emuladores
firebase emulators:start

# Terminal 2: Seu app
python -m http.server 8000
# ou
npx http-server
```

Acesse: http://localhost:8000

## 🚀 Variáveis Definidas Após Deploy

Após fazer deploy no Firebase Hosting, você receberá:

```
✔️ Deploy complete!

Project Console: https://console.firebase.google.com/project/seu-projeto/overview
Hosting URL: https://seu-projeto.web.app
```

Atualize `.env.production`:

```env
APP_URL=https://seu-projeto.web.app
```

## ✅ Checklist Final

- [ ] Projeto Firebase criado
- [ ] Firestore ativado
- [ ] Email/Senha habilitado
- [ ] Credenciais no `.env.production`
- [ ] Funções deployadas: `firebase deploy --only functions`
- [ ] App deployado: `firebase deploy --only hosting`
- [ ] Dados migrados (se aplicável)
- [ ] URLs atualizadas em `firebase-config.js`

## 📋 Estrutura de Coleções Firestore

```
firestore/
├── users/
│   └── {userId}/
│       ├── id, email, cpf, matricula
│       ├── role, unit, permissions
│       └── passwordHash, createdAt, active
├── auth_index/
│   ├── {email_normalized} → userId
│   ├── {cpf_digits} → userId
│   └── {matricula_normalized} → userId
├── sessions/
│   └── {token} → {userId, role, unit, expiresAt}
├── units/
│   └── {unitName}/
│       ├── events/
│       ├── summary/
│       ├── readers/
│       └── books/
├── master_events/
├── reports/
└── backups/
```

## 🆘 Troubleshooting

**Erro: "PERMISSION_DENIED"**
- Verifique as regras em `firestore.rules`
- Certifique-se de estar autenticado

**Erro: "PROJECT_ID not found"**
- Rode `firebase use --add` novamente
- Verifique `.firebaserc`

**Erro: "Functions timeout"**
- Aumente timeout em `firebase.json`
- Verifique logs: `firebase functions:log`

## 📞 Suporte

Para erros específicos, consulte:
- [Firebase Docs](https://firebase.google.com/docs)
- [Cloud Functions Docs](https://cloud.google.com/functions/docs)
