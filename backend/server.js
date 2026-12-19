require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const mongoose = require('mongoose');
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');
const { initializeOwner } = require('./services/authService');
const { startRejectedApplicationRetention } = require('./services/rejectedApplicationRetentionService');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');
const { openRouterConfigured, openRouterModel } = require('./services/openRouterService');

const app = express();
const preferredPort = Number(process.env.PORT) || 5000;
const isTrustedOrigin = require('./config/origin');

app.use(cors({
  origin: (origin, callback) => {
    if (isTrustedOrigin(origin)) {
      callback(null, true);
      return;
    }

    callback(null, false);
  },
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.use('/api', (req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      status: 'unavailable',
      database: 'disconnected',
      message: 'MongoDB is unavailable. Please retry after it reconnects.',
    });
  }
  next();
});

app.use('/api/documents', require('./routes/documentRoutes'));
app.use('/api/jobs', require('./routes/jobRoutes'));
app.use('/api/jobs', require('./routes/dashboardRoutes'));
app.use('/api/cvs', require('./routes/cvRoutes'));
app.use('/api/evaluations', require('./routes/evaluationRoutes'));
app.use('/api/feedback', require('./routes/feedbackRoutes'));
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/owner', require('./routes/ownerRoutes'));
app.use('/api/contact', require('./routes/contactRoutes'));

app.get('/api/health', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    await mongoose.connection.db.command({ ping: 1 }, { timeoutMS: 3000 });
  } catch {
    return res.status(503).json({ status: 'unavailable', database: 'disconnected' });
  }
  res.json({
    message: 'CV Evolution API is running',
    status: 'ok',
    database: 'connected',
    port: req.socket.localPort,
    integrations: {
      openrouter: {
        configured: openRouterConfigured,
        model: openRouterModel,
      },
    },
  });
});

app.get('/uploads/:fileName', require('./controllers/documentController').serveJobImage);

app.use(notFound);
app.use(errorHandler);

const startServer = async () => {
  try {
    await connectDB();
    await initializeOwner();
    startRejectedApplicationRetention();
    const server = app.listen(preferredPort, () => {
      console.log(`Server running on http://localhost:${preferredPort}`);
    });
    server.on('error', (error) => {
      console.error('Unable to listen on port', preferredPort, error.message);
      process.exit(1);
    });
  } catch (error) {
    console.error('Unable to start server:', error.name, error.code || '',
      error.message.includes('://') ? 'Check database configuration.' : error.message);
    process.exit(1);
  }
};

if (require.main === module) startServer();
module.exports = app;
