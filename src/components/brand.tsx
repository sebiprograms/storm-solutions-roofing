import Link from 'next/link';
import { SsrMark } from './ssr-mark';
export function Brand() {
  return (
    <Link href="/" className="brand" aria-label="Storm Solutions Roofing & Construction home">
      <SsrMark className="brand-mark" />
      <span>
        STORM SOLUTIONS <small>ROOFING & CONSTRUCTION</small>
      </span>
    </Link>
  );
}
