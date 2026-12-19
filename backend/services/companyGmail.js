const crypto = require('node:crypto');
const nodemailer = require('nodemailer');
const Company = require('../models/Company');

function key() {
  const value = process.env.GMAIL_ENCRYPTION_KEY || '';
  return /^[a-f0-9]{64}$/i.test(value) ? Buffer.from(value, 'hex') : null;
}

// Bind the encrypted credential to this company and sender.
function encrypt(companyId, sender, password) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  cipher.setAAD(Buffer.from(JSON.stringify([companyId, sender])));
  const data = Buffer.concat([cipher.update(password, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}

function transport(user, pass) {
  return nodemailer.createTransport({
    host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass },
    connectionTimeout: 12000, greetingTimeout: 10000, socketTimeout: 30000,
    disableFileAccess: true, disableUrlAccess: true,
  });
}

async function companyTransport(companyId, sender) {
  const company = await Company.findOne({
    company_id: companyId, status: 'active', gmail_sender: sender,
  }).select('+gmail_secret');
  if (!company?.gmail_secret || !key()) return null;
  const data = Buffer.from(company.gmail_secret, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), data.subarray(0,12));
  decipher.setAuthTag(data.subarray(12,28));
  decipher.setAAD(Buffer.from(JSON.stringify([companyId, sender])));
  const password = Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]);
  return transport(sender, password.toString('utf8'));
}

function getSender(req, res) {
  res.json({ sender: req.company.gmail_sender, available: Boolean(key()) });
}

async function updateSender(req, res, next) {
  const companyId = req.company.company_id;
  const sender = req.method === 'DELETE' ? '' : String(req.body?.sender || '').trim().toLowerCase();
  let changes = { $set: { gmail_sender: '' }, $unset: { gmail_secret: 1 } };
  if (req.method !== 'DELETE') {
    if (!key()) return res.status(503).json({ message: 'The server needs a Gmail encryption key.' });
    const password = String(req.body?.appPassword || '').replace(/\s/g, '');
    if (sender.length > 254 || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(sender)
        || !/^[a-z0-9]{16}$/i.test(password)) {
      return res.status(400).json({ message: 'Enter your Gmail address and 16-character Google App Password.' });
    }
    try {
      await transport(sender, password).verify();
    } catch (err) {
      return err.code === 'EAUTH'
        ? res.status(400).json({ message: 'Gmail rejected the sign-in. Check the address and Google App Password.' })
        : res.status(502).json({ message: 'Could not connect to Gmail. Try again later.' });
    }
    changes = { $set: { gmail_sender: sender, gmail_secret: encrypt(companyId, sender, password) } };
  }
  try {
    const result = await Company.updateOne({ company_id: companyId, status: 'active' }, changes);
    if (!result.matchedCount) return res.status(409).json({ message: 'Company is no longer active.' });
    return res.json({ sender, available: Boolean(key()) });
  } catch (error) {
    return next(error);
  }
}

module.exports = { getSender, updateSender, companyTransport };
