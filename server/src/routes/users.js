const express = require('express');
const db = require('../db');

const router = express.Router();

// GET /api/users?q=query - List of users (searchable)
router.get('/', async (req, res) => {
  try {
    const { q } = req.query;
    let query = `
      SELECT u.id, u.username, u.name, u.surname, u.created_at
      FROM users u
    `;
    let params = [];

    if (q) {
      query += ' WHERE LOWER(u.username) LIKE LOWER($1) OR LOWER(u.name) LIKE LOWER($1) OR LOWER(u.surname) LIKE LOWER($1)';
      params.push(`%${q}%`);
    }

    query += ' ORDER BY u.username';

    const result = await db.query(query, params);

    // Get tournaments created by each user
    const users = [];
    for (const user of result.rows) {
      const tournamentsResult = await db.query(
        `SELECT t.id, t.name, s.name as sport, ts.name as status, t.created_at 
         FROM tournaments t
         JOIN sports s ON t.sport_id = s.id
         JOIN tournament_statuses ts ON t.status_id = ts.id
         WHERE t.creator_id = $1 
         ORDER BY t.created_at DESC`,
        [user.id]
      );

      users.push({
        ...user,
        tournaments: tournamentsResult.rows
      });
    }

    res.json(users);
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// GET /api/users/:id - Details about a user with the specified id
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const userResult = await db.query(
      'SELECT id, username, name, surname, created_at FROM users WHERE id = $1',
      [id]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = userResult.rows[0];

    // Get tournaments created by user
    const tournamentsResult = await db.query(
      `SELECT t.id, t.name, s.name as sport, ts.name as status, t.max_teams, t.start_date, t.created_at 
       FROM tournaments t
       JOIN sports s ON t.sport_id = s.id
       JOIN tournament_statuses ts ON t.status_id = ts.id
       WHERE t.creator_id = $1 
       ORDER BY t.created_at DESC`,
      [id]
    );

    res.json({
      ...user,
      tournaments: tournamentsResult.rows
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ error: 'Failed to fetch user' });
  }
});

module.exports = router;
