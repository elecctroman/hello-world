function ensureAuthenticated(req, res, next) {
  if (req.session && req.session.user) {
    return next();
  }
  return res.status(401).json({ message: 'Oturum geçerli değil. Lütfen giriş yapın.' });
}

function ensureRole(role) {
  return (req, res, next) => {
    if (!req.session || !req.session.user) {
      return res.status(401).json({ message: 'Oturum geçerli değil.' });
    }
    if (req.session.user.role !== role) {
      return res.status(403).json({ message: 'Bu işlem için yetkiniz yok.' });
    }
    return next();
  };
}

module.exports = {
  ensureAuthenticated,
  ensureRole
};
