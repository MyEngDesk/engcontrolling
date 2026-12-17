# Pokyny pro práci v repozitáři

- UI i komentáře jsou česky. Cílový uživatel je majitel / manažer malé inženýrské firmy.
- Next.js 16: `proxy.ts` místo middleware, `params` a `searchParams` jsou Promise. Dokumentace je v `node_modules/next/dist/docs`.
- Mutace dělej přes server actions; vždy filtruj `.eq('org_id', org.id)` a spoléhej i na RLS.
- Každá nová tabulka musí mít `org_id`, zapnuté RLS a test v `supabase/tests/rls.test.ts`.
- Výpočty patří do `src/lib/calc.ts` jako čisté funkce s testem.
- Změny schématu jen novou migrací v `supabase/migrations/` (neupravuj starší).
- Před commitem: `npx tsc --noEmit && npm test && npm run build`.
