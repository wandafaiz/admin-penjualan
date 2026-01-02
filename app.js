const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bodyParser = require('body-parser');
const path = require('path');

const app = express();
const PORT = 3000;

// Setup EJS dan middleware
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static('public'));

// Setup database
const db = new sqlite3.Database('./toko.db');

// Inisialisasi database dan data dummy
db.serialize(() => {
  // Tabel Produk
  db.run(`CREATE TABLE IF NOT EXISTS Produk (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nama TEXT,
    harga REAL
  )`);

  // Tabel Stock
  db.run(`CREATE TABLE IF NOT EXISTS Stock (
    id_produk INTEGER PRIMARY KEY,
    jumlah_stock INTEGER,
    FOREIGN KEY (id_produk) REFERENCES Produk(id)
  )`);

  // Tabel Pembelian
  db.run(`CREATE TABLE IF NOT EXISTS Pembelian (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    id_produk INTEGER,
    jumlah INTEGER,
    tanggal TEXT DEFAULT CURRENT_TIMESTAMP,
    status TEXT DEFAULT 'aktif',
    FOREIGN KEY (id_produk) REFERENCES Produk(id)
  )`);

  // Insert 10 produk dummy jika belum ada
  const produkDummy = [
    ['Laptop', 5000000],
    ['Mouse', 50000],
    ['Keyboard', 150000],
    ['Monitor', 1000000],
    ['Printer', 800000],
    ['Headphone', 200000],
    ['Webcam', 300000],
    ['Router', 250000],
    ['SSD 256GB', 600000],
    ['Mousepad', 25000]
  ];
  produkDummy.forEach(([nama, harga]) => {
    db.run(`INSERT OR IGNORE INTO Produk (nama, harga) VALUES (?, ?)`, [nama, harga], function(err) {
      if (!err && this.lastID) {
        // Insert stock awal 100 untuk setiap produk
        db.run(`INSERT OR IGNORE INTO Stock (id_produk, jumlah_stock) VALUES (?, 100)`, [this.lastID]);
      }
    });
  });
});

// Route: Halaman utama (daftar produk dan stock)
app.get('/', (req, res) => {
  db.all(`
    SELECT p.id, p.nama, p.harga, s.jumlah_stock
    FROM Produk p
    LEFT JOIN Stock s ON p.id = s.id_produk
  `, [], (err, rows) => {
    if (err) return res.status(500).send('Error database');
    res.render('index', { produk: rows });
  });
});

// Route: Halaman input pembelian
app.get('/input-pembelian', (req, res) => {
  db.all(`SELECT id, nama FROM Produk`, [], (err, rows) => {
    if (err) return res.status(500).send('Error database');
    res.render('input-pembelian', { produk: rows });
  });
});

app.post('/input-pembelian', (req, res) => {
  const { id_produk, jumlah } = req.body;
  db.get(`SELECT jumlah_stock FROM Stock WHERE id_produk = ?`, [id_produk], (err, row) => {
    if (err || !row || row.jumlah_stock < jumlah) {
      return res.send('Stock tidak cukup!');
    }
    // Kurangi stock
    db.run(`UPDATE Stock SET jumlah_stock = jumlah_stock - ? WHERE id_produk = ?`, [jumlah, id_produk]);
    // Tambah pembelian
    db.run(`INSERT INTO Pembelian (id_produk, jumlah) VALUES (?, ?)`, [id_produk, jumlah]);
    res.redirect('/');
  });
});

// Route: Halaman cancel pembelian
app.get('/cancel-pembelian', (req, res) => {
  db.all(`
    SELECT pb.id, p.nama, pb.jumlah, pb.tanggal
    FROM Pembelian pb
    JOIN Produk p ON pb.id_produk = p.id
    WHERE pb.status = 'aktif'
  `, [], (err, rows) => {
    if (err) return res.status(500).send('Error database');
    res.render('cancel-pembelian', { pembelian: rows });
  });
});

app.post('/cancel-pembelian', (req, res) => {
  const { id_pembelian } = req.body;
  db.get(`SELECT id_produk, jumlah FROM Pembelian WHERE id = ? AND status = 'aktif'`, [id_pembelian], (err, row) => {
    if (err || !row) return res.send('Pembelian tidak ditemukan!');
    // Kembalikan stock
    db.run(`UPDATE Stock SET jumlah_stock = jumlah_stock + ? WHERE id_produk = ?`, [row.jumlah, row.id_produk]);
    // Update status pembelian
    db.run(`UPDATE Pembelian SET status = 'dibatalkan' WHERE id = ?`, [id_pembelian]);
    res.redirect('/');
  });
});

app.listen(PORT, () => {
  console.log(`Server berjalan di http://localhost:${PORT}`);
});