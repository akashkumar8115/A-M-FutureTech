import { SHEET_NAMES } from '@/lib/constants';
import { appendToSheet } from '@/lib/google-sheets';
import { saveSubmission, type SubmissionType } from '@/lib/submissions';
import { resolvedBudget } from '@/lib/schemas';
import type { ContactPayload } from '@/lib/schemas';

export async function submitEnquiry(type: Extract<SubmissionType, 'contact' | 'quote'>, data: ContactPayload) {
  const budget = resolvedBudget(data.projectBudget, data.customBudget);
  const submittedAt = new Date().toISOString();
  const sheetName = type === 'quote' ? SHEET_NAMES.quote : SHEET_NAMES.contact;
  const values = {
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

  await appendToSheet(sheetName, values, { requireSuccess: true });
  await saveSubmission(type, values);

}
