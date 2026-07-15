const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const cors = require('cors');

const app = express();
const DEFAULT_PORT = 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

// Initialize SQLite Database
const db = new sqlite3.Database(path.join(__dirname, 'shop_data.db'), (err) => {
  if (err) {
    console.error('Database connection error:', err);
  } else {
    console.log('Connected to SQLite database');
    initializeDatabase();
  }
});

// Initialize Database Tables
function initializeDatabase() {
  db.serialize(() => {
    // Shop Info Table
    db.run(`
      CREATE TABLE IF NOT EXISTS shop_info (
        id INTEGER PRIMARY KEY,
        name TEXT,
        address TEXT,
        phone TEXT,
        panNo TEXT
      )
    `);

    // Dealers Table
    db.run(`
      CREATE TABLE IF NOT EXISTS dealers (
        id TEXT PRIMARY KEY,
        name TEXT,
        phone TEXT,
        address TEXT,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Dealer Transactions
    db.run(`
      CREATE TABLE IF NOT EXISTS dealer_txns (
        id TEXT PRIMARY KEY,
        dealerId TEXT NOT NULL,
        type TEXT,
        amount REAL,
        date TEXT,
        note TEXT,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (dealerId) REFERENCES dealers(id)
      )
    `);

    // Customers Table
    db.run(`
      CREATE TABLE IF NOT EXISTS customers (
        id TEXT PRIMARY KEY,
        name TEXT,
        phone TEXT,
        category TEXT,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Customer Transactions
    db.run(`
      CREATE TABLE IF NOT EXISTS customer_txns (
        id TEXT PRIMARY KEY,
        customerId TEXT NOT NULL,
        type TEXT,
        amount REAL,
        date TEXT,
        note TEXT,
        billNo TEXT,
        paidAtBilling REAL,
        billId TEXT,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (customerId) REFERENCES customers(id)
      )
    `);
    db.all(`PRAGMA table_info(customers)`, (err, cols) => {
      if (!err && Array.isArray(cols) && !cols.find(c => c.name === 'billSection')) {
        db.run(`ALTER TABLE customers ADD COLUMN billSection TEXT DEFAULT 'normal'`);
      }
    });

    db.all(`PRAGMA table_info(customer_txns)`, (err, cols) => {
      if (!err && Array.isArray(cols) && !cols.find(c => c.name === 'billId')) {
        db.run(`ALTER TABLE customer_txns ADD COLUMN billId TEXT`);
      }
      if (!err && Array.isArray(cols) && !cols.find(c => c.name === 'billSection')) {
        db.run(`ALTER TABLE customer_txns ADD COLUMN billSection TEXT DEFAULT 'normal'`);
      }
    });

    db.all(`PRAGMA table_info(bills)`, (err, cols) => {
      if (!err && Array.isArray(cols) && !cols.find(c => c.name === 'billSection')) {
        db.run(`ALTER TABLE bills ADD COLUMN billSection TEXT DEFAULT 'normal'`);
      }
    });

    // Bills Table
    db.run(`
      CREATE TABLE IF NOT EXISTS bills (
        id TEXT PRIMARY KEY,
        billNo INTEGER,
        customerId TEXT NOT NULL,
        date TEXT,
        paidAtBilling REAL,
        totalAmount REAL,
        items TEXT,
        discount REAL DEFAULT 0,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (customerId) REFERENCES customers(id)
      )
    `);
    db.all(`PRAGMA table_info(bills)`, (err, cols) => {
      if (!err && Array.isArray(cols) && !cols.find(c => c.name === 'discount')) {
        db.run(`ALTER TABLE bills ADD COLUMN discount REAL DEFAULT 0`);
      }
    });

    // Bill Counter
    db.run(`
      CREATE TABLE IF NOT EXISTS bill_counter (
        id INTEGER PRIMARY KEY,
        counter INTEGER DEFAULT 0
      )
    `, () => {
      db.get('SELECT COUNT(*) as count FROM bill_counter', (err, row) => {
        if (row.count === 0) {
          db.run('INSERT INTO bill_counter (counter) VALUES (0)');
        }
      });
    });

    console.log('Database tables initialized');
  });
}

// ========== SHOP INFO ==========
app.get('/api/shop-info', (req, res) => {
  db.get('SELECT * FROM shop_info LIMIT 1', (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(row || { name: 'My Shop', address: '', phone: '', panNo: '' });
  });
});

app.post('/api/shop-info', (req, res) => {
  const { name, address, phone, panNo } = req.body;
  db.run('DELETE FROM shop_info');
  db.run(
    'INSERT INTO shop_info (name, address, phone, panNo) VALUES (?, ?, ?, ?)',
    [name, address, phone, panNo],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    }
  );
});

// ========== DEALERS ==========
app.get('/api/dealers', (req, res) => {
  db.all('SELECT * FROM dealers ORDER BY name', (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows || []);
  });
});

