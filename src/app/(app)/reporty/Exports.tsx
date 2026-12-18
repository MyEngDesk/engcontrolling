const FILES: [string, string, string][] = [
  ['hodiny', 'Hodiny – podrobně', 'Měsíc, člověk, projekt, klient, disciplína, hodiny, výnos a náklad práce. Ideální pro kontingenční tabulky v Excelu.'],
  ['projekty', 'Projekty – stav a ekonomika', 'Všechny zakázky: rozpočet a čerpání hodin, % hotovo, výnos v období, odhad marže, vyfakturováno, nevyfakturováno.'],
  ['lide', 'Lidé – vytížení', 'Kapacita, vykázané, fakturovatelné, interní hodiny a absence za období; vytížení a náklad na hodinu.'],
  ['mesice', 'Firma po měsících', 'Výnosy, mzdy, režie, přímé náklady, výsledek, vytížení, realizovaná sazba a bod zvratu po měsících.'],
  ['naklady', 'Náklady', 'Náklady rozpočítané do měsíců období podle kategorie, dodavatele a projektu.'],
  ['faktury', 'Faktury', 'Všechny vystavené faktury se stavem úhrady a dny po splatnosti.'],
]

export default function Exports({ from, to, keep }: { from: string; to: string; keep: string }) {
  return (
    <>
      <p className="note">Soubory CSV se otevřou přímo v Excelu (středník, desetinná čárka, diakritika). Data jsou za zvolené období {from} až {to}; faktury vždy všechny.</p>
      <div className="dl">
        {FILES.map(([k, t, desc]) => (
          <a key={k} href={`/reporty/export?kind=${k}${keep ? '&' + keep : ''}`} download>
            <b>{t}</b><span className="note">{desc}</span>
          </a>
        ))}
      </div>
    </>
  )
}
