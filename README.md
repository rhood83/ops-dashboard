# Ops Dashboard

Internal dashboard for client order monitoring, order rhythm alerts, and SharePoint provisioning.

## Prerequisites

- [Node.js v20+](https://nodejs.org)
- MariaDB running locally or accessible on the network
- PowerShell (for SharePoint script runner)

## Setup

```bash
# 1. Install dependencies
cd C:\ops-dashboard
npm install

# 2. Configure environment
#    Edit .env with your database credentials and script paths
notepad .env

# 3. Start the server
npm start
```

Then open **http://localhost:4000** in your browser.

## Development (auto-restart on file changes)

```bash
npm run dev
```

## .env reference

| Variable         | Description                              | Default              |
|------------------|------------------------------------------|----------------------|
| `DB_HOST`        | MariaDB host                             | localhost            |
| `DB_PORT`        | MariaDB port                             | 3306                 |
| `DB_NAME`        | Database name                            | —                    |
| `DB_USER`        | Database user                            | dashboard            |
| `DB_PASS`        | Database password                        | —                    |
| `PORT`           | Web server port                          | 4000                 |
| `PS_SCRIPTS_PATH`| Path to SharePointScripts folder         | C:\SharePointScripts |
| `PS_REVIEW_PATH` | Path to SPReview folder                  | C:\SPReview          |

## API endpoints

| Method | Path                     | Description                        |
|--------|--------------------------|------------------------------------|
| GET    | /api/ping                | Health check                       |
| GET    | /api/orders              | All active deliveries              |
| GET    | /api/orders/:id          | Line items for one delivery        |
| GET    | /api/rhythm              | Per-client rhythm analysis + alerts|
| POST   | /api/scripts/provision   | Run New-ClientSite.ps1             |
| POST   | /api/scripts/clean       | Run Clean-ClientSite.ps1           |
| POST   | /api/scripts/review      | Run SharePoint-SecurityReview.ps1  |

## Deploying to Azure VM

1. Copy the project folder to the VM (exclude `node_modules` and `.env`)
2. Run `npm install` on the VM
3. Create a `.env` file on the VM with the production database credentials
4. Use PM2 to run the server as a background service:

```bash
npm install -g pm2
pm2 start server/index.js --name ops-dashboard
pm2 save
pm2 startup
```

## Project structure

```
ops-dashboard/
├── server/
│   ├── index.js          Express app
│   ├── db.js             MariaDB connection pool
│   └── routes/
│       ├── orders.js     /api/orders
│       ├── rhythm.js     /api/rhythm
│       └── scripts.js    /api/scripts/*
├── public/
│   ├── index.html        Dashboard UI
│   ├── app.js            Frontend logic
│   └── style.css         Styles
├── .env                  Local config (not committed)
└── package.json
```
