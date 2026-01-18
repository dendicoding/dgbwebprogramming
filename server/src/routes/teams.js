const express = require('express');
const db = require('../db');

const router = express.Router();

// GET /api/teams?q=query - Search teams across all tournaments
router.get('/', async (req, res) => {
  try {
    const { q } = req.query;
    let query = `
      SELECT t.id, t.name, t.tournament_id, 
             tour.name as tournament_name,
             s.name as sport
      FROM teams t
      JOIN tournaments tour ON t.tournament_id = tour.id
      JOIN sports s ON tour.sport_id = s.id
    `;
    let params = [];

    if (q) {
      query += ' WHERE LOWER(t.name) LIKE LOWER($1)';
      params.push(`%${q}%`);
    }

    query += ' ORDER BY t.name';

    const result = await db.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Get teams error:', error);
    res.status(500).json({ error: 'Failed to fetch teams' });
  }
});

// GET /api/teams/:id - Get team details
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    const result = await db.query(
      `SELECT t.id, t.name, t.tournament_id,
              tour.name as tournament_name,
              s.name as sport
       FROM teams t
       JOIN tournaments tour ON t.tournament_id = tour.id
       JOIN sports s ON tour.sport_id = s.id
       WHERE t.id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Team not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Get team error:', error);
    res.status(500).json({ error: 'Failed to fetch team' });
  }
});

module.exports = router;
