import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import './globals.css';
const display=localFont({src:'../../public/fonts/barlow-condensed-latin-700.woff2',weight:'700',variable:'--font-display',display:'swap'});
const body=localFont({src:'../../public/fonts/manrope-latin-variable.woff2',weight:'400 700',variable:'--font-body',display:'swap'});
export const metadata: Metadata = { title: 'Storm Solutions Roofing & Construction', description: 'Standing seam metal roofing, asphalt shingles, roof inspections and repairs. Talk to Storm Solutions about your roof.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className={`${display.variable} ${body.variable}`}><body><a className="skip-link" href="#main">Skip to content</a><Header/>{children}<Footer/></body></html>;
}