app.post('/api/dealers', (req, res) => {
  const { id, name, phone, address } = req.body;
  db.run(
    'INSERT INTO dealers (id, name, phone, address) VALUES (?, ?, ?, ?)',
    [id, name, phone, address],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id, name, phone, address });
    }
  );
});

app.delete('/api/dealers/:id', (req, res) => {
  const { id } = req.params;
  db.run('DELETE FROM dealers WHERE id = ?', [id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    db.run('DELETE FROM dealer_txns WHERE dealerId = ?', [id]);
    res.json({ success: true });
  });
});

// ========== DEALER TRANSACTIONS ==========
app.get('/api/dealer-txns', (req, res) => {
  db.all('SELECT * FROM dealer_txns ORDER BY date, id', (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows || []);
  });
});

app.post('/api/dealer-txns', (req, res) => {
  const { id, dealerId, type, amount, date, note } = req.body;
  db.run(
    'INSERT INTO dealer_txns (id, dealerId, type, amount, date, note) VALUES (?, ?, ?, ?, ?, ?)',
    [id, dealerId, type, amount, date, note],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id, dealerId, type, amount, date, note });
    }
  );
});

app.delete('/api/dealer-txns/:id', (req, res) => {
  const { id } = req.params;
  db.run('DELETE FROM dealer_txns WHERE id = ?', [id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true });
  });
});

// ========== CUSTOMERS ==========
app.get('/api/customers', (req, res) => {
  db.all('SELECT * FROM customers ORDER BY name', (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows || []);
  });
});

app.post('/api/customers', (req, res) => {
  const { id, name, phone, category, billSection } = req.body;
  db.run(
    'INSERT INTO customers (id, name, phone, category, billSection) VALUES (?, ?, ?, ?, ?)',
    [id, name, phone, category, billSection || 'normal'],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id, name, phone, category, billSection: billSection || 'normal' });
    }
  );
});

app.put('/api/customers/:id', (req, res) => {
  const { id } = req.params;
  const { name, phone, category, billSection } = req.body;
  db.run(
    'UPDATE customers SET name = ?, phone = ?, category = ?, billSection = ? WHERE id = ?',
    [name, phone, category, billSection || 'normal', id],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    }
  );
});

app.delete('/api/customers/:id', (req, res) => {
  const { id } = req.params;
  db.run('DELETE FROM customers WHERE id = ?', [id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    db.run('DELETE FROM customer_txns WHERE customerId = ?', [id]);

    res.json({ success: true });
  });
});

// ========== CUSTOMER TRANSACTIONS ==========
app.get('/api/customer-txns', (req, res) => {
  db.all('SELECT * FROM customer_txns ORDER BY date, id', (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows || []);
  });
});

app.post('/api/customer-txns', (req, res) => {
  const { id, customerId, type, amount, date, note, billNo, paidAtBilling, billId, billSection } = req.body;
  db.run(
    'INSERT INTO customer_txns (id, customerId, type, amount, date, note, billNo, paidAtBilling, billId, billSection) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [id, customerId, type, amount, date, note, billNo, paidAtBilling, billId, billSection || 'normal'],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id, customerId, type, amount, date, note, billNo, paidAtBilling, billId, billSection: billSection || 'normal' });
    }
  );
});

app.put('/api/customer-txns/:id', (req, res) => {
  const { id } = req.params;
  const { customerId, type, amount, date, note, billNo, paidAtBilling, billId, billSection } = req.body;
  db.run(
    'UPDATE customer_txns SET customerId = ?, type = ?, amount = ?, date = ?, note = ?, billNo = ?, paidAtBilling = ?, billId = ?, billSection = ? WHERE id = ?',
    [customerId, type, amount, date, note, billNo, paidAtBilling, billId, billSection || 'normal', id],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    }
  );
});

