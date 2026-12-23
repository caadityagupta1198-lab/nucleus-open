export default function NucleusWordmark({ className = '' }) {
  return (
    <span className={`nucleus-wordmark ${className}`} aria-label="Naitya Portal">
      <span className="nu" aria-hidden="true">Naitya</span>
      <span className="cleus" aria-hidden="true" style={{ marginLeft: 5 }}>Portal</span>
    </span>
  )
}
