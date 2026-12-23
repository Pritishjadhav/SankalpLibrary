import type { EnquiryApiResponse, EnquiryFormValues } from '../types/enquiry';

export async function submitEnquiry(
  payload: EnquiryFormValues,
): Promise<EnquiryApiResponse> {
  const response = await fetch('/api/enquiry', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });

  let data: EnquiryApiResponse | null = null;
  try {
    data = (await response.json()) as EnquiryApiResponse;
  } catch {
    data = null;
  }

  if (!response.ok) {
    throw new Error(
      data?.message ||
        'We could not submit your enquiry right now. Please try again or contact us directly.',
    );
  }

  if (!data?.success) {
    throw new Error(
      data?.message || 'Submission could not be completed. Please try again.',
    );
  }

  return data;
}
