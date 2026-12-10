require('dotenv').config();
const express = require('express');
const path = require('path');
const api = require('./src/app');

const app = express();
app.use(express.json());
app.use('/api', api);
app.use(express.static(path.join(__dirname, 'public')));
app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

const port = process.env.PORT || 3000;
if (require.main === module) app.listen(port, () => console.log(`Roam is running at http://localhost:${port}`));
module.exports = app;
