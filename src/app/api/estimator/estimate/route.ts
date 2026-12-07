import { after } from 'next/server';
import { createEstimatorHandlers } from '@/lib/leads/http';

export const runtime = 'nodejs';
export const maxDuration = 60;
const handlers = createEstimatorHandlers({ env: process.env, schedule: after });

export async function POST(request: Request) {
  return handlers.estimate(request);
}
