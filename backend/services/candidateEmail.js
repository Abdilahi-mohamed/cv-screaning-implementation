const nodemailer = require('nodemailer');
const CV = require('../models/CV');

const emailConfigured = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASSWORD);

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
  if (!emailConfigured()) return res.status(503).json({ message: 'SMTP is not configured. Use your email app.' });
  try {
    const port = Number(process.env.SMTP_PORT || 587);
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST, port, secure: port === 465, requireTLS: true,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
    });
    await transport.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: { address }, subject: subject.trim(), text: message.trim(),
    });
    return res.json({ message: 'Email accepted by the mail server.' });
  } catch {
    return res.status(502).json({ message: 'Could not confirm sending. Check your mail service before retrying.' });
  }
}

module.exports = { emailConfigured, emailCandidate };
