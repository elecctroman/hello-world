require('dotenv').config();
const express = require('express');
const path = require('path');
const helmet = require('helmet');
const morgan = require('morgan');

const sessionMiddleware = require('./config/session');
const { initialize } = require('./config/database');
const authRouter = require('./routes/auth');
const adminRouter = require('./routes/admin');
const resellerRouter = require('./routes/reseller');

async function bootstrap() {
  await initialize();

  const app = express();
  const port = process.env.PORT || 4000;

  app.use(helmet());
  app.use(morgan('dev'));
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(sessionMiddleware);

  app.get('/', (_req, res) => {
    res.sendFile(path.join(__dirname, 'views/login.html'));
  });

  app.get('/health', (_req, res) => res.json({ status: 'ok' }));

  app.use('/auth', authRouter);
  app.use('/admin', adminRouter);
  app.use('/reseller', resellerRouter);

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ message: 'Beklenmeyen bir hata oluştu.' });
  });

  app.use((_req, res) => {
    res.status(404).json({ message: 'Kaynak bulunamadı.' });
  });

  app.listen(port, () => {
    console.log(`Reseller platform server listening on port ${port}`);
  });
}

bootstrap().catch((error) => {
  console.error('Sunucu başlatılamadı', error);
  process.exit(1);
});
