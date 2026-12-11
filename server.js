const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const DATA_FILE = '/opt/cloud-note/notes.json';

// 从环境变量读取密码，防止在公开仓库泄露
const MY_SECRET_PASSWORD = process.env.NOTE_PASSWORD || "123456";

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function readNotes() {
  if (!fs.existsSync(DATA_FILE)) return [];
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function saveNotes(notes) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(notes, null, 2), 'utf8');
}

function checkAuth(req, res, next) {
  if (req.headers['authorization'] !== MY_SECRET_PASSWORD) {
    return res.status(401).json({ error: '密码错误' });
  }
  next();
}

app.get('/api/notes', checkAuth, (req, res) => {
  res.json(readNotes());
});

app.post('/api/notes', checkAuth, (req, res) => {
  const { content } = req.body;
  if (!content || !content.trim()) return res.status(400).json({ error: '内容不能为空' });
  const notes = readNotes();
  const newNote = {
    id: Date.now(),
    content: content.trim(),
    updated_at: new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })
  };
  notes.unshift(newNote);
  saveNotes(notes);
  res.json(newNote);
});

app.delete('/api/notes/:id', checkAuth, (req, res) => {
  const id = Number(req.params.id);
  const notes = readNotes().filter(n => n.id !== id);
  saveNotes(notes);
  res.json({ success: true });
});

app.listen(3005, '127.0.0.1', () => {
  console.log('云笔记已启动：127.0.0.1:3005');
});
