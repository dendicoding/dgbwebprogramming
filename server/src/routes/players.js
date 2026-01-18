const express = require('express');
const db = require('../db');

const router = express.Router();

// GET /api/players?q=query - Search players across all teams
router.get('/', async (req, res) => {
  try {
    const { q } = req.query;
    let query = `
      SELECT p.id, p.name, p.surname, p.jersey_number, p.team_id,
             t.name as team_name,
             tour.name as tournament_name,
             s.name as sport
      FROM players p
      JOIN teams t ON p.team_id = t.id
      JOIN tournaments tour ON t.tournament_id = tour.id
      JOIN sports s ON tour.sport_id = s.id
    `;
    let params = [];

    if (q) {
      query += ' WHERE LOWER(p.name) LIKE LOWER($1) OR LOWER(p.surname) LIKE LOWER($1) OR LOWER(CONCAT(p.name, \' \', p.surname)) LIKE LOWER($1)';
      params.push(`%${q}%`);
    }

    query += ' ORDER BY p.surname, p.name';

    const result = await db.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Get players error:', error);
    res.status(500).json({ error: 'Failed to fetch players' });
  }
});

// GET /api/players/:id - Get player details
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    const result = await db.query(
      `SELECT p.id, p.name, p.surname, p.jersey_number, p.team_id,
              t.name as team_name,
              tour.name as tournament_name,
              s.name as sport
       FROM players p
       JOIN teams t ON p.team_id = t.id
       JOIN tournaments tour ON t.tournament_id = tour.id
       JOIN sports s ON tour.sport_id = s.id
       WHERE p.id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Player not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Get player error:', error);
    res.status(500).json({ error: 'Failed to fetch player' });
  }
});

module.exports = router;
