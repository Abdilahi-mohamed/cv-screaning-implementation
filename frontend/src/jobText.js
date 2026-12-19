// Older jobs copied the description's text into responsibilities.
export function jobResponsibilities(job) {
  if (!job?.responsibilities) return '';
  const normalize = html => new DOMParser().parseFromString(html || '', 'text/html').body.textContent.replace(/\s+/g, '');
  return normalize(job.description) === normalize(job.responsibilities)
    ? '' : job.responsibilities;
}
