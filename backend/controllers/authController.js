const mongoose = require('mongoose');
const crypto = require('crypto');
const Company = require('../models/Company');
const PaymentRegistration = require('../models/PaymentRegistration');
const Session = require('../models/Session');
const User = require('../models/User');
const { createSession, hashPassword, hashSessionToken, verifyPassword } = require('../services/authService');
const { readCookie } = require('../middleware/authMiddleware');

const cookieOptions = (maxAge) => [
  'Path=/',
  'HttpOnly',
  `SameSite=${process.env.NODE_ENV === 'production' ? 'None' : 'Lax'}`,
  `Max-Age=${Math.max(0, Math.floor(maxAge / 1000))}`,
  process.env.NODE_ENV === 'production' ? 'Secure' : '',
].filter(Boolean).join('; ');

const cookieName = (role) => role === 'owner' ? 'cv_owner_session' : 'cv_hr_session';

const appendCookie = (res, cookie) => {
  const existing = res.getHeader('Set-Cookie');
  res.setHeader('Set-Cookie', existing
    ? [...(Array.isArray(existing) ? existing : [existing]), cookie]
    : cookie);
};

const setSessionCookie = (res, token, expiresAt, role) => {
  appendCookie(res, `${cookieName(role)}=${encodeURIComponent(token)}; ${cookieOptions(expiresAt.getTime() - Date.now())}`);
};

const clearSessionCookie = (res, role) => {
  appendCookie(res, `${cookieName(role)}=; ${cookieOptions(0)}`);
};

const login = (role) => async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ message: 'Sign-in requires the configured database. Please try again when the database is available.' });
    }
    const username = String(req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!username || !password) return res.status(400).json({ message: 'Username and password are required.' });
    if (username.length > 40 || password.length > 256) {
      return res.status(400).json({ message: 'Username or password exceeds the allowed length.' });
    }

    const userQuery = { username };
    if (role) userQuery.role = role;
    const user = await User.findOne(userQuery).select('+password_hash');
    const passwordMatches = user && await verifyPassword(password, user.password_hash);
    if (!passwordMatches) return res.status(401).json({ message: 'The username or password is incorrect.' });
    if (user.pending_owner) return res.status(403).json({ message: 'Your Super Admin request is awaiting approval.' });
    if (!user.active) return res.status(403).json({ message: 'This account is inactive. Contact the system owner.' });

    let company = null;
    if (user.role === 'hr') {
      company = await Company.findOne({ company_id: user.company_id });
      if (!company || company.status !== 'active') {
        return res.status(403).json({ message: 'This company account is not active. Contact the system owner.' });
      }
    }

    await Session.deleteMany({ user_id: user._id, expires_at: { $lte: new Date() } });
    const { token, expiresAt } = await createSession(user);
    user.last_login_at = new Date();
    user.last_active_at = new Date();
    await user.save();
    setSessionCookie(res, token, expiresAt, user.role);
    clearSessionCookie(res, user.role === 'owner' ? 'hr' : 'owner');
    return res.json({
      user: {
        username: user.username,
        name: user.name,
        role: user.role,
        company_id: user.company_id,
        company_name: company?.name || '',
        permissions: user.permissions,
      },
      expires_at: expiresAt,
    });
  } catch (error) {
    return next(error);
  }
};

const currentUser = (role) => async (req, res, next) => {
  try {
    const token = readCookie(req, cookieName(role));
    if (!token || mongoose.connection.readyState !== 1) {
      return res.status(401).json({ message: 'Please sign in to continue.' });
    }
    const session = await Session.findOne({
      token_hash: hashSessionToken(token),
      role,
      expires_at: { $gt: new Date() },
    });
    if (!session) return res.status(401).json({ message: 'Your session has expired. Please sign in again.' });
    const user = await User.findById(session.user_id);
    if (!user || user.role !== role || !user.active) return res.status(401).json({ message: 'Your account is no longer available. Please sign in again.' });

    let company = null;
    if (role === 'hr') {
      company = await Company.findOne({ company_id: user.company_id });
      if (!company || company.status !== 'active') return res.status(403).json({ message: 'This company account is not active.' });
    }
    return res.json({
      user: {
        username: user.username,
        name: user.name,
        role: user.role,
        company_id: user.company_id,
        company_name: company?.name || '',
        permissions: user.permissions,
      },
      expires_at: session.expires_at,
    });
  } catch (error) {
    return next(error);
  }
};

