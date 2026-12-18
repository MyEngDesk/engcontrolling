# EngControlling

Controlling pro malé inženýrské firmy (2–30 lidí): ekonomika projektů, vytížení lidí, výkazy hodin podle projektu a disciplíny, náklady (software, školení, režie), fakturace po milnících nebo měsíčně a plánování kapacit.

**Technologie:** Next.js 16 (App Router, server actions) · Supabase (Postgres, přihlášení, Row Level Security) · hosting Vercel.

## Co aplikace umí

| Záložka | Obsah |
|---|---|
| Přehled | výsledek firmy, marže, vytížení proti cíli, realizovaná sazba vs. bod zvratu, výnosy a náklady po měsících, projekty v riziku |
| Projekty | fixní cena i T&M, rozpočet hodin podle disciplín, % hotovo, odhad marže na konci, milníky fakturace |
| Lidé a vytížení | HPP / OSVČ / DPP, náklad na hodinu z mzdy a odvodů, měsíční mapa vytížení |
| Plánování | 6 měsíců dopředu: naplánované hodiny vs. kapacita, volná kapacita, nenaplánované hodiny projektů |
| Výkaz hodin | týdenní mřížka, kopírování minulého týdne, import CSV z docházky |
| Náklady | jednorázové i opakované (měsíčně / ročně rozpočítané), režie nebo přímo na projekt |
| Fakturace | plán fakturace, vystavení faktury z milníku jedním klikem, splatnost |
| Reporty | report pro vedení (9 grafů: výsledek a kumulovaný výsledek, vytížení vs. cíl, sazba vs. bod zvratu, klienti, příspěvek projektů, struktura hodin, disciplíny, stáří pohledávek; zásoba práce a nabídky; tisk do PDF), analýza dat (kontingenční tabulka: řádky × sloupce × ukazatel s filtry a hotovými dotazy), exporty CSV pro Excel |
| Nastavení | odvody, cílové vytížení, vlastní disciplíny a kategorie nákladů |

## Role a přístupy

Každá firma má data oddělená. Přístup hlídá přímo databáze (RLS), ne jen aplikace:

- **owner** (majitel): vše včetně nastavení firmy a členů,
- **manager**: vše kromě správy členů,
- **employee**: jen vlastní výkaz hodin; nevidí mzdy, ceny zakázek ani cizí hodiny.

Testy přístupů: `supabase/tests/rls.test.ts` (běží na Postgresu v paměti, bez Supabase).

## Spuštění

1. Založte projekt na [supabase.com](https://supabase.com) (stačí bezplatný tarif).
2. V Supabase → SQL Editor spusťte `supabase/migrations/20261217000000_init.sql`
   (nebo `supabase db push` přes Supabase CLI).
3. Zkopírujte `.env.example` do `.env.local` a doplňte URL a publishable key z Supabase → Project Settings → API.
4. Lokálně:
   ```bash
   npm install
   npm run dev      # http://localhost:3000
   npm test         # výpočty + přístupová práva
   ```
5. Nasazení: importujte repozitář do [Vercel](https://vercel.com), nastavte stejné proměnné prostředí. V Supabase → Authentication → URL Configuration přidejte adresu aplikace.

## Jak se počítá

- **Výnos:** T&M = hodiny × sazba; fixní cena = cena × hodiny v období / max(rozpočet hodin, odpracováno).
- **Náklady:** mzdy HPP s odvody v plné výši, OSVČ a DPP podle hodin, režijní a přímé náklady.
- **Vytížení:** fakturovatelné hodiny / kapacita (pracovní dny bez českých svátků × úvazek).
- **Bod zvratu:** všechny náklady / fakturovatelné hodiny. Realizovaná sazba musí být nad ním.
- **Marže fixní zakázky:** (cena − náklady dosud / % hotovo) / cena, před režií.
- Aktuální měsíc se počítá poměrně do dneška.

Logika je v `src/lib/calc.ts` (čisté funkce, testy v `src/lib/calc.test.ts`).

## Struktura

```
supabase/migrations/   schéma, RLS, funkce create_org a timesheet_projects
supabase/tests/        testy přístupových práv
src/lib/               výpočty, kalendář, připojení k Supabase, načítání dat
src/app/(app)/         obrazovky aplikace
src/app/login, onboarding, auth/callback
docs/prototyp.html     původní klikací prototyp (zadání)
```

## Další kroky

- pozvánky uživatelů (manažer, zaměstnanec) a propojení účtu se zaměstnancem,
- portál pro zaměstnance (jen vlastní výkaz, schvalování týdnů),
- napojení na docházkové systémy přes API (`time_entries.source = 'api'`, `ext_id` pro párování),
- předplatné (Stripe) a ukázková data pro nové firmy.
