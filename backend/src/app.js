const express = require('express');
const cors = require('cors');
const healthRoutes = require('./routes/healthRoutes');
const memberRoutes = require('./routes/memberRoutes');
const bookRoutes = require('./routes/bookRoutes');
const offerRoutes = require('./routes/offerRoutes');
const loanRoutes = require('./routes/loanRoutes');
const chatImportRoutes = require('./routes/chatImportRoutes');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');

const app = express();

app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
}));
app.use(express.json());

app.get('/', (req, res) => {
  res.status(200).json({
    message: 'Book lending API',
    health: '/api/health',
  });
});

app.use('/api/health', healthRoutes);
app.use('/api/members', memberRoutes);
app.use('/api/books', bookRoutes);
app.use('/api/offers', offerRoutes);
app.use('/api/loans', loanRoutes);
app.use('/api/chat-import', chatImportRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
