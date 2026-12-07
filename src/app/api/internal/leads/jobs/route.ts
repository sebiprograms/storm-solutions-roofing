import { createInternalLeadHandlers } from '@/lib/leads/http';

export const runtime = 'nodejs';
export const maxDuration = 60;
const handlers = createInternalLeadHandlers({ env: process.env });

export async function GET(request: Request) {
  return handlers.jobs(request);
}

export async function POST(request: Request) {
  return handlers.jobs(request);
}

export async function HEAD(request: Request) {
  const response = await handlers.jobs(request);
  return new Response(null, { status: response.status, headers: response.headers });
}
