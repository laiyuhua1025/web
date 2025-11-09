// server.js — 可直接使用的一體式後端
const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const bcrypt = require("bcrypt");
const sqlite3 = require("sqlite3").verbose();
const multer = require("multer");

const app = express();
const PORT = 3000;

// ====== 中介層 ======
app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// ====== 靜態資源 (前端與上傳檔) ======
const PUBLIC_DIR = path.join(__dirname, "public");
const UPLOAD_DIR = path.join(__dirname, "uploads");
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

app.use(express.static(PUBLIC_DIR));                 // / -> public/index.html
app.use("/uploads", express.static(UPLOAD_DIR));     // 圖片 URL: /uploads/<filename>

// ====== 檔案上傳 (multer) ======
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    // 唯一檔名：時間戳_隨機_原始副檔名
    const ext = path.extname(file.originalname) || ".jpg";
    const safeBase = path.basename(file.originalname, ext).replace(/[^\w\-]+/g, "_");
    cb(null, `${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${safeBase}${ext}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
});

// ====== SQLite 初始化 ======
const DB_FILE = path.join(__dirname, "database.sqlite");
const db = new sqlite3.Database(DB_FILE);

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      studentId TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      password TEXT NOT NULL
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      author TEXT NOT NULL,
      content TEXT NOT NULL,
      category TEXT NOT NULL,
      city TEXT,
      image TEXT,
      timestamp TEXT NOT NULL,
      likes INTEGER NOT NULL DEFAULT 0
    )
  `);
});

// ====== 工具：統一錯誤處理回覆 ======
function handleDbError(res, err, fallback = "伺服器錯誤") {
  console.error(err);
  res.status(500).json({ message: fallback });
}

// ====== API：註冊 ======
app.post("/api/register", (req, res) => {
  const { studentId, name, password } = req.body;
  if (!studentId || !name || !password) {
    return res.status(400).json({ message: "請完整填寫所有欄位" });
  }

  const hashed = bcrypt.hashSync(password, 10);
  const sql = "INSERT INTO users (studentId, name, password) VALUES (?, ?, ?)";
  db.run(sql, [studentId.trim(), name.trim(), hashed], function (err) {
    if (err) {
      if (String(err.message).includes("UNIQUE")) {
        return res.status(400).json({ message: "該學號已被註冊" });
      }
      return handleDbError(res, err, "註冊失敗");
    }
    res.json({ message: "註冊成功！" });
  });
});

// ====== API：登入 ======
app.post("/api/login", (req, res) => {
  const { studentId, password } = req.body;
  if (!studentId || !password) {
    return res.status(400).json({ message: "請輸入學號與密碼" });
  }

  const sql = "SELECT * FROM users WHERE studentId = ?";
  db.get(sql, [studentId.trim()], (err, row) => {
    if (err) return handleDbError(res, err);
    if (!row) return res.status(400).json({ message: "查無此帳號" });
    const ok = bcrypt.compareSync(password, row.password);
    if (!ok) return res.status(400).json({ message: "密碼錯誤" });

    res.json({
      message: "登入成功！",
      user: { id: row.id, studentId: row.studentId, name: row.name },
    });
  });
});

// ====== API：取得所有貼文 ======
app.get("/api/posts", (req, res) => {
  const sql = "SELECT * FROM posts ORDER BY id DESC";
  db.all(sql, [], (err, rows) => {
    if (err) return handleDbError(res, err, "無法讀取貼文");
    res.json(rows);
  });
});

