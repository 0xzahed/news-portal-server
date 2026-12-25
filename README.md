# News Portal server

The backend for a news portal. It gets news from NewsAPI and stores it in MongoDB.

## Getting started

```bash
git clone https://github.com/0xzahed/news-portal-server.git
cd news-portal-server
npm install
npm start
```

## Settings

Create a `.env` file:

| Variable | Purpose |
|---|---|
| `DB_USER` | MongoDB user |
| `DB_PASS` | MongoDB password |
| `DB_CLUSTER` | MongoDB cluster address |
| `NEWS_API_KEY` | Your own NewsAPI key |
| `PORT` | Server port, 5000 by default |

## Routes

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/news` | Save news |

## Built with

Node.js, Express 5, MongoDB and Axios.
