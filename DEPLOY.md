# 🚀 GUIA DE DEPLOYMENT PARA FIREBASE

## Resumo Rápido

```
1. Configure Firebase (5 min)
2. Adicione credenciais (5 min)
3. Instale dependências (2 min)
4. Deploy funções (5 min)
5. Deploy app (3 min)
6. Teste (2 min)
Total: ~20 minutos ⏱️
```

---

## ✅ CHECKLIST: O QUE FAZER AGORA

### [ ] Passo 1: Criar Projeto Firebase

1. Vá para https://console.firebase.google.com
2. Clique "Criar projeto"
3. Nome: `sigap` ou similar
4. Selecione país
5. Crie o projeto (aguarde 1-2 min)

**Resultado esperado:**
```
✓ Projeto criado
✓ URL: https://console.firebase.google.com/project/seu-projeto-id
```

---

### [ ] Passo 2: Ativar Serviços Necessários

No Firebase Console:

#### 2a. Firestore Database
1. Painel → Firestore Database
2. "Criar banco de dados"
3. Modo: "Iniciar em modo teste"
4. Região: `us-central1`
5. "Criar"

#### 2b. Cloud Functions
- Será ativado automaticamente

#### 2c. Authentication
1. Painel → Authentication
2. "Começar"
3. Email/Senha → "Ativar"
4. Salvar

#### 2d. Hosting
1. Painel → Hosting
2. "Começar"
3. Firebase CLI será necessário

---

### [ ] Passo 3: Obter Credenciais

No Firebase Console → Configurações do Projeto:

1. Clique em "</>" (Web App)
2. Copie o objeto `firebaseConfig`:

```javascript
{
  apiKey: "AIzaSyD...",
  authDomain: "seu-projeto.firebaseapp.com",
  projectId: "seu-projeto",
  storageBucket: "seu-projeto.appspot.com",
  messagingSenderId: "123456789",
  appId: "1:123456789:web:abcd123..."
}
```

---

### [ ] Passo 4: Configurar Arquivo `.env.production`

Na raiz do projeto, crie/edite `.env.production`:

```env
FIREBASE_PROJECT_ID=seu-projeto
FIREBASE_API_KEY=AIzaSyD...
FIREBASE_AUTH_DOMAIN=seu-projeto.firebaseapp.com
FIREBASE_DATABASE_URL=https://seu-projeto.firebaseio.com
FIREBASE_STORAGE_BUCKET=seu-projeto.appspot.com
FIREBASE_MESSAGING_SENDER_ID=123456789
FIREBASE_APP_ID=1:123456789:web:abc123...
APP_URL=https://seu-projeto.web.app
```

**⚠️ IMPORTANTE**: Não faça commit deste arquivo!

---

### [ ] Passo 5: Instalar Firebase CLI

```bash
# Se não tiver
npm install -g firebase-tools

# Verificar instalação
firebase --version
# Deve retornar: firebase-tools/13.x.x (ou similar)
```

---

### [ ] Passo 6: Login no Firebase

```bash
firebase login

# Você será redirecionado para navegador
# Faça login com sua conta Google
# Autorize o Firebase CLI
```

---

### [ ] Passo 7: Configurar Projeto Local

```bash
# Na pasta raiz do projeto
firebase use --add

# Selecione seu projeto da lista
# Example: seu-projeto (seu-projeto)
```

**Resultado esperado:**
```
✓ Firebase project set to seu-projeto
✓ .firebaserc atualizado
```

---

### [ ] Passo 8: Instalar Dependências

```bash
# Instalar tudo de uma vez
npm run install-all

# Ou manualmente:
npm install                    # dependências raiz
cd functions-firebase
npm install                    # dependências funções
cd ..
```

**Resultado esperado:**
```
✓ node_modules criado
✓ functions-firebase/node_modules criado
```

---

### [ ] Passo 9: Deploy de Funções

```bash
npm run firebase:deploy:functions

# Ou manualmente:
firebase deploy --only functions
```

**Resultado esperado:**
```
✔ functions[api]: Successful
Resources created:
  - projects/seu-projeto/locations/us-central1/functions/api

Function details:
  Name: api
  Status: ACTIVE
  Trigger: https URL
  URL: https://us-central1-seu-projeto.cloudfunctions.net/api
```

---

### [ ] Passo 10: Deploy do Hosting

```bash
npm run firebase:deploy:hosting

# Ou manualmente:
firebase deploy --only hosting
```

**Resultado esperado:**
```
✔ hosting[seu-projeto]: files uploaded successfully
Hosting URL: https://seu-projeto.web.app
```