app.delete('/api/customer-txns/:id', (req, res) => {
  const { id } = req.params;
  db.run('DELETE FROM customer_txns WHERE id = ?', [id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true });
  });
});

// ========== BILLS ==========
app.get('/api/bills', (req, res) => {
  db.all('SELECT * FROM bills ORDER BY date DESC, id DESC', (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    const normalized = (rows || []).map(row => {
      const items = typeof row.items === 'string' ? JSON.parse(row.items || '[]') : row.items || [];
      const computedGrandTotal = (items || []).reduce((sum, it) => sum + ((Number(it.total) || 0) || ((Number(it.qty) || 0) * (Number(it.rate) || 0))), 0);
      const paid = Number(row.paidAtBilling ?? 0);
      return {
        ...row,
        items,
        grandTotal: Number(row.totalAmount ?? computedGrandTotal ?? 0),
        paid,
        remaining: Number(row.totalAmount ?? computedGrandTotal ?? 0) - paid
      };
    });
    res.json(normalized);
  });
});

app.post('/api/bills', (req, res) => {
  const { id, customerId, date, paidAtBilling, totalAmount, items, paid, grandTotal, billSection, discount } = req.body;
  const normalizedItems = items || [];
  const computedGrandTotal = (normalizedItems || []).reduce((sum, it) => sum + ((Number(it.total) || 0) || ((Number(it.qty) || 0) * (Number(it.rate) || 0))), 0);
  const normalizedPaid = Number(paidAtBilling ?? paid ?? 0);
  const normalizedDiscount = Number(discount ?? 0);
  const discountAmount = computedGrandTotal * (normalizedDiscount / 100);
  const normalizedTotal = Number(totalAmount ?? grandTotal ?? (computedGrandTotal - discountAmount) ?? 0);
  
  db.get('SELECT counter FROM bill_counter LIMIT 1', (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    const billNo = (row?.counter || 0) + 1;
    
    db.run(
      'INSERT INTO bills (id, billNo, customerId, date, paidAtBilling, totalAmount, items, discount, billSection) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [id, billNo, customerId, date, normalizedPaid, normalizedTotal, JSON.stringify(normalizedItems), normalizedDiscount, billSection || 'normal'],
      function (err) {
        if (err) return res.status(500).json({ error: err.message });
        db.run('UPDATE bill_counter SET counter = ? WHERE id = 1', [billNo]);
        // Ensure there is a corresponding ledger entry (customer_txns) for this bill.
        const txnId = id + '-txn';
        db.get('SELECT id FROM customer_txns WHERE billId = ?', [id], (txnErr, existing) => {
          if (txnErr) {
            // log but still respond
            console.error('Error checking existing txn for bill:', txnErr);
            return res.json({ id, billNo, customerId, date, paidAtBilling: normalizedPaid, totalAmount: normalizedTotal, items: normalizedItems, billSection: billSection || 'normal' });
          }
          if (existing && existing.id) {
            // already exists, do nothing
            return res.json({ id, billNo, customerId, date, paidAtBilling: normalizedPaid, totalAmount: normalizedTotal, items: normalizedItems, billSection: billSection || 'normal' });
          }
          const note = `Bill #${billNo}`;
          console.log('Inserting customer_txn for bill', id, 'txnId', txnId, 'customerId', customerId, 'amount', normalizedTotal, 'billSection', billSection || 'normal');
          db.run(
            'INSERT INTO customer_txns (id, customerId, type, amount, date, note, billNo, paidAtBilling, billId, billSection) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [txnId, customerId, 'bill', normalizedTotal, date, note, billNo, normalizedPaid, id, billSection || 'normal'],
            function (iErr) {
              if (iErr) console.error('Failed to insert customer_txn for bill:', iErr);
              else console.log('Inserted customer_txn', txnId);
              return res.json({ id, billNo, customerId, date, paidAtBilling: normalizedPaid, totalAmount: normalizedTotal, items: normalizedItems, billSection: billSection || 'normal' });
            }
          );
        });
      }
    );
  });
});

