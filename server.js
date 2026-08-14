require("dotenv").config();
const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const Database = require("better-sqlite3");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const WA = process.env.WHATSAPP_NUMBER || "6282316886660";

if (!process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD || !process.env.JWT_SECRET) {
  throw new Error("Isi ADMIN_USERNAME, ADMIN_PASSWORD, dan JWT_SECRET di .env");
}

const db = new Database("jtip.db");
db.exec(`
CREATE TABLE IF NOT EXISTS rates (
 id INTEGER PRIMARY KEY CHECK(id=1),
 buy_rate INTEGER NOT NULL,
 sell_rate INTEGER NOT NULL,
 updated_at TEXT NOT NULL
);
`);
if (!db.prepare("SELECT id FROM rates WHERE id=1").get()) {
  db.prepare("INSERT INTO rates VALUES (1,2300,2450,?)").run(new Date().toISOString());
}

app.use(cors());
app.use(express.json());

const getRate = () => db.prepare("SELECT buy_rate,sell_rate,updated_at FROM rates WHERE id=1").get();

app.get("/api/rates", (_, res) => res.json(getRate()));

app.get("/api/config", (_, res) => res.json({ whatsapp: WA }));

app.post("/api/admin/login", (req,res) => {
  const {username,password} = req.body || {};
  if (username !== process.env.ADMIN_USERNAME || password !== process.env.ADMIN_PASSWORD)
    return res.status(401).json({message:"Username atau password salah."});
  const token = jwt.sign({role:"admin",username}, process.env.JWT_SECRET,{expiresIn:"8h"});
  res.json({token});
});

function adminOnly(req,res,next) {
  const h = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : "";
  try {
    const p = jwt.verify(token,process.env.JWT_SECRET);
    if (p.role !== "admin") throw new Error();
    next();
  } catch {
    res.status(401).json({message:"Sesi admin tidak valid."});
  }
}

app.patch("/api/admin/rates", adminOnly, (req,res) => {
  const buy = Math.round(Number(req.body?.buy_rate));
  const sell = Math.round(Number(req.body?.sell_rate));
  if (!Number.isFinite(buy)||!Number.isFinite(sell)||buy<=0||sell<=0)
    return res.status(400).json({message:"Kurs harus berupa angka lebih dari 0."});
  if (buy >= sell)
    return res.status(400).json({message:"Kurs beli harus lebih kecil dari kurs jual."});
  db.prepare("UPDATE rates SET buy_rate=?,sell_rate=?,updated_at=? WHERE id=1")
    .run(buy,sell,new Date().toISOString());
  res.json(getRate());
});

app.get("/api/health",(_,res)=>res.json({ok:true}));
app.listen(PORT,()=>console.log(`JTIP API aktif di port ${PORT}`));
