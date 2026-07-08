const express = require('express');
const router  = express.Router();
const { exec } = require('child_process');

// ── Placeholder process names — replace these on the Azure VM ────────────────
const AGENTS = {
  email: {
    label:   'Email Agent',
    process: process.env.AGENT_EMAIL_PROCESS || 'email_agent.py',
    script:  process.env.AGENT_EMAIL_SCRIPT  || 'C:\\agents\\email_agent.py',
  },
  print: {
    label:   'Print Agent',
    process: process.env.AGENT_PRINT_PROCESS || 'print_agent.py',
    script:  process.env.AGENT_PRINT_SCRIPT  || 'C:\\agents\\print_agent.py',
  },
};

const POWERBI = {
  label:   'Power BI Gateway',
  process: process.env.POWERBI_PROCESS || 'PBIDesktopRS.exe',
  script:  process.env.POWERBI_SCRIPT  || 'C:\\Program Files\\On-premises data gateway\\EnterpriseGatewayConfigurator.exe',
};

// ── Helper: check if a process is running ────────────────────────────────────
function isRunning(processName) {
  return new Promise(resolve => {
    exec(`tasklist /FI "IMAGENAME eq ${processName}" /NH`, (err, stdout) => {
      resolve(!err && stdout.toLowerCase().includes(processName.toLowerCase()));
    });
  });
}

// ── Helper: kill a process ───────────────────────────────────────────────────
function killProcess(processName) {
  return new Promise(resolve => {
    exec(`taskkill /F /IM "${processName}" /T`, () => resolve());
  });
}

// ── Helper: launch a Python script ──────────────────────────────────────────
function launchPython(scriptPath) {
  return new Promise((resolve, reject) => {
    const python = process.env.PYTHON_PATH || 'python';
    exec(`start "" ${python} "${scriptPath}"`, { shell: true }, (err) => {
      if (err) reject(err); else resolve();
    });
  });
}

// ── Helper: launch an exe ────────────────────────────────────────────────────
function launchExe(exePath) {
  return new Promise((resolve, reject) => {
    exec(`start "" "${exePath}"`, { shell: true }, (err) => {
      if (err) reject(err); else resolve();
    });
  });
}

// ── GET /api/agents/status ───────────────────────────────────────────────────
router.get('/status', async (req, res) => {
  try {
    const [emailUp, printUp, pbiUp] = await Promise.all([
      isRunning(AGENTS.email.process),
      isRunning(AGENTS.print.process),
      isRunning(POWERBI.process),
    ]);

    res.json({
      ok: true,
      agents: [
        { id: 'email',   label: AGENTS.email.label,   running: emailUp },
        { id: 'print',   label: AGENTS.print.label,   running: printUp },
        { id: 'powerbi', label: POWERBI.label,         running: pbiUp,  requiresLogin: true },
      ]
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── POST /api/agents/restart/:id ─────────────────────────────────────────────
router.post('/restart/:id', async (req, res) => {
  const id = req.params.id;

  try {
    if (id === 'email' || id === 'print') {
      const agent = AGENTS[id];
      await killProcess(agent.process);
      await new Promise(r => setTimeout(r, 1000)); // brief pause
      await launchPython(agent.script);
      res.json({ ok: true, message: `${agent.label} restarted` });

    } else if (id === 'powerbi') {
      await killProcess(POWERBI.process);
      await new Promise(r => setTimeout(r, 1500));
      await launchExe(POWERBI.script);
      res.json({
        ok: true,
        message: 'Power BI Gateway restarted',
        requiresLogin: true,
        loginPrompt: 'Power BI Gateway has been restarted. Please open the Gateway app and sign in to reconnect.',
      });

    } else {
      res.status(400).json({ ok: false, error: 'Unknown agent ID' });
    }
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

module.exports = router;
