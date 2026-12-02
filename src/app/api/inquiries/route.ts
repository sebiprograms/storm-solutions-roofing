import { createInquiryHandler } from '@/lib/inquiries';

export const runtime = 'nodejs';

const handleInquiry = createInquiryHandler({ env: process.env });

export async function POST(request: Request) {
  return handleInquiry(request);
}
