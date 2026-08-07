# Portus

Osobní investiční dashboard — agreguje **Trading 212**, **Coinmate (BTC)** a
**Fingood (P2B půjčky)**, s market explorerem nad daty z **Financial Modeling Prep**.

> ⚠️ **Určeno pro soukromé použití jedním uživatelem. Nikdy nenasazuj veřejně bez
> přihlášení** — jinak je tvoje kompletní finanční situace na internetu.

Stack: Next.js (App Router) + TypeScript, Tailwind, Recharts, Supabase (Postgres +
Auth), hostováno na Vercelu (cron zdarma). Base měna je **CZK**.

---

## Rychlý start (lokálně)

```bash
npm install
cp .env.example .env.local   # doplň hodnoty (viz níže)
npm run dev
```

Bez vyplněného Supabase se app spustí a zobrazí výzvu k nastavení místo pádu.

### 1. Supabase projekt

1. Vytvoř projekt na [supabase.com](https://supabase.com).
2. Spusť migraci `supabase/migrations/0001_init.sql` (SQL Editor nebo Supabase CLI).
   Vytvoří všechny tabulky ze specifikace §3 a zapne RLS.
3. Do `.env.local` doplň `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   a `SUPABASE_SERVICE_ROLE_KEY` (Project Settings → API).

### 2. Jeden uživatel (auth)

Není žádná registrace. Vytvoř **jediný** účet ručně: Supabase → Authentication →
Users → *Add user* (email + heslo). Tím se přihlásíš na `/login`.

### 3. API klíče (read-only!)

| Zdroj | Env | Oprávnění |
|---|---|---|
| Trading 212 | `T212_API_KEY` + `T212_API_SECRET` | **jen read** (account, portfolio, history) — ne order |
| Coinmate | `COINMATE_*` | read-only — **ne** withdrawal |
| FMP | `FMP_API_KEY` | free tier stačí pro EOD data |

Klíče žijí **jen v env proměnných na serveru**, nikdy jako `NEXT_PUBLIC_*`. `.env.local`
je v `.gitignore` — zkontroluj to před prvním pushem.

> **Pozn. k Trading 212 auth:** autentizace je HTTP Basic z **key id + secret** —
> `Authorization: Basic base64(KEY_ID:SECRET)` (spec §2.1, ověřeno: samotné key id
> vrací 401, dvojice vrací 200). Obě části vygeneruješ v T212 → Settings → API (Beta).

---

## Cron (Vercel)

`vercel.json` definuje tři denní joby (časy v UTC):

| Job | Čas (UTC) | Co dělá |
|---|---|---|
| `/api/cron/fx` | 15:00 | Stáhne denní kurzy ČNB → `fx_rates` |
| `/api/sync/t212` | 18:00 | Read-only pull z T212 → `trades` + `quote_cache` |
| `/api/cron/snapshot` | 20:00 | Denní snapshot hodnoty portfolia → `portfolio_snapshots` |

Pořadí je záměrné: kurzy → sync → snapshot. **Snapshot spusť hned první den** — žádné
API ti nedá historickou hodnotu portfolia zpětně, takže každý den odkladu je navždy
ztracený datový bod (spec §3).

Nastav `CRON_SECRET` v env; Vercel ho posílá jako `Authorization: Bearer …` a
cron endpointy jinou autentizaci nepustí. Manuální sync jde spustit i z `/settings`.

---

## Struktura

```
src/
  app/
    (app)/            přihlášené stránky (dashboard, portfolio, crypto, fingood, market, settings)
    api/sync/t212     read-only pull z T212 (POST z UI, GET z cronu)
    api/cron/fx       denní kurzy ČNB
    api/cron/snapshot denní snapshot portfolia
    login/            single-account login
  lib/
    t212.ts           typovaný T212 klient (retry, backoff na 429)
    portfolio.ts      Ø nákup, FIFO, nerealizované %
    xirr.ts           money-weighted return
    fingood.ts        metriky půjček (XIRR, ne „% od ceny")
    cnb.ts / fx.ts    kurzy ČNB a přepočet na CZK
    fmp.ts            Financial Modeling Prep klient
    valuation.ts      ocenění portfolia z DB (sdílí dashboard i snapshot cron)
  components/         UI kit (dark bento), grafy, tabulky
supabase/migrations/  SQL schema + RLS
```

---

## Stav podle fází (spec §9)

- **Fáze 0 (hotovo):** scaffold, auth, T212 read-only sync, dashboard s celkovou
  hodnotou a pozicemi, dark bento layout, cron na snapshoty + FX.
- **Fáze 1:** Coinmate sync (ruční formulář už je), Fingood CRUD (hotovo), FX přepočet
  (hotovo), koláč alokace (hotovo).
- **Fáze 2:** FMP top 15 S&P 500 na dashboardu, plné filtry v market exploreru.
- **Fáze 3:** detail firmy — kompletní výkazy, poměry, cenový graf; historický graf
  hodnoty portfolia; polish.

Coinmate klient (`/api/sync/coinmate`, monotónní nonce v `sync_state.last_nonce`) je
připravené místo v datovém modelu, ale samotný sync ještě není napojený.
