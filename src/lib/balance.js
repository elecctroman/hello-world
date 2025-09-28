const { all } = require('../config/database');

async function getUserBalance(userId) {
  const transactions = await all(
    'SELECT type, amount FROM balance_transactions WHERE user_id = ? ORDER BY created_at ASC',
    [userId]
  );
  return transactions.reduce((total, tx) => {
    return tx.type === 'credit' ? total + tx.amount : total - tx.amount;
  }, 0);
}

module.exports = {
  getUserBalance
};
