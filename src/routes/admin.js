const express = require('express');
const { body, param, validationResult } = require('express-validator');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { ensureAuthenticated, ensureRole } = require('../middleware/auth');
const { run, all, get } = require('../config/database');
const { sendMail } = require('../services/emailService');
const { sendTelegramMessage } = require('../services/telegramService');
const { getUserBalance } = require('../lib/balance');

const router = express.Router();

router.use(ensureAuthenticated, ensureRole('admin'));

router.get('/overview', async (_req, res) => {
  const [userCount, resellerCount, packageCount, openTickets] = await Promise.all([
    get('SELECT COUNT(1) as total FROM users'),
    get("SELECT COUNT(1) as total FROM users WHERE role = 'reseller'"),
    get('SELECT COUNT(1) as total FROM packages'),
    get("SELECT COUNT(1) as total FROM support_tickets WHERE status = 'open'")
  ]);

  res.json({
    totals: {
      users: userCount.total,
      resellers: resellerCount.total,
      packages: packageCount.total,
      openTickets: openTickets.total
    }
  });
});

router.get('/packages', async (_req, res) => {
  const packages = await all('SELECT * FROM packages ORDER BY created_at DESC');
  res.json({ packages });
});

router.post(
  '/packages',
  [
    body('name').notEmpty().withMessage('Paket adı zorunludur.'),
    body('price').isInt({ min: 0 }).withMessage('Fiyat 0 veya daha büyük olmalıdır.'),
    body('initialBalance').optional().isInt({ min: 0 }),
    body('description').optional().isString(),
    body('metadata').optional()
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }

    const id = uuidv4();
    const { name, description, price, initialBalance = 0, metadata } = req.body;
    await run(
      'INSERT INTO packages (id, name, description, price, initial_balance, metadata) VALUES (?, ?, ?, ?, ?, ?)',
      [id, name, description || null, price, initialBalance, metadata ? JSON.stringify(metadata) : null]
    );

    res.status(201).json({ message: 'Paket oluşturuldu.', id });
  }
);

router.put(
  '/packages/:id',
  [
    param('id').notEmpty(),
    body('name').optional().notEmpty(),
    body('price').optional().isInt({ min: 0 }),
    body('initialBalance').optional().isInt({ min: 0 }),
    body('description').optional().isString(),
    body('metadata').optional()
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }

    const { id } = req.params;
    const fields = [];
    const params = [];
    const mapping = {
      name: 'name',
      price: 'price',
      initialBalance: 'initial_balance',
      description: 'description',
      metadata: 'metadata'
    };

    Object.keys(mapping).forEach((key) => {
      if (Object.prototype.hasOwnProperty.call(req.body, key)) {
        fields.push(`${mapping[key]} = ?`);
        if (key === 'metadata') {
          params.push(JSON.stringify(req.body[key]));
        } else {
          params.push(req.body[key]);
        }
      }
    });

    if (fields.length === 0) {
      return res.status(400).json({ message: 'Güncellenecek alan bulunamadı.' });
    }

    params.push(id);
    await run(`UPDATE packages SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, params);

    res.json({ message: 'Paket güncellendi.' });
  }
);

router.delete(
  '/packages/:id',
  [param('id').notEmpty()],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }

    await run('DELETE FROM packages WHERE id = ?', [req.params.id]);
    res.json({ message: 'Paket silindi.' });
  }
);


router.get('/categories', async (_req, res) => {
  const categories = await all('SELECT * FROM categories ORDER BY created_at DESC');
  res.json({ categories });
});

router.post(
  '/categories',
  [body('name').notEmpty().withMessage('Kategori adı zorunludur.'), body('description').optional().isString()],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }

    const id = uuidv4();
    await run('INSERT INTO categories (id, name, description) VALUES (?, ?, ?)', [
      id,
      req.body.name,
      req.body.description || null
    ]);

    res.status(201).json({ message: 'Kategori oluşturuldu.', id });
  }
);

router.put(
  '/categories/:id',
  [param('id').notEmpty(), body('name').optional().notEmpty(), body('description').optional().isString()],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }

    const updates = [];
    const params = [];
    if (req.body.name) {
      updates.push('name = ?');
      params.push(req.body.name);
    }
    if (Object.prototype.hasOwnProperty.call(req.body, 'description')) {
      updates.push('description = ?');
      params.push(req.body.description);
    }

    if (updates.length === 0) {
      return res.status(400).json({ message: 'Güncellenecek alan bulunamadı.' });
    }

    params.push(req.params.id);
    await run(`UPDATE categories SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, params);
    res.json({ message: 'Kategori güncellendi.' });
  }
);

router.delete('/categories/:id', [param('id').notEmpty()], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ errors: errors.array() });
  }
  await run('DELETE FROM categories WHERE id = ?', [req.params.id]);
  res.json({ message: 'Kategori silindi.' });
});

router.get('/products', async (_req, res) => {
  const products = await all(
    'SELECT products.*, categories.name as category_name FROM products JOIN categories ON categories.id = products.category_id ORDER BY products.created_at DESC'
  );
  res.json({ products });
});

