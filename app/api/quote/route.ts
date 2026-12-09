import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { jsonError, jsonSuccess, readJsonBody } from '@/lib/api';
import { quoteSchema, firstZodError } from '@/lib/schemas';
import { submitEnquiry } from '@/lib/submit-enquiry';

export const runtime = 'nodejs';
export const maxDuration = 30;

export async function POST(request: Request) {
  let stage = 'request_received';
  let submissionId = 'unassigned';
  try {
    console.info('[QUOTE] Request received', { operation: stage });
    const body = await readJsonBody(request);
    if (!body) return jsonError('Invalid request body.');
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      return jsonError('Invalid request body.');
    }

    const requestBody = body as Record<string, unknown>;
    const requestedId = requestBody.submissionId;
    if (requestedId !== undefined && (typeof requestedId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestedId))) {
      return jsonError('Invalid submission ID.');
    }
    submissionId = typeof requestedId === 'string' ? requestedId : randomUUID();

    const parsed = quoteSchema.safeParse({
      fullName: '',
      companyName: '',
      email: '',
      serviceRequired: '',
      projectBudget: '',
      timeline: '',
      projectDetails: '',
      consent: false,
      ...requestBody,
    });
    if (!parsed.success) return jsonError(firstZodError(parsed.error));

    stage = 'validation_completed';
    console.info('[QUOTE] Validation completed', { submissionId, operation: stage });
    stage = 'google_sheets_append';
    const result = await submitEnquiry('quote', parsed.data, submissionId);
    stage = 'response_success';
    console.info('[QUOTE] Final response: success', { submissionId, operation: stage });
    return jsonSuccess('Your quote request has been submitted successfully.', { submissionId: result.submissionId });
  } catch (error) {
    console.error('[QUOTE] Request failed', {
      submissionId,
      operation: stage,
      errorName: error instanceof Error ? error.name : 'UnknownError',
      errorMessage: error instanceof Error ? error.message : 'Unknown error',
    });
    return NextResponse.json(
      { success: false, message: 'Unable to submit quote request right now.' },
      { status: 500 },
    );
  }
}
