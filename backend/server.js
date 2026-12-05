const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const { initDB } = require('./config/database');
const { uploadDir } = require('./middleware/uploadMiddleware');
const authRoutes = require('./routes/authRoutes');
const requestRoutes = require('./routes/requestRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

app.use('/css', express.static(path.join(__dirname, '../css')));
app.use('/js', express.static(path.join(__dirname, '../js')));
app.use('/html', express.static(path.join(__dirname, '../html')));
app.use('/uploads', express.static(uploadDir));

app.get('/api/health', (req, res) => {
  res.json({
    system: 'CampusCare Central Hub REST API',
    architecture: 'Hub-and-Spoke Pattern',
    databaseMode: 'MySQL Live Database (Strict Mode)'
  });
});

app.use('/api', authRoutes);
app.use('/api/requests', requestRoutes);

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../html/index.html'));
});

initDB().then(() => {
  app.listen(PORT, () => {
    console.log('====================================================');
    console.log(` CampusCare Hub Server running on http://localhost:${PORT}`);
    console.log(' Production Ready: Live MySQL & Security Code Format (STU-242939)');
    console.log('====================================================');
  });
});