app.get('/api/bills/:id', (req, res) => {
  const { id } = req.params;
  db.get('SELECT * FROM bills WHERE id = ?', [id], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row) return res.json(null);
    const items = typeof row.items === 'string' ? JSON.parse(row.items || '[]') : row.items || [];
    const computedGrandTotal = (items || []).reduce((sum, it) => sum + ((Number(it.total) || 0) || ((Number(it.qty) || 0) * (Number(it.rate) || 0))), 0);
    const paid = Number(row.paidAtBilling ?? 0);
    const grandTotal = Number(row.totalAmount ?? computedGrandTotal ?? 0);
    res.json({
      ...row,
      items,
      grandTotal,
      paid,
      remaining: grandTotal - paid
    });
  });
});

app.put('/api/bills/:id', (req, res) => {
  const { id } = req.params;
  const { customerId, date, paidAtBilling, totalAmount, items, billSection, discount } = req.body;
  
  db.run(
    'UPDATE bills SET customerId = ?, date = ?, paidAtBilling = ?, totalAmount = ?, items = ?, discount = ?, billSection = ? WHERE id = ?',
    [customerId, date, paidAtBilling, totalAmount, JSON.stringify(items), Number(discount) || 0, billSection || 'normal', id],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      // Update or create corresponding customer_txns entry for this bill
      db.get('SELECT id FROM customer_txns WHERE billId = ?', [id], (txnErr, txnRow) => {
        if (txnErr) {
          console.error('Error fetching txn for bill update:', txnErr);
          return res.json({ success: true });
        }
        const payload = {
          customerId,
          type: 'bill',
          amount: Number(totalAmount) || 0,
          date: date,
          note: `Bill #${id}`,
          billNo: null,
          paidAtBilling: Number(paidAtBilling) || 0,
          billId: id,
          billSection: billSection || 'normal'
        };
        // Try to determine billNo from bills table
        db.get('SELECT billNo FROM bills WHERE id = ?', [id], (bErr, bRow) => {
          if (!bErr && bRow && bRow.billNo) payload.billNo = bRow.billNo;
          if (txnRow && txnRow.id) {
            db.run(
              'UPDATE customer_txns SET customerId = ?, type = ?, amount = ?, date = ?, note = ?, billNo = ?, paidAtBilling = ?, billSection = ? WHERE id = ?',
              [payload.customerId, payload.type, payload.amount, payload.date, payload.note, payload.billNo, payload.paidAtBilling, payload.billSection, txnRow.id],
              function (uErr) {
                if (uErr) console.error('Failed to update customer_txn for bill:', uErr);
                return res.json({ success: true });
              }
            );
          } else {
            const newTxnId = id + '-txn';
            db.run(
              'INSERT INTO customer_txns (id, customerId, type, amount, date, note, billNo, paidAtBilling, billId, billSection) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
              [newTxnId, payload.customerId, payload.type, payload.amount, payload.date, payload.note, payload.billNo, payload.paidAtBilling, payload.billId, payload.billSection],
              function (iErr) {
                if (iErr) console.error('Failed to insert customer_txn for bill update:', iErr);
                return res.json({ success: true });
              }
            );
          }
        });
      });
    }
  );
});

app.delete('/api/bills/:id', (req, res) => {
  const { id } = req.params;
  db.run('DELETE FROM bills WHERE id = ?', [id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    db.run('DELETE FROM customer_txns WHERE billId = ?', [id], function (txnErr) {
      if (txnErr) return res.status(500).json({ error: txnErr.message });
      res.json({ success: true });
    });
  });
});

// ========== BILL COUNTER ==========
app.get('/api/bill-counter', (req, res) => {
  db.get('SELECT counter FROM bill_counter LIMIT 1', (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ counter: row?.counter || 0 });
  });
});

// Start Server
function startServer(port) {
  const server = app.listen(port, () => {
    console.log(`🛍️ Shop Manager running on http://localhost:${port}`);
    console.log(`📱 Open the app in your browser to get started!`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE' && port === DEFAULT_PORT) {
      console.warn(`Port ${DEFAULT_PORT} is busy. Trying ${DEFAULT_PORT + 1}...`);
      startServer(DEFAULT_PORT + 1);
      return;
    }

    console.error('Server failed to start:', err);
    process.exit(1);
  });
}

startServer(Number(process.env.PORT) || DEFAULT_PORT);

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\nClosing database...');
  db.close((err) => {
    if (err) console.error(err);
    process.exit(0);
  });
});
