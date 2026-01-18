const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const soap = require('soap');
const fs = require('fs');
const path = require('path');

// Import routes
const authRoutes = require('./src/routes/auth');
const fieldsRoutes = require('./src/routes/fields');
const tournamentsRoutes = require('./src/routes/tournaments');
const matchesRoutes = require('./src/routes/matches');
const usersRoutes = require('./src/routes/users');
const teamsRoutes = require('./src/routes/teams');
const playersRoutes = require('./src/routes/players');

// Import SOAP service
const soapService = require('./src/soap/service');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Logging middleware
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
  next();
});

// REST API Routes
app.use('/api/auth', authRoutes);
app.use('/api/fields', fieldsRoutes);
app.use('/api/tournaments', tournamentsRoutes);
app.use('/api/matches', matchesRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/teams', teamsRoutes);
app.use('/api/players', playersRoutes);

// Whoami endpoint (also accessible via /api/whoami)
const { authenticateToken } = require('./src/middleware/auth');
app.get('/api/whoami', authenticateToken, async (req, res) => {
  try {
    const db = require('./src/db');
    const result = await db.query(
      'SELECT id, username, name, surname, created_at FROM users WHERE id = $1',
      [req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Whoami error:', error);
    res.status(500).json({ error: 'Failed to get user info' });
  }
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// SOAP Web Service
const wsdlPath = path.join(__dirname, 'src', 'soap', 'service.wsdl');
const xml = fs.readFileSync(wsdlPath, 'utf8');

// Start server
app.listen(PORT, async () => {
  console.log(`REST API Server running on port ${PORT}`);
  
  // Start SOAP service on different endpoint
  soap.listen(app, '/soap', soapService, xml);
  console.log(`SOAP Service available at http://localhost:${PORT}/soap?wsdl`);
  
  console.log('\nAvailable endpoints:');
  console.log('- REST API: http://localhost:' + PORT + '/api');
  console.log('- SOAP Service: http://localhost:' + PORT + '/soap?wsdl');
  console.log('- Health Check: http://localhost:' + PORT + '/health');
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal Server Error'
  });
});

module.exports = app;
