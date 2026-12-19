const express = require('express');
const { currentHR, loginAny, logoutHR, registerCompany } = require('../controllers/authController');
const { requireHR, requireTrustedOrigin, requirePermission } = require('../middleware/authMiddleware');
const { getSender, updateSender } = require('../services/companyGmail');

const router = express.Router();
router.route('/gmail')
  .all(requireHR, requirePermission('settings:manage'))
  .get(getSender)
  .put(updateSender)
  .delete(updateSender);

router.post('/login', requireTrustedOrigin, loginAny);
router.post('/register-company', requireTrustedOrigin, registerCompany);
router.get('/me', currentHR);
router.post('/logout', requireTrustedOrigin, logoutHR);
router.get('/session', requireHR, (req, res) => res.json({ active: true }));

module.exports = router;
