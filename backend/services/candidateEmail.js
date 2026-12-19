const { companyTransport } = require('./companyGmail');
const CV = require('../models/CV');

async function emailCandidate(req, res, next) {
  const { subject, message } = req.body || {};
  if (typeof subject !== 'string' || !subject.trim() || subject.length > 180 || /[\r\n]/.test(subject)
      || typeof message !== 'string' || !message.trim() || message.length > 10000) {
    return res.status(400).json({ message: 'Enter a subject and message within the character limits.' });
  }
  let candidate;
  try {
    candidate = await CV.findOne({
      job_id: req.job.job_id, cv_id: req.params.candidateId, anonymized_at: null,
    }).select('candidate_email').lean();
  } catch (error) {
    return next(error);
  }
  if (!candidate) return res.status(404).json({ message: 'Application not found.' });
  const address = candidate.candidate_email || '';
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(address)) {
    return res.status(400).json({ message: 'No valid email address for this applicant.' });
  }
  const sender = req.company.gmail_sender;
  if (!sender) return res.status(503).json({ message: 'Connect your company Gmail in Settings.' });
  if (req.body.sender !== sender) return res.status(409).json({ message: 'The sender changed. Reload Rankings before sending.' });
  try {
    const transport = await companyTransport(req.company.company_id, sender);
    if (!transport) return res.status(503).json({ message: 'Check your Gmail connection in Settings.' });
    await transport.sendMail({
      from: { name: req.company.name, address: sender },
      to: { address }, subject: subject.trim(), text: message.trim(),
    });
    return res.json({ message: 'Email accepted by the mail server.' });
  } catch (error) {
    if (error.code === 'EAUTH') return res.status(502).json({ message: 'Reconnect Gmail in Settings before sending.' });
    return res.status(502).json({ message: 'Could not confirm sending. Check your mail service before retrying.' });
  }
}

module.exports = { emailCandidate };
