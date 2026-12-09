import { randomUUID } from 'crypto';
import { SHEET_NAMES } from '@/lib/constants';
import { appendToSheet } from '@/lib/google-sheets';
import { saveSubmission, type SubmissionType } from '@/lib/submissions';
import { resolvedBudget } from '@/lib/schemas';
import type { ContactPayload } from '@/lib/schemas';

export async function submitEnquiry(
  type: Extract<SubmissionType, 'contact' | 'quote'>,
  data: ContactPayload,
  submissionId: string = randomUUID(),
) {
  const budget = resolvedBudget(data.projectBudget, data.customBudget);
  const submittedAt = new Date().toISOString();
  const sheetName = type === 'quote' ? SHEET_NAMES.quote : SHEET_NAMES.contact;
  const values = {
    ...(type === 'quote' ? { 'Submission ID': submissionId } : {}),
    'Submitted At': submittedAt,
    'Full Name': data.fullName,
    'Job Title': data.jobTitle || '',
    'Company Name': data.companyName,
    Email: data.email,
    Phone: data.phone || '',
    Website: data.website || '',
    'Service Required': data.serviceRequired,
    'Project Budget': budget,
    Timeline: data.timeline,
    'How Heard': data.howHeard || '',
    'Project Details': data.projectDetails,
    Consent: data.consent ? 'Yes' : 'No',
  };

  console.info('[QUOTE] Google Sheets append started', { submissionId, operation: 'google_sheets_append' });
  await appendToSheet(sheetName, values, { requireSuccess: true });
  console.info('[QUOTE] Google Sheets append successful', { submissionId, operation: 'google_sheets_append' });

  console.info('[QUOTE] Optional operation started', { submissionId, operation: 'local_admin_notification' });
  try {
    await saveSubmission(type, values);
  } catch (error) {
    console.error('[QUOTE] Optional operation failed', {
      submissionId,
      operation: 'local_admin_notification',
      errorName: error instanceof Error ? error.name : 'UnknownError',
      errorMessage: error instanceof Error ? error.message : 'Unknown error',
    });
  }
  return { submissionId };
}
