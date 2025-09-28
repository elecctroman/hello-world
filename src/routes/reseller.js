const express = require('express');
const { body, param, validationResult } = require('express-validator');
const { ensureAuthenticated, ensureRole } = require('../middleware/auth');
const { all, run, get } = require('../config/database');
const { getUserBalance } = require('../lib/balance');
const { v4: uuidv4 } = require('uuid');

const router = express.Router();

router.use(ensureAuthenticated, ensureRole('reseller'));

router.get('/overview', async (req, res) => {
  const [packages, orders, tickets, balance] = await Promise.all([
    all('SELECT id, name, price, description, initial_balance FROM packages ORDER BY created_at DESC'),
    all(
      'SELECT orders.*, packages.name as package_name FROM orders LEFT JOIN packages ON orders.package_id = packages.id WHERE user_id = ? ORDER BY created_at DESC LIMIT 10',
      [req.session.user.id]
    ),
    all(
      'SELECT id, subject, status, created_at FROM support_tickets WHERE user_id = ? ORDER BY created_at DESC LIMIT 5',
      [req.session.user.id]
    ),
    getUserBalance(req.session.user.id)
  ]);

  res.json({
    packages,
    latestOrders: orders,
    latestTickets: tickets,
    balance
  });
});

router.get('/packages', async (_req, res) => {
  const packages = await all('SELECT id, name, price, description, initial_balance FROM packages ORDER BY name ASC');
  res.json({ packages });
});

router.post(
  '/orders',
  [
    body('packageId').notEmpty(),
    body('form').optional().isObject(),
    body('paymentReference').optional().isString()
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }

    const { packageId, form = {}, paymentReference } = req.body;
    const orderForm = { ...form };
    if (paymentReference) {
      orderForm.paymentReference = paymentReference;
    }
    const pkg = await get('SELECT id, price FROM packages WHERE id = ?', [packageId]);
    if (!pkg) {
      return res.status(404).json({ message: 'Paket bulunamadı.' });
    }

    const orderId = uuidv4();
    await run(
      'INSERT INTO orders (id, user_id, package_id, status, form_payload, total_price) VALUES (?, ?, ?, ?, ?, ?)',
      [
        orderId,
        req.session.user.id,
        packageId,
        paymentReference ? 'paid' : 'pending',
        JSON.stringify(orderForm),
        pkg.price
      ]
    );

    if (paymentReference) {
      await run('UPDATE orders SET paid_at = CURRENT_TIMESTAMP WHERE id = ?', [orderId]);
    }

    res.status(201).json({ message: 'Sipariş oluşturuldu.', orderId });
  }
);

router.get('/orders', async (req, res) => {
  const orders = await all(
    'SELECT orders.*, packages.name as package_name FROM orders LEFT JOIN packages ON orders.package_id = packages.id WHERE user_id = ? ORDER BY created_at DESC',
    [req.session.user.id]
  );
  res.json({ orders });
});

router.post(
  '/orders/:id/pay',
  [param('id').notEmpty(), body('paymentReference').notEmpty()],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }

    const order = await get('SELECT * FROM orders WHERE id = ? AND user_id = ?', [
      req.params.id,
      req.session.user.id
    ]);
    if (!order) {
      return res.status(404).json({ message: 'Sipariş bulunamadı.' });
    }

    if (order.status === 'fulfilled') {
      return res.status(400).json({ message: 'Sipariş zaten teslim edilmiş.' });
    }

    const payload = order.form_payload ? JSON.parse(order.form_payload) : {};
    payload.paymentReference = req.body.paymentReference;

    await run('UPDATE orders SET status = ?, paid_at = CURRENT_TIMESTAMP, form_payload = ? WHERE id = ?', [
      'paid',
      JSON.stringify(payload),
      order.id
    ]);

    res.json({ message: 'Ödeme bilgisi kaydedildi. Yönetici onayı bekleniyor.' });
  }
);

router.get('/balance', async (req, res) => {
  const [transactions, balance] = await Promise.all([
    all(
      'SELECT id, amount, type, reference, notes, created_at FROM balance_transactions WHERE user_id = ? ORDER BY created_at DESC',
      [req.session.user.id]
    ),
    getUserBalance(req.session.user.id)
  ]);

  res.json({ balance, transactions });
});

router.post(
  '/balance/request',
  [body('amount').isInt({ min: 1 }), body('reference').optional().isString()],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }

    const { amount, reference } = req.body;
    const id = uuidv4();
    await run(
      'INSERT INTO balance_requests (id, user_id, amount, reference, status) VALUES (?, ?, ?, ?, ?)',
      [id, req.session.user.id, amount, reference || null, 'pending']
    );

    res.status(201).json({ message: 'Bakiye talebiniz oluşturuldu.', requestId: id });
  }
);

router.post(
  '/tickets',
  [body('subject').notEmpty(), body('message').notEmpty()],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }

    const ticketId = uuidv4();
    await run(
      'INSERT INTO support_tickets (id, user_id, subject, status) VALUES (?, ?, ?, ?)',
      [ticketId, req.session.user.id, req.body.subject, 'open']
    );

    await run(
      'INSERT INTO support_messages (id, ticket_id, sender_id, body) VALUES (?, ?, ?, ?)',
      [uuidv4(), ticketId, req.session.user.id, req.body.message]
    );

    res.status(201).json({ message: 'Destek talebi açıldı.', ticketId });
  }
);

router.get('/tickets', async (req, res) => {
  const tickets = await all(
    'SELECT id, subject, status, priority, created_at, updated_at FROM support_tickets WHERE user_id = ? ORDER BY created_at DESC',
    [req.session.user.id]
  );
  res.json({ tickets });
});

router.get('/tickets/:id/messages', [param('id').notEmpty()], async (req, res) => {
  const messages = await all(
    'SELECT support_messages.*, users.email as sender_email FROM support_messages JOIN users ON users.id = support_messages.sender_id WHERE ticket_id = ? ORDER BY created_at ASC',
    [req.params.id]
  );
  res.json({ messages });
});

router.post(
  '/tickets/:id/messages',
  [param('id').notEmpty(), body('message').notEmpty()],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }

    const ticket = await get('SELECT * FROM support_tickets WHERE id = ? AND user_id = ?', [
      req.params.id,
      req.session.user.id
    ]);
    if (!ticket) {
      return res.status(404).json({ message: 'Destek talebi bulunamadı.' });
    }

    await run(
      'INSERT INTO support_messages (id, ticket_id, sender_id, body) VALUES (?, ?, ?, ?)',
      [uuidv4(), ticket.id, req.session.user.id, req.body.message]
    );

    await run(
      "UPDATE support_tickets SET status = 'open', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      [ticket.id]
    );

    res.json({ message: 'Mesaj gönderildi.' });
  }
);

module.exports = router;
