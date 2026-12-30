# Superball MT

Jogo de futebol 3D estilo clássico com clubes amadores de Mato Grosso. Construído com **React 18**, **TypeScript**, **Vite**, **Three.js / React Three Fiber**, **Zustand**, **Supabase**, **WebRTC P2P**, **PWA** e **Electron**.

## Scripts

```bash
npm install          # Instala dependências
npm run dev          # Servidor de desenvolvimento (http://localhost:5173)
npm run build        # Checagem TypeScript + build de produção (dist/)
npm run preview      # Prévia local do build
npm run test:sim     # Testes unitários da física e regras (src/game/sim)
npm run electron:dev # Executa app desktop em modo dev
npm run electron:build # Gera instalador Windows (release/)
```

## Variáveis de Ambiente

Copie `.env.example` para `.env` e preencha:

- `VITE_SUPABASE_URL` — URL do projeto Supabase
- `VITE_SUPABASE_ANON_KEY` — Chave pública/anon do Supabase
- `VITE_TURN_URL` *(opcional)* — Servidor TURN para conexões WebRTC P2P atrás de CGNAT/NAT restrito
- `VITE_TURN_USERNAME` / `VITE_TURN_CREDENTIAL` *(opcional)*

## Banco de Dados (Supabase)

- Schema base: `supabase/schema.sql`
- Migração de segurança (RLS estrito por `auth.uid()`, view `public_leaderboard` sem PII, RPC atômica `record_match_result` e colunas de pênaltis): `supabase/migrations/001_security_hardening.sql`

## Controles

- **Teclado (P1):** `WASD`/`Setas` mover • `E` correr • `Espaço`/`X` passe/bote/carrinho • `Shift`/`K` chute • `F`/`Z` cruzamento • `G` lançamento • `T` tabelinha (1-2) • `V` drible • `Q` trocar jogador • `C` câmera • `P`/`Esc` pausa
- **Teclado (P2 local em 1P vs 2P):** `M`/`Num0` passe • `,`/`Num1` chute • `.`/`Num2` cruzamento • `;`/`Num4` lançamento • `/`/`Num3` trocar
- **Controle USB/Bluetooth:** Analógico/D-Pad mover • `R1`/`R2` correr • `L1` trocar • `L2` drible • `Select` câmera • `Start` pausa • botões de ação respeitam o preset (`Padrão PS/Xbox` ou `PES Clássico`)
- **Mobile:** Analógico virtual (borda externa corre) + diamante PS2 + botões `1-2` e `⇄`