const logout = (role) => async (req, res, next) => {
  try {
    const token = readCookie(req, cookieName(role));
    if (token && mongoose.connection.readyState === 1) {
      await Session.deleteOne({ token_hash: hashSessionToken(token) });
    }
    clearSessionCookie(res, role);
    clearSessionCookie(res, role === 'owner' ? 'hr' : 'owner');
    return res.json({ logged_out: true });
  } catch (error) {
    return next(error);
  }
};

const ownerSetupStatus = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ message: 'Owner setup requires the configured database.' });
    }
    return res.json({ setup_available: !(await User.exists({ role: 'owner' })) });
  } catch (error) {
    return next(error);
  }
};

const setupOwner = async (req, res, next) => {
  const key = process.env.OWNER_SETUP_KEY;
  const supplied = req.body?.setup_key;
  if (!key || typeof supplied !== 'string' || !crypto.timingSafeEqual(
    crypto.createHash('sha256').update(key).digest(),
    crypto.createHash('sha256').update(supplied).digest(),
  )) {
    return res.status(403).json({ message: 'A valid owner setup key is required.' });
  }
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ message: 'Owner setup requires the configured database.' });
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const password = req.body?.password;
    if (!/^[a-z0-9][a-z0-9._-]{2,39}$/.test(username)) {
      return res.status(400).json({ message: 'Owner username must be 3–40 characters using letters, numbers, dots, underscores, or hyphens.' });
    }
    if (typeof password !== 'string' || password.length < 6 || password.length > 256) {
      return res.status(400).json({ message: 'Owner password must be between 6 and 256 characters.' });
    }

    await User.init();
    if (await User.exists({ role: 'owner' })) {
      return res.status(409).json({ message: 'The system owner account has already been created. Sign in instead.' });
    }

    const user = await User.create({
      username,
      name: 'System owner',
      role: 'owner',
      is_primary_owner: true,
      password_hash: await hashPassword(password),
      permissions: ['system:manage'],
    });
    const { token, expiresAt } = await createSession(user);
    user.last_login_at = new Date();
    user.last_active_at = new Date();
    await user.save();
    setSessionCookie(res, token, expiresAt, 'owner');
    clearSessionCookie(res, 'hr');
    return res.status(201).json({
      user: {
        username: user.username,
        name: user.name,
        role: user.role,
        company_id: null,
        company_name: '',
        permissions: user.permissions,
      },
      expires_at: expiresAt,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'The owner account or username is already in use. Check the username and try again.' });
    }
    return next(error);
  }
};

