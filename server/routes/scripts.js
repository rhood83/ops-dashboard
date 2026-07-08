const express  = require('express');
const router   = express.Router();
const { spawn } = require('child_process');
const path     = require('path');

const PS_SCRIPTS = process.env.PS_SCRIPTS_PATH || 'C:\\SharePointScripts';
const PS_REVIEW  = process.env.PS_REVIEW_PATH  || 'C:\\SPReview';

// Helper — run a PowerShell script and stream output back
function runScript(scriptPath, args) {
  return new Promise((resolve, reject) => {
    const ps = spawn('powershell.exe', [
      '-NonInteractive',
      '-ExecutionPolicy', 'Bypass',
      '-File', scriptPath,
      ...args,
    ]);

    let stdout = '';
    let stderr = '';
    ps.stdout.on('data', d => { stdout += d.toString(); });
    ps.stderr.on('data', d => { stderr += d.toString(); });
    ps.on('close', code => {
      resolve({ exitCode: code, stdout, stderr });
    });
    ps.on('error', err => reject(err));
  });
}

// POST /api/scripts/provision
// Body: { clientName, clientType, allowedDomains }
router.post('/provision', async (req, res) => {
  const { clientName, clientType, allowedDomains } = req.body;

  if (!clientName || !clientType || !allowedDomains) {
    return res.status(400).json({ ok: false, error: 'clientName, clientType and allowedDomains are required' });
  }
  if (!['CDL', 'SPS'].includes(clientType)) {
    return res.status(400).json({ ok: false, error: 'clientType must be CDL or SPS' });
  }

  const scriptPath = path.join(PS_SCRIPTS, 'New-ClientSite.ps1');
  const domains    = Array.isArray(allowedDomains) ? allowedDomains : allowedDomains.split(/\s+/);

  try {
    const result = await runScript(scriptPath, [
      '-ClientName',     clientName,
      '-ClientType',     clientType,
      '-AllowedDomains', domains.join(' '),
    ]);
    res.json({ ok: result.exitCode === 0, ...result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/scripts/clean
// Body: { clientName }
router.post('/clean', async (req, res) => {
  const { clientName } = req.body;
  if (!clientName) return res.status(400).json({ ok: false, error: 'clientName is required' });

  const scriptPath = path.join(PS_SCRIPTS, 'Clean-ClientSite.ps1');
  try {
    const result = await runScript(scriptPath, ['-ClientName', clientName]);
    res.json({ ok: result.exitCode === 0, ...result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/scripts/review
// Body: { tenantName, outputFolder (optional) }
router.post('/review', async (req, res) => {
  const { tenantName, outputFolder } = req.body;
  if (!tenantName) return res.status(400).json({ ok: false, error: 'tenantName is required' });

  const scriptPath = path.join(PS_REVIEW, 'SharePoint-SecurityReview.ps1');
  const args = ['-TenantName', tenantName];
  if (outputFolder) args.push('-OutputFolder', outputFolder);

  try {
    const result = await runScript(scriptPath, args);
    res.json({ ok: result.exitCode === 0, ...result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

module.exports = router;
