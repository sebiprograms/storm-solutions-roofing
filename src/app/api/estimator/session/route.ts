import { after } from 'next/server';
import { createEstimatorHandlers } from '@/lib/leads/http';

export const runtime = 'nodejs';
export const maxDuration = 60;
const handlers = createEstimatorHandlers({ env: process.env, schedule: after });

export async function GET(request: Request) {
  return handlers.session(request);
}
