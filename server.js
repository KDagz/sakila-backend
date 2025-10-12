const express = require('express');
const cors = require('cors');
const config = require('./config');

// Import routes
const filmRoutes = require('./routes/films');
const actorRoutes = require('./routes/actors');
const rentalRoutes = require('./routes/rentals');
const customerRoutes = require('./routes/customers');

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use('/api/films', filmRoutes);
app.use('/api/actors', actorRoutes);
app.use('/api/rentals', rentalRoutes);
app.use('/api/customers', customerRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ message: 'Sakila API is running!' });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Something went wrong!' });
});

const PORT = config.port || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
