import { ssrMark } from '@/lib/ssr-mark';

export function SsrMark({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={ssrMark.viewBox}
      width="635"
      height="435"
      aria-hidden="true"
      focusable="false"
    >
      <path d={ssrMark.body} fill="currentColor" fillRule="evenodd" />
      <path d={ssrMark.bolt} fill="#61409a" />
    </svg>
  );
}
