import { createInquiryHandler } from '@/lib/inquiries';
import { getLeadService } from '@/lib/leads/service';
import { after } from 'next/server';

export const runtime = 'nodejs';

const handleInquiry = createInquiryHandler({
  env: process.env,
  onSaved: () =>
    after(async () => {
      try {
        await (await getLeadService()).processOutbox();
      } catch {
        // Persisted jobs remain available to the authenticated retry worker.
      }
    }),
});

export async function POST(request: Request) {
  return handleInquiry(request);
}
