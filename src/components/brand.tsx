import Link from 'next/link';
export function Brand() {
  return (
    <Link href="/" className="brand" aria-label="Storm Solutions Roofing & Construction home">
      <span className="brand-mark" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span>
        STORM SOLUTIONS <small>ROOFING & CONSTRUCTION</small>
      </span>
    </Link>
  );
}