// ====== API：新增貼文（含圖片上傳、城市欄位） ======
app.post("/api/posts", upload.single("image"), (req, res) => {
  const { author, content, category, city } = req.body;
  if (!author || !content || !category) {
    // city 可選
    // 圖片可選
    // 但 author/content/category 必填
    return res.status(400).json({ message: "請填寫必要欄位" });
  }

  const image = req.file ? req.file.filename : null;
  const timestamp = new Date().toISOString();

  const sql = `
    INSERT INTO posts (author, content, category, city, image, timestamp, likes)
    VALUES (?, ?, ?, ?, ?, ?, 0)
  `;
  db.run(sql, [author, content, category, city || null, image, timestamp], function (err) {
    if (err) return handleDbError(res, err, "新增貼文失敗");
    res.json({ message: "貼文已發布！", id: this.lastID });
  });
});

// ====== API：按讚 ======
app.post("/api/posts/:id/like", (req, res) => {
  const id = req.params.id;
  const sql = "UPDATE posts SET likes = likes + 1 WHERE id = ?";
  db.run(sql, [id], function (err) {
    if (err) return handleDbError(res, err, "按讚失敗");
    if (this.changes === 0) return res.status(404).json({ message: "找不到貼文" });
    res.json({ message: "已按讚！" });
  });
});

// ====== API：刪除貼文（僅限作者本人） ======
// ✅ 更穩的刪除貼文：優先用 studentId 驗證作者，其次才用 name 比對
app.delete("/api/posts/:id", (req, res) => {
  const id = req.params.id;
  const author = (req.query.author || "").trim();
  const studentId = (req.query.studentId || "").trim();

  console.log("[DELETE] /api/posts/:id", { id, author, studentId });

  if (!author && !studentId) {
    return res.status(400).json({ message: "缺少作者資訊（需要 author 或 studentId）" });
  }

  const getSql = "SELECT id, author, image, city, category, timestamp FROM posts WHERE id = ?";
  db.get(getSql, [id], (err, row) => {
    if (err) {
      console.error("DB 查詢貼文錯誤：", err);
      return res.status(500).json({ message: "伺服器錯誤（查詢貼文）" });
    }
    if (!row) {
      return res.status(404).json({ message: "找不到貼文" });
    }

    // 如果帶了 studentId → 用使用者表驗證
    const doDelete = () => {
      const delSql = "DELETE FROM posts WHERE id = ?";
      db.run(delSql, [id], function (err2) {
        if (err2) {
          console.error("DB 刪除錯誤：", err2);
          return res.status(500).json({ message: "刪除失敗（資料庫）" });
        }

        // 刪圖片（若有）
        if (row.image) {
          const filePath = path.join(UPLOAD_DIR, row.image);
          fs.unlink(filePath, (e) => {
            if (e) console.warn("刪除圖片警告：", e.message);
          });
        }

        console.log("✅ 貼文已刪除：", id);
        return res.json({ message: "刪除成功" });
      });
    };

    if (studentId) {
      // 以學號驗證作者（最可靠）
      const uSql = "SELECT name FROM users WHERE studentId = ?";
      db.get(uSql, [studentId], (e2, u) => {
        if (e2) {
          console.error("DB 查詢使用者錯誤：", e2);
          return res.status(500).json({ message: "伺服器錯誤（查詢使用者）" });
        }
        if (!u) return res.status(403).json({ message: "無權刪除此貼文（查無此學號）" });

        if (u.name !== row.author) {
          console.warn("作者不符：", { fromUserName: u.name, postAuthor: row.author });
          return res.status(403).json({ message: "無權刪除此貼文（作者不符）" });
        }
        // OK
        doDelete();
      });
    } else {
      // 沒有 studentId，回退用 name 比對（舊資料相容）
      if (author !== row.author) {
        console.warn("作者不符（name 比對）：", { author, postAuthor: row.author });
        return res.status(403).json({ message: "無權刪除此貼文（作者不符）" });
      }
      doDelete();
    }
  });
});


// ====== 導向首頁（可選） ======
app.get("/", (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});

// ====== 啟動 ======
app.listen(PORT, () => {
  console.log(`✅ 伺服器運行中：http://localhost:${PORT}`);
  console.log(`📁 靜態檔案：public/  |  上傳目錄：uploads/`);
});