router.post(
  '/products',
  [
    body('categoryId').notEmpty(),
    body('name').notEmpty(),
    body('price').isInt({ min: 0 }),
    body('description').optional().isString(),
    body('deliveryNotes').optional().isString(),
    body('isActive').optional().isBoolean().toBoolean()
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }

    const id = uuidv4();
    await run(
      'INSERT INTO products (id, category_id, name, description, price, delivery_notes, is_active) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [
        id,
        req.body.categoryId,
        req.body.name,
        req.body.description || null,
        req.body.price,
        req.body.deliveryNotes || null,
        Object.prototype.hasOwnProperty.call(req.body, 'isActive') ? (req.body.isActive ? 1 : 0) : 1
      ]
    );

    res.status(201).json({ message: 'Ürün oluşturuldu.', id });
  }
);

router.put(
  '/products/:id',
  [
    param('id').notEmpty(),
    body('categoryId').optional().notEmpty(),
    body('name').optional().notEmpty(),
    body('price').optional().isInt({ min: 0 }),
    body('description').optional().isString(),
    body('deliveryNotes').optional().isString(),
    body('isActive').optional().isBoolean().toBoolean()
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }

    const updates = [];
    const params = [];
    const mapping = {
      categoryId: 'category_id',
      name: 'name',
      price: 'price',
      description: 'description',
      deliveryNotes: 'delivery_notes'
    };

    Object.keys(mapping).forEach((key) => {
      if (Object.prototype.hasOwnProperty.call(req.body, key)) {
        updates.push(`${mapping[key]} = ?`);
        params.push(req.body[key]);
      }
    });

    if (Object.prototype.hasOwnProperty.call(req.body, 'isActive')) {
      updates.push('is_active = ?');
      params.push(req.body.isActive ? 1 : 0);
    }

    if (updates.length === 0) {
      return res.status(400).json({ message: 'Güncellenecek alan bulunamadı.' });
    }

    params.push(req.params.id);
    await run(`UPDATE products SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, params);
    res.json({ message: 'Ürün güncellendi.' });
  }
);

router.delete('/products/:id', [param('id').notEmpty()], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ errors: errors.array() });
  }
  await run('DELETE FROM products WHERE id = ?', [req.params.id]);
  res.json({ message: 'Ürün silindi.' });
});

router.get('/users', async (_req, res) => {
  const users = await all('SELECT id, email, role, status, full_name, created_at FROM users ORDER BY created_at DESC');
  res.json({ users });
});

router.post(
  '/users',
  [
    body('email').isEmail(),
    body('password').isLength({ min: 6 }),
    body('fullName').optional().isString(),
    body('packageId').optional().isString(),
    body('companyName').optional().isString(),
    body('phone').optional().isString()
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }

    const { email, password, fullName, packageId, companyName, phone } = req.body;
    const existing = await get('SELECT id FROM users WHERE email = ?', [email.toLowerCase()]);
    if (existing) {
      return res.status(409).json({ message: 'Bu e-posta ile kayıtlı bir kullanıcı bulunuyor.' });
    }

    const id = uuidv4();
    const passwordHash = await bcrypt.hash(password, 12);
    await run(
      'INSERT INTO users (id, email, password_hash, role, full_name, status) VALUES (?, ?, ?, ?, ?, ?)',
      [id, email.toLowerCase(), passwordHash, 'reseller', fullName || null, 'active']
    );

    await run(
      'INSERT INTO reseller_profiles (id, user_id, company_name, phone) VALUES (?, ?, ?, ?)',
      [uuidv4(), id, companyName || null, phone || null]
    );

    if (packageId) {
      const pkg = await get('SELECT id, initial_balance FROM packages WHERE id = ?', [packageId]);
      if (pkg) {
        await run(
          'INSERT INTO balance_transactions (id, user_id, amount, type, reference, notes) VALUES (?, ?, ?, ?, ?, ?)',
          [uuidv4(), id, pkg.initial_balance, 'credit', 'package_bonus', 'Paket başlangıç bakiyesi']
        );
      }
    }

    await sendMail({
      to: email,
      subject: 'Bayi hesabınız hazır',
      text: `Merhaba, bayi panelinize giriş yapabilmek için e-posta: ${email} şifre: ${password}`,
      html: `<p>Merhaba,</p><p>Bayi paneliniz hazır. <strong>E-posta:</strong> ${email}<br/><strong>Şifre:</strong> ${password}</p>`
    });

    res.status(201).json({ message: 'Bayi hesabı oluşturuldu.', id });
  }
);

router.post(
  '/users/:id/balance',
  [
    param('id').notEmpty(),
    body('amount').isInt(),
    body('type').isIn(['credit', 'debit']),
    body('reference').optional().isString(),
    body('notes').optional().isString()
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }

    const { id } = req.params;
    const { amount, type, reference, notes } = req.body;
    await run(
      'INSERT INTO balance_transactions (id, user_id, amount, type, reference, notes) VALUES (?, ?, ?, ?, ?, ?)',
      [uuidv4(), id, amount, type, reference || null, notes || null]
    );

    const balance = await getUserBalance(id);
    res.json({ message: 'Bakiye kaydı oluşturuldu.', balance });
  }
);

router.get('/orders', async (req, res) => {
  const status = req.query.status;
  let query =
    'SELECT orders.*, users.email as user_email, packages.name as package_name FROM orders JOIN users ON orders.user_id = users.id LEFT JOIN packages ON packages.id = orders.package_id';
  const params = [];
  if (status) {
    query += ' WHERE orders.status = ?';
    params.push(status);
  }
  query += ' ORDER BY orders.created_at DESC';

  const orders = await all(query, params);
  res.json({ orders });
});

router.post(
  '/orders/:id/fulfill',
  [
    param('id').notEmpty(),
    body('deliveryEmail').optional().isEmail(),
    body('credentials').optional().isObject(),
    body('message').optional().isString()
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }

    const order = await get(
      'SELECT orders.*, users.email as user_email, packages.name as package_name FROM orders JOIN users ON orders.user_id = users.id LEFT JOIN packages ON packages.id = orders.package_id WHERE orders.id = ?',
      [req.params.id]
    );

    if (!order) {
      return res.status(404).json({ message: 'Sipariş bulunamadı.' });
    }

    const deliveryPayload = {
      credentials: req.body.credentials || {},
      message: req.body.message || null
    };

    await run(
      "UPDATE orders SET status = 'fulfilled', fulfilled_at = CURRENT_TIMESTAMP, delivery_payload = ? WHERE id = ?",
      [JSON.stringify(deliveryPayload), order.id]
    );

    const formPayload = order.form_payload ? JSON.parse(order.form_payload) : {};
    const recipient = req.body.deliveryEmail || formPayload.customerEmail || order.user_email;
    await sendMail({
      to: recipient,
      subject: 'Siparişiniz hazır',
      text: `Siparişiniz teslim edildi. Giriş bilgileri: ${JSON.stringify(deliveryPayload.credentials)}`,
      html: `<p>Siparişiniz teslim edildi.</p><pre>${JSON.stringify(deliveryPayload.credentials, null, 2)}</pre>${
        deliveryPayload.message ? `<p>${deliveryPayload.message}</p>` : ''
      }`
    });

    await sendTelegramMessage(
      `✅ *Sipariş Teslim Edildi*\nBayi: ${order.user_email}\nPaket: ${order.package_name || 'N/A'}\nSipariş ID: ${order.id}`
    );

    res.json({ message: 'Sipariş teslim edildi ve bildirimler gönderildi.' });
  }
);

router.get('/tickets', async (req, res) => {
  const status = req.query.status;
  let query =
    'SELECT support_tickets.*, users.email as user_email FROM support_tickets JOIN users ON users.id = support_tickets.user_id';
  const params = [];
  if (status) {
    query += ' WHERE support_tickets.status = ?';
    params.push(status);
  }
  query += ' ORDER BY support_tickets.created_at DESC';

  const tickets = await all(query, params);
  res.json({ tickets });
});

router.post(
  '/tickets/:id/reply',
  [param('id').notEmpty(), body('message').notEmpty().withMessage('Mesaj zorunludur.')],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }

    const ticket = await get('SELECT * FROM support_tickets WHERE id = ?', [req.params.id]);
    if (!ticket) {
      return res.status(404).json({ message: 'Destek talebi bulunamadı.' });
    }

    const messageId = uuidv4();
    await run(
      'INSERT INTO support_messages (id, ticket_id, sender_id, body) VALUES (?, ?, ?, ?)',
      [messageId, ticket.id, req.session.user.id, req.body.message]
    );
    await run(
      "UPDATE support_tickets SET status = 'answered', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      [ticket.id]
    );

    res.json({ message: 'Yanıt gönderildi.' });
  }
);

router.post(
  '/tickets/:id/close',
  [param('id').notEmpty()],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }

    await run("UPDATE support_tickets SET status = 'closed', updated_at = CURRENT_TIMESTAMP WHERE id = ?", [
      req.params.id
    ]);

    res.json({ message: 'Destek talebi kapatıldı.' });
  }
);

router.get('/balance-requests', async (_req, res) => {
  const requests = await all(
    'SELECT balance_requests.*, users.email as user_email FROM balance_requests JOIN users ON users.id = balance_requests.user_id ORDER BY balance_requests.created_at DESC'
  );
  res.json({ requests });
});

router.post(
  '/balance-requests/:id/approve',
  [param('id').notEmpty()],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }

    const request = await get('SELECT * FROM balance_requests WHERE id = ?', [req.params.id]);
    if (!request) {
      return res.status(404).json({ message: 'Talep bulunamadı.' });
    }

    await run('UPDATE balance_requests SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [
      'approved',
      request.id
    ]);

    await run(
      'INSERT INTO balance_transactions (id, user_id, amount, type, reference, notes) VALUES (?, ?, ?, ?, ?, ?)',
      [uuidv4(), request.user_id, request.amount, 'credit', 'balance_request', 'Bakiye talebi onaylandı']
    );

    const balance = await getUserBalance(request.user_id);
    res.json({ message: 'Talep onaylandı.', balance });
  }
);

module.exports = router;
