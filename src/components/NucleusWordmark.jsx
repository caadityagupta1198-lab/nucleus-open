export default function NucleusWordmark({ className = '' }) {
  return (
    <span className={`nucleus-wordmark ${className}`} aria-label="nucleus">
      <span className="nu" aria-hidden="true">nu</span>
      <span className="cleus" aria-hidden="true">cleus</span>
    </span>
  )
}
