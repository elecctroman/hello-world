const session = require('express-session');
const SQLiteStore = require('connect-sqlite3')(session);
const path = require('path');

const SESSION_SECRET = process.env.SESSION_SECRET || 'super-secret-session-key';
const SESSION_DB_PATH = process.env.SESSION_DB_PATH || path.join(__dirname, '../../data/sessions.sqlite');

module.exports = session({
  store: new SQLiteStore({
    db: path.basename(SESSION_DB_PATH),
    dir: path.dirname(SESSION_DB_PATH)
  }),
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 1000 * 60 * 60 * 8
  }
});
