const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const connectDB = require('./config/db');
const reviewRoutes = require('./routes/reviewRoutes');

dotenv.config();

const startServer = async () => {
  await connectDB();

  const app = express();
  const PORT = process.env.PORT || 5000;

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(
    cors({
        origin: [
            'http://127.0.0.1:5500',
            'http://localhost:5500',
            'http://127.0.0.1:5501',
            'http://localhost:5501',
          ],
    })
  );
  app.use(express.json());

  const reviewLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    message: {
      message: 'Too many review submissions from this IP. Please try again after 15 minutes.',
    },
    standardHeaders: true,
    legacyHeaders: false,
  });

  // Apply rate limiting to POST /api/reviews only
  app.use('/api/reviews', (req, res, next) => {
    if (req.method === 'POST') {
      return reviewLimiter(req, res, next);
    }
    next();
  });

  app.use('/api/reviews', reviewRoutes);

  app.get('/', (req, res) => {
    res.json({ message: 'Sahya Wellness Residence Review API is running' });
  });

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
};

startServer();
