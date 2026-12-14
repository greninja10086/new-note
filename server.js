const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const app = express();
const DATA_FILE = fs.existsSync('/opt/cloud-note')
  ? '/opt/cloud-note/notes.json'
  : path.join(__dirname, 'notes.json');
const UPLOAD_DIR = path.join(path.dirname(DATA_FILE), 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// 从环境变量读取密码，防止在公开仓库泄露
const MY_SECRET_PASSWORD = process.env.NOTE_PASSWORD || "123456";

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(UPLOAD_DIR));

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD_DIR),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase() || '.png';
      cb(null, `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`);
    }
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('只能上传图片文件'));
  }
});

function readData() {
  const defaultNotebook = { id: 'default', name: '默认笔记本' };
  if (!fs.existsSync(DATA_FILE)) {
    return { notebooks: [defaultNotebook], notes: [] };
  }
  const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  // 兼容旧版：如果文件里还是以前那种纯列表，就自动帮旧笔记归类到“默认笔记本”
  if (Array.isArray(raw)) {
    return {
      notebooks: [defaultNotebook],
      notes: raw.map(n => ({ ...n, notebookId: n.notebookId || 'default' }))
    };
  }
  if (!raw.notebooks || !raw.notebooks.length) {
    raw.notebooks = [defaultNotebook];
  }
  raw.notes = (raw.notes || []).map(n => ({
    ...n,
    notebookId: n.notebookId || 'default'
  }));
  return raw;
}

function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function checkAuth(req, res, next) {
  if (req.headers['authorization'] !== MY_SECRET_PASSWORD) {
    return res.status(401).json({ error: '密码错误' });
  }
  next();
}

app.get('/api/notes', checkAuth, (req, res) => {
  const { notebookId } = req.query;
  const data = readData();
  if (notebookId && notebookId !== 'all') {
    return res.json(data.notes.filter(n => n.notebookId === notebookId));
  }
  res.json(data.notes);
});

app.post('/api/upload', checkAuth, (req, res) => {
  upload.single('image')(req, res, err => {
    if (err) return res.status(400).json({ error: err.message || '图片上传失败' });
    if (!req.file) return res.status(400).json({ error: '请选择图片' });
    res.json({ url: `/uploads/${req.file.filename}` });
  });
});

app.post('/api/notes', checkAuth, (req, res) => {
  const { content, notebookId, images } = req.body;
  const cleanContent = (content || '').trim();
  const cleanImages = Array.isArray(images)
    ? images.filter(u => typeof u === 'string' && u.startsWith('/uploads/'))
    : [];
  if (!cleanContent && !cleanImages.length) {
    return res.status(400).json({ error: '内容和图片不能同时为空' });
  }
  const data = readData();
  const validNotebook = data.notebooks.some(nb => nb.id === notebookId);
  const newNote = {
    id: Date.now(),
    notebookId: validNotebook ? notebookId : 'default',
    content: cleanContent,
    images: cleanImages,
    updated_at: new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })
  };
  data.notes.unshift(newNote);
  saveData(data);
  res.json(newNote);
});

app.put('/api/notes/:id', checkAuth, (req, res) => {
  const id = Number(req.params.id);
  const { content, notebookId, images } = req.body;
  const cleanContent = (content || '').trim();
  const cleanImages = Array.isArray(images)
    ? images.filter(u => typeof u === 'string' && u.startsWith('/uploads/'))
    : [];
  if (!cleanContent && !cleanImages.length) {
    return res.status(400).json({ error: '内容和图片不能同时为空' });
  }
  const data = readData();
  const note = data.notes.find(n => n.id === id);
  if (!note) {
    return res.status(404).json({ error: '笔记不存在' });
  }
  note.content = cleanContent;
  note.images = cleanImages;
  if (notebookId && data.notebooks.some(nb => nb.id === notebookId)) {
    note.notebookId = notebookId;
  }
  note.updated_at = new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' });
  saveData(data);
  res.json(note);
});

app.delete('/api/notes/:id', checkAuth, (req, res) => {
  const id = Number(req.params.id);
  const data = readData();
  data.notes = data.notes.filter(n => n.id !== id);
  saveData(data);
  res.json({ success: true });
});

app.get('/api/notebooks', checkAuth, (req, res) => {
  res.json(readData().notebooks);
});

app.post('/api/notebooks', checkAuth, (req, res) => {
  const { name } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: '笔记本名称不能为空' });
  }
  const trimmed = name.trim();
  const data = readData();
  if (data.notebooks.some(nb => nb.name === trimmed)) {
    return res.status(400).json({ error: '笔记本名称已存在' });
  }
  const newNotebook = { id: String(Date.now()), name: trimmed };
  data.notebooks.push(newNotebook);
  saveData(data);
  res.json(newNotebook);
});

app.delete('/api/notebooks/:id', checkAuth, (req, res) => {
  const id = req.params.id;
  if (id === 'default') {
    return res.status(400).json({ error: '默认笔记本不能删除' });
  }
  const data = readData();
  data.notes.forEach(n => {
    if (n.notebookId === id) n.notebookId = 'default';
  });
  data.notebooks = data.notebooks.filter(nb => nb.id !== id);
  saveData(data);
  res.json({ success: true });
});

const shareTokens = [];

function cleanExpiredTokens() {
  const now = Date.now();
  shareTokens.splice(0, shareTokens.length, ...shareTokens.filter(t => t.expiresAt > now));
}

app.post('/api/share/:id', checkAuth, (req, res) => {
  const noteId = Number(req.params.id);
  const data = readData();
  const note = data.notes.find(n => n.id === noteId);
  if (!note) {
    return res.status(404).json({ error: '笔记不存在' });
  }
  cleanExpiredTokens();
  const token = crypto.randomBytes(6).toString('hex');
  const expiresAt = Date.now() + 2 * 60 * 60 * 1000; // 2 hours
  shareTokens.push({ token, noteId: note.id, expiresAt });
  res.json({ token, expiresAt });
});

app.get('/api/shared/:token', (req, res) => {
  const { token } = req.params;
  cleanExpiredTokens();
  const tokenObj = shareTokens.find(t => t.token === token);
  if (!tokenObj) {
    return res.status(404).json({ error: '分享链接无效或已过期' });
  }
  const data = readData();
  const note = data.notes.find(n => n.id === tokenObj.noteId);
  if (!note) {
    // note deleted
    return res.status(404).json({ error: '笔记不存在' });
  }
  res.json(note);
});



app.get('/shared/:token', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'shared.html'));
});


app.listen(3005, '127.0.0.1', () => {
  console.log('云笔记已启动：127.0.0.1:3005');
});