---

### [ ] Passo 11: Deploy do Firestore Rules

```bash
firebase deploy --only firestore

# Ou: npm run firebase:deploy:firestore
```

**Resultado esperado:**
```
✔ firestore: rules uploaded successfully
```

---

### [ ] Passo 12: Testar em Produção

Acesse: **https://seu-projeto.web.app**

Faça login:
- Email: `hudsonsantosdonascimento@gmail.com`
- Senha: `Hd_030506`

Verifique:
- [ ] Login funciona
- [ ] Acesso ao app
- [ ] Dados carregam

---

## ⚡ TUDO DE UMA VEZ (Quick Deploy)

```bash
# 1. Setup
firebase login
firebase use --add

# 2. Install
npm run install-all

# 3. Deploy everything
firebase deploy

# Aguarde ~2-3 minutos

# 4. Resultado
echo "✓ App online em: https://seu-projeto.web.app"
echo "✓ API em: https://us-central1-seu-projeto.cloudfunctions.net/api"
```

---

## 🔄 REDEPLOY (Após Mudanças)

Toda vez que mudar código:

```bash
# Deploy apenas funções
firebase deploy --only functions

# Deploy apenas UI
firebase deploy --only hosting

# Deploy tudo
firebase deploy
```

---

## 🚨 DEBUGGING

### Ver logs de funções

```bash
npm run firebase:logs

# Ou no Firebase Console:
# Console → Cloud Functions → Logs
```

### Ver logs de hospedagem

```bash
firebase hosting:logs

# File: logs/hosting.log
```

### Ver status do projeto

```bash
firebase status
```

### Emuladores localmente

```bash
npm run firebase:serve

# Acesse: http://localhost:8000
# Emulator UI: http://localhost:4000
```

---

## 📦 VARIÁVEIS DE AMBIENTE

### `.env.production` (Produção)
```env
FIREBASE_PROJECT_ID=seu-projeto
FIREBASE_API_KEY=...
# Não fazer commit!
```

### `.env.local` (Desenvolvimento)
```env
FIREBASE_PROJECT_ID=seu-projeto
VITE_EMULATOR_HOST=localhost
VITE_EMULATOR_FIRESTORE_PORT=8080
```

---

## 🔐 SEGURANÇA NA PRODUÇÃO

Antes de colocar em produção:

1. **Regras Firestore**
   - Revise `firestore.rules`
   - Adapte para suas necessidades
   - Deploy: `firebase deploy --only firestore`

2. **Cloud Functions**
   - Revise autenticação em cada função
   - Adicione rate limiting se necessário
   - Teste com dados reais

3. **Hosting**
   - HTTPS habilitado automaticamente ✓
   - Security headers configurados ✓
   - Cache estratégico (-policy: cache-control)

4. **API Keys**
   - Não publique em código!
   - Use `.env.production` com `.gitignore`
   - Considere usar Application Restrictions no Firebase

---

## 📊 ESTRUTURA DO FIRESTORE

Após deploy, seu Firestore terá:

```
Collections:
├── users/
│   └── {userId} - Dados de usuários
├── sessions/
│   └── {token} - Sessions ativas
├── auth_index/
│   └── {email/cpf} - índices de autenticação
├── master_events/
│   └── {eventId} - Eventos do sistema
└── units/
    └── {unitName}/
        ├── events/
        ├── readers/
        └── books/
```

---

## 🧪 VALIDAÇÃO PÓS-DEPLOY

```bash
# Health check
curl https://seu-projeto.web.app/api/health

# Expected:
# {"ok":true,"status":"health_check_ok",...}
```

---

## 📞 PROBLEMAS COMUNS

| Problema | Solução |
|----------|---------|
| "Firebase project not found" | `firebase use --add` |
| "PERMISSION_DENIED" | Deploy firestore rules de novo |
| "Functions timeout" | Aumentar timeout em firebase.json |
| "Cannot find module" | `npm run install-all` |
| "API returns 401" | Verificar credenciais `.env.production` |

---

## ✅ PRÓXIMOS PASSOS

1. ✓ Deploy inicial concluído
2. → Migrar dados: `npm run migrate:postgres-to-firestore`
3. → Configurar custom domain (opcional)
4. → Setup backups: Firestore → Exportações
5. → Monitorar: Firebase Console → Monitoring

---

**🎉 Parabéns! Seu SiGAP está no Firebase!**

App: https://seu-projeto.web.app
Console: https://console.firebase.google.com/project/seu-projeto