const registerCompany = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ message: 'Registration requires the configured database.' });
    }

    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const companyName = String(req.body?.companyName || '').trim();
    const username = String(req.body?.username || '').trim().toLowerCase();
    const password = req.body?.password;
    const confirmPassword = req.body?.confirmPassword;
    const provider = String(req.body?.provider || '').trim();
    const senderAccount = String(req.body?.senderAccount || '').trim();
    const amount = Number(req.body?.amount);
    const acceptedTerms = req.body?.acceptedTerms === true;

    if (name.length < 2 || name.length > 100) return res.status(400).json({ message: 'Enter a valid full name.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return res.status(400).json({ message: 'Enter a valid email address.' });
    if (companyName.length < 2 || companyName.length > 120) return res.status(400).json({ message: 'Company name must be between 2 and 120 characters.' });
    if (!/^[a-z0-9][a-z0-9._-]{2,39}$/.test(username)) return res.status(400).json({ message: 'Username must be 3–40 characters using letters, numbers, dots, underscores, or hyphens.' });
    if (typeof password !== 'string' || password.length < 8 || password.length > 256
      || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
      return res.status(400).json({ message: 'Password must be at least 8 characters and include uppercase, lowercase, number, and symbol.' });
    }
    if (password !== confirmPassword) return res.status(400).json({ message: 'Password and confirm password do not match.' });
    if (!Number.isFinite(amount) || amount < 25) return res.status(400).json({ message: 'Payment amount must be 25 USD or more.' });
    if (!['ZAAD', 'eDahab', 'Bank Transfer', 'Golis', 'Hormuud'].includes(provider)) return res.status(400).json({ message: 'Select a valid payment provider.' });
    if (!acceptedTerms) return res.status(400).json({ message: 'Accept the Terms & Conditions to continue.' });

    const accountPattern = provider === 'Bank Transfer'
      ? /^[A-Za-z0-9][A-Za-z0-9 -]{5,34}$/
      : /^\+?[0-9]{7,15}$/;
    if (!accountPattern.test(senderAccount)) {
      return res.status(400).json({
        message: provider === 'Bank Transfer'
          ? 'Enter a valid bank account number.'
          : 'Enter a valid phone number for the selected provider.',
      });
    }

    await User.init();
    if (await User.findOne({ $or: [{ username }, { email }] })) {
      return res.status(409).json({ message: 'That username or email address is already in use.' });
    }

    const company = await Company.create({
      company_id: `company_${crypto.randomUUID()}`,
      name: companyName,
      status: 'pending',
    });

    try {
      const user = await User.create({
        username,
        name,
        email,
        role: 'hr',
        company_id: company.company_id,
        password_hash: await hashPassword(password),
        active: false,
        permissions: ['jobs:manage', 'candidates:manage', 'settings:manage'],
      });
      const reference = `CVS-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
      await PaymentRegistration.create({
        reference,
        company_id: company.company_id,
        user_id: user._id,
        amount,
        provider,
        sender_account: senderAccount,
        status: 'Pending',
      });

      return res.status(201).json({
        message: 'Company registration submitted. Payment verification is pending approval.',
        reference,
        status: 'pending',
      });
    } catch (error) {
      await PaymentRegistration.deleteMany({ company_id: company.company_id });
      await User.deleteMany({ role: 'hr', company_id: company.company_id });
      await Company.deleteOne({ company_id: company.company_id });
      throw error;
    }
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'That username or email address is already in use.' });
    return next(error);
  }
};

const registerOwner = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ message: 'Super Admin registration requires the configured database.' });
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const password = req.body?.password;
    if (!/^[a-z0-9][a-z0-9._-]{2,39}$/.test(username)) {
      return res.status(400).json({ message: 'Username must be 3–40 characters using letters, numbers, dots, underscores, or hyphens.' });
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 256) {
      return res.status(400).json({ message: 'Password must be between 8 and 256 characters.' });
    }

    if (password !== req.body.confirm) return res.status(400).json({message:'Passwords do not match.'});
    if (req.user && req.user.role !== 'owner') return res.status(403).json({message:'HR accounts cannot register administrators.'});
    if (!await User.exists({role:'owner',active:true})) {
      return res.status(409).json({message:'The first owner must be configured on the server.'});
    }
    const approved = req.user?.role === 'owner';
    await User.create({
      username, name: username, role:'owner', active:approved, pending_owner:!approved,
      password_hash:await hashPassword(password), permissions:['system:manage'],
    });
    return res.status(approved?201:202).json({message:approved?
      'Super Admin created. Sign in with the new account.':
      'Registration saved. Sign in after a Super Admin approves your request.'});
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'That username is already assigned to another account.' });
    }
    return next(error);
  }
};

const pendingOwners = async (req,res,next) => {
  try {
    const requests = await User.find({role:'owner',active:false,pending_owner:true}).select('username created_at').sort({created_at:-1});
    res.json({requests});
  } catch(error) { next(error); }
};

const reviewOwner = async (req,res,next) => {
  try {
    const decision = req.body?.decision;
    if (!['approve','decline'].includes(decision) || !mongoose.isObjectIdOrHexString(req.params.id)) {
      return res.status(400).json({message:'Invalid review request.'});
    }
    const result = await User.updateOne(
      {_id:req.params.id,role:'owner',pending_owner:true,active:false},
      {$set:{pending_owner:false,active:decision==='approve'}}
    );
    if(!result.modifiedCount)return res.status(409).json({message:'This request is no longer pending.'});
    res.json({decision});
  } catch(error) { next(error); }
};

module.exports = {
  pendingOwners, reviewOwner,
  currentOwner: currentUser('owner'),
  currentHR: currentUser('hr'),
  loginAny: login(),
  logoutHR: logout('hr'),
  logoutOwner: logout('owner'),
  registerCompany,
  registerOwner,
  ownerSetupStatus,
  setupOwner,
};
