import { createEstimatorHandlers } from '@/lib/leads/http';

export const runtime = 'nodejs';
export const maxDuration = 10;
const handlers = createEstimatorHandlers({ env: process.env });

export async function GET(request: Request) {
  return handlers.addresses(request);
}
