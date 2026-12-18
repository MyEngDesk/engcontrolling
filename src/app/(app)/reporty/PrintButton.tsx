'use client'
export default function PrintButton() {
  return <button type="button" className="s" onClick={() => window.print()}>Tisk / uložit jako PDF</button>
}
