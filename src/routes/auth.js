const express = require('express');
const { body, validationResult } = require('express-validator');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { get, run } = require('../config/database');
const { sendMail } = require('../services/emailService');

const router = express.Router();

router.post(
  '/login',
  [
    body('email').isEmail().withMessage('Geçerli bir e-posta girin.'),
    body('password').isLength({ min: 6 }).withMessage('Şifre en az 6 karakter olmalıdır.')
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }

    const { email, password } = req.body;
    const user = await get('SELECT * FROM users WHERE email = ? AND status = ? LIMIT 1', [
      email.toLowerCase(),
      'active'
    ]);

    if (!user) {
      return res.status(401).json({ message: 'E-posta veya şifre hatalı.' });
    }

    const passwordMatches = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatches) {
      return res.status(401).json({ message: 'E-posta veya şifre hatalı.' });
    }

    await run('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?', [user.id]);

    req.session.user = {
      id: user.id,
      email: user.email,
      role: user.role,
      fullName: user.full_name
    };

    return res.json({ message: 'Giriş başarılı', user: req.session.user });
  }
);

router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.json({ message: 'Oturum sonlandırıldı' });
  });
});

router.post(
  '/password/forgot',
  [body('email').isEmail().withMessage('Geçerli bir e-posta girin.')],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }

    const { email } = req.body;
    const user = await get('SELECT id, email FROM users WHERE email = ? LIMIT 1', [email.toLowerCase()]);

    if (!user) {
      return res.status(200).json({ message: 'Eğer kayıtlı ise şifre sıfırlama maili gönderildi.' });
    }

    const token = uuidv4();
    const expiresAt = new Date(Date.now() + 1000 * 60 * 30).toISOString();

    await run('UPDATE users SET reset_token = ?, reset_token_expires_at = ? WHERE id = ?', [
      token,
      expiresAt,
      user.id
    ]);

    const resetUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/reset-password?token=${token}`;

    await sendMail({
      to: user.email,
      subject: 'Şifre sıfırlama talebiniz',
      text: `Şifrenizi sıfırlamak için bağlantıya tıklayın: ${resetUrl}`,
      html: `<p>Şifrenizi sıfırlamak için <a href="${resetUrl}">bu bağlantıya</a> tıklayın. Bağlantı 30 dakika geçerlidir.</p>`
    });

    return res.json({ message: 'Şifre sıfırlama bağlantısı e-posta adresinize gönderildi.' });
  }
);

router.post(
  '/password/reset',
  [
    body('token').notEmpty().withMessage('Token gerekli.'),
    body('password').isLength({ min: 6 }).withMessage('Şifre en az 6 karakter olmalıdır.')
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }

    const { token, password } = req.body;
    const user = await get(
      'SELECT * FROM users WHERE reset_token = ? AND reset_token_expires_at > CURRENT_TIMESTAMP',
      [token]
    );

    if (!user) {
      return res.status(400).json({ message: 'Token geçersiz veya süresi dolmuş.' });
    }

    const hash = await bcrypt.hash(password, 12);
    await run(
      'UPDATE users SET password_hash = ?, reset_token = NULL, reset_token_expires_at = NULL WHERE id = ?',
      [hash, user.id]
    );

    return res.json({ message: 'Şifreniz başarıyla güncellendi.' });
  }
);

router.get('/me', (req, res) => {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ message: 'Oturum bulunamadı.' });
  }
  return res.json({ user: req.session.user });
});

module.exports = router;
