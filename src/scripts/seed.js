require('dotenv').config();
const { initialize, run, get } = require('../config/database');
const { v4: uuidv4 } = require('uuid');

async function seedPackages() {
  const defaults = [
    {
      name: 'Başlangıç Bayi Paketi',
      description: '500₺ bakiye + bayi paneli erişimi',
      price: 100000,
      initial_balance: 50000
    },
    {
      name: 'Kurumsal Hazırlık Paketi',
      description: '500₺ bakiye + profesyonel site kurulumu',
      price: 250000,
      initial_balance: 50000
    }
  ];

  for (const pkg of defaults) {
    const existing = await get('SELECT id FROM packages WHERE name = ?', [pkg.name]);
    if (!existing) {
      await run(
        'INSERT INTO packages (id, name, description, price, initial_balance) VALUES (?, ?, ?, ?, ?)',
        [uuidv4(), pkg.name, pkg.description, pkg.price, pkg.initial_balance]
      );
      console.log(`→ Paket eklendi: ${pkg.name}`);
    }
  }
}

async function seedCategories() {
  const categories = [
    { name: 'Hosting Çözümleri', description: 'Paylaşımlı ve özel hosting ürünleri' },
    { name: 'Yazılım Lisansları', description: 'Script ve otomasyon lisansları' }
  ];

  for (const category of categories) {
    const existing = await get('SELECT id FROM categories WHERE name = ?', [category.name]);
    if (!existing) {
      await run('INSERT INTO categories (id, name, description) VALUES (?, ?, ?)', [
        uuidv4(),
        category.name,
        category.description
      ]);
      console.log(`→ Kategori eklendi: ${category.name}`);
    }
  }
}

async function main() {
  await initialize();
  await seedPackages();
  await seedCategories();
  console.log('Seed işlemi tamamlandı.');
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
