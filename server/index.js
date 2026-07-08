require('dotenv').config();
const express = require('express');
const path    = require('path');

const app  = express();
const PORT = process.env.PORT || 4000;

// Body parsing
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve the frontend
app.use(express.static(path.join(__dirname, '..', 'public')));

// API routes
app.use('/api/orders',  require('./routes/orders'));
app.use('/api/rhythm',  require('./routes/rhythm'));
app.use('/api/scripts', require('./routes/scripts'));
app.use('/api/webhook',   require('./routes/webhook'));
app.use('/api/converter', require('./routes/converter'));
app.use('/api/servers',   require('./routes/servers'));
app.use('/api/agents',    require('./routes/agents'));

// Health check
app.get('/api/ping', (req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

// Fallback — serve index.html for any non-API route
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('[error]', err.message);
  res.status(500).json({ ok: false, error: err.message });
});

app.listen(PORT, () => {
  console.log(`\n  Ops dashboard running at http://localhost:${PORT}\n`);
});
