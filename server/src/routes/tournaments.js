const express = require('express');
const db = require('../db');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

// GET /api/tournaments?q=query - List of tournaments
router.get('/', async (req, res) => {
  try {
    const { q } = req.query;
    let query = `
      SELECT t.id, t.name, s.name as sport, t.max_teams, t.start_date, 
             ts.name as status, t.creator_id, t.created_at,
             u.username as creator_username, u.name as creator_name, u.surname as creator_surname
      FROM tournaments t
      JOIN users u ON t.creator_id = u.id
      JOIN sports s ON t.sport_id = s.id
      JOIN tournament_statuses ts ON t.status_id = ts.id
    `;
    let params = [];

    if (q) {
      query += ' WHERE LOWER(t.name) LIKE LOWER($1) OR LOWER(s.name) LIKE LOWER($1)';
      params.push(`%${q}%`);
    }

    query += ' ORDER BY t.created_at DESC';

    const result = await db.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Get tournaments error:', error);
    res.status(500).json({ error: 'Failed to fetch tournaments' });
  }
});

// POST /api/tournaments - Create a new tournament (authenticated)
router.post('/', authenticateToken, async (req, res) => {
  try {
    const { name, sport, max_teams, start_date } = req.body;
    const creatorId = req.user.id;

    // Validation
    if (!name || !sport || !max_teams || !start_date) {
      return res.status(400).json({ error: 'All fields are required' });
    }

    if (!['football', 'volleyball', 'basketball'].includes(sport)) {
      return res.status(400).json({ error: 'Invalid sport. Must be football, volleyball, or basketball' });
    }

    if (max_teams < 2) {
      return res.status(400).json({ error: 'max_teams must be at least 2' });
    }

    const result = await db.query(
      `INSERT INTO tournaments (name, sport_id, max_teams, start_date, creator_id, status_id) 
       VALUES ($1, (SELECT id FROM sports WHERE name = $2), $3, $4, $5, (SELECT id FROM tournament_statuses WHERE name = 'active')) 
       RETURNING id, name, max_teams, start_date, creator_id, created_at,
                 (SELECT name FROM sports WHERE id = sport_id) as sport,
                 (SELECT name FROM tournament_statuses WHERE id = status_id) as status`,
      [name, sport, max_teams, start_date, creatorId]
    );

    res.status(201).json({
      message: 'Tournament created successfully',
      tournament: result.rows[0]
    });
  } catch (error) {
    console.error('Create tournament error:', error);
    res.status(500).json({ error: 'Failed to create tournament' });
  }
});

// GET /api/tournaments/:id - Tournament details
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `SELECT t.id, t.name, s.name as sport, t.max_teams, t.start_date, 
              ts.name as status, t.creator_id, t.created_at,
              u.username as creator_username, u.name as creator_name, u.surname as creator_surname
       FROM tournaments t
       JOIN users u ON t.creator_id = u.id
       JOIN sports s ON t.sport_id = s.id
       JOIN tournament_statuses ts ON t.status_id = ts.id
       WHERE t.id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Tournament not found' });
    }

    const tournament = result.rows[0];

    // Get teams
    const teamsResult = await db.query(
      'SELECT * FROM teams WHERE tournament_id = $1 ORDER BY name',
      [id]
    );

    // Get players for each team
    const teams = [];
    for (const team of teamsResult.rows) {
      const playersResult = await db.query(
        'SELECT * FROM players WHERE team_id = $1 ORDER BY jersey_number, surname',
        [team.id]
      );
      teams.push({
        ...team,
        players: playersResult.rows
      });
    }

    // Get matches
    const matchesResult = await db.query(
      `SELECT m.id, m.tournament_id, m.team1_id, m.team2_id, m.match_date, 
              m.field_id, m.team1_score, m.team2_score, m.created_at,
              ms.name as status,
              t1.name as team1_name, 
              t2.name as team2_name,
              f.name as field_name
       FROM matches m
       JOIN teams t1 ON m.team1_id = t1.id
       JOIN teams t2 ON m.team2_id = t2.id
       JOIN match_statuses ms ON m.status_id = ms.id
       LEFT JOIN fields f ON m.field_id = f.id
       WHERE m.tournament_id = $1
       ORDER BY m.match_date, m.id`,
      [id]
    );

    res.json({
      ...tournament,
      teams,
      matches: matchesResult.rows
    });
  } catch (error) {
    console.error('Get tournament error:', error);
    res.status(500).json({ error: 'Failed to fetch tournament' });
  }
});

// PUT /api/tournaments/:id - Edit tournament data
router.put('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, sport, max_teams, start_date } = req.body;
    const userId = req.user.id;

    // Check if tournament exists and user is creator
    const tournamentResult = await db.query(
      'SELECT * FROM tournaments WHERE id = $1',
      [id]
    );

    if (tournamentResult.rows.length === 0) {
      return res.status(404).json({ error: 'Tournament not found' });
    }

    const tournament = tournamentResult.rows[0];

    if (tournament.creator_id !== userId) {
      return res.status(403).json({ error: 'Only the creator can edit this tournament' });
    }

    // Build update query
    const updates = [];
    const params = [];
    let paramCount = 1;

    if (name !== undefined) {
      updates.push(`name = $${paramCount++}`);
      params.push(name);
    }

    if (sport !== undefined) {
      if (!['football', 'volleyball', 'basketball'].includes(sport)) {
        return res.status(400).json({ error: 'Invalid sport. Must be football, volleyball, or basketball' });
      }
      updates.push(`sport_id = (SELECT id FROM sports WHERE name = $${paramCount++})`);
      params.push(sport);
    }

    if (max_teams !== undefined) {
      if (max_teams < 2) {
        return res.status(400).json({ error: 'max_teams must be at least 2' });
      }
      updates.push(`max_teams = $${paramCount++}`);
      params.push(max_teams);
    }

    if (start_date !== undefined) {
      updates.push(`start_date = $${paramCount++}`);
      params.push(start_date);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    params.push(id);
    const query = `UPDATE tournaments SET ${updates.join(', ')} WHERE id = $${paramCount}`;

    await db.query(query, params);

    // Fetch updated tournament with denormalized data
    const updatedResult = await db.query(
      `SELECT t.id, t.name, s.name as sport, t.max_teams, t.start_date, 
              ts.name as status, t.creator_id, t.created_at
       FROM tournaments t
       JOIN sports s ON t.sport_id = s.id
       JOIN tournament_statuses ts ON t.status_id = ts.id
       WHERE t.id = $1`,
      [id]
    );

    res.json({
      message: 'Tournament updated successfully',
      tournament: updatedResult.rows[0]
    });
  } catch (error) {
    console.error('Update tournament error:', error);
    res.status(500).json({ error: 'Failed to update tournament' });
  }
});

// DELETE /api/tournaments/:id - Delete the tournament (creator only)
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    // Check if tournament exists and user is creator
    const result = await db.query(
      'SELECT * FROM tournaments WHERE id = $1',
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Tournament not found' });
    }

    const tournament = result.rows[0];

    if (tournament.creator_id !== userId) {
      return res.status(403).json({ error: 'Only the creator can delete this tournament' });
    }

    await db.query('DELETE FROM tournaments WHERE id = $1', [id]);

    res.json({ message: 'Tournament deleted successfully' });
  } catch (error) {
    console.error('Delete tournament error:', error);
    res.status(500).json({ error: 'Failed to delete tournament' });
  }
});

// POST /api/tournaments/:id/teams - Add team to tournament
router.post('/:id/teams', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { name } = req.body;
    const userId = req.user.id;

    if (!name) {
      return res.status(400).json({ error: 'Team name is required' });
    }

    // Check tournament exists and user is creator
    const tournamentResult = await db.query(
      'SELECT * FROM tournaments WHERE id = $1',
      [id]
    );

    if (tournamentResult.rows.length === 0) {
      return res.status(404).json({ error: 'Tournament not found' });
    }

    const tournament = tournamentResult.rows[0];

    if (tournament.creator_id !== userId) {
      return res.status(403).json({ error: 'Only the creator can add teams' });
    }

    // Check if max teams reached
    const teamsCount = await db.query(
      'SELECT COUNT(*) FROM teams WHERE tournament_id = $1',
      [id]
    );

    if (parseInt(teamsCount.rows[0].count) >= tournament.max_teams) {
      return res.status(400).json({ error: 'Maximum number of teams reached' });
    }

    // Create team
    const result = await db.query(
      'INSERT INTO teams (tournament_id, name) VALUES ($1, $2) RETURNING *',
      [id, name]
    );

    const team = result.rows[0];

    // Initialize standings for this team
    await db.query(
      'INSERT INTO standings (tournament_id, team_id) VALUES ($1, $2)',
      [id, team.id]
    );

    res.status(201).json({
      message: 'Team added successfully',
      team
    });
  } catch (error) {
    if (error.code === '23505') { // Unique violation
      return res.status(409).json({ error: 'Team name already exists in this tournament' });
    }
    console.error('Add team error:', error);
    res.status(500).json({ error: 'Failed to add team' });
  }
});

// POST /api/tournaments/:id/teams/:teamId/players - Add player to team
router.post('/:id/teams/:teamId/players', authenticateToken, async (req, res) => {
  try {
    const { id, teamId } = req.params;
    const { name, surname, jersey_number } = req.body;
    const userId = req.user.id;

    if (!name || !surname) {
      return res.status(400).json({ error: 'Player name and surname are required' });
    }

    // Check tournament exists and user is creator
    const tournamentResult = await db.query(
      'SELECT * FROM tournaments WHERE id = $1',
      [id]
    );

    if (tournamentResult.rows.length === 0) {
      return res.status(404).json({ error: 'Tournament not found' });
    }

    if (tournamentResult.rows[0].creator_id !== userId) {
      return res.status(403).json({ error: 'Only the creator can add players' });
    }

    // Check team exists and belongs to tournament
    const teamResult = await db.query(
      'SELECT * FROM teams WHERE id = $1 AND tournament_id = $2',
      [teamId, id]
    );

    if (teamResult.rows.length === 0) {
      return res.status(404).json({ error: 'Team not found in this tournament' });
    }

    // Create player
    const result = await db.query(
      'INSERT INTO players (team_id, name, surname, jersey_number) VALUES ($1, $2, $3, $4) RETURNING *',
      [teamId, name, surname, jersey_number || null]
    );

    res.status(201).json({
      message: 'Player added successfully',
      player: result.rows[0]
    });
  } catch (error) {
    console.error('Add player error:', error);
    res.status(500).json({ error: 'Failed to add player' });
  }
});

// POST /api/tournaments/:id/matches/generate - Generate match schedule
router.post('/:id/matches/generate', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    // Check tournament exists and user is creator
    const tournamentResult = await db.query(
      `SELECT t.*, s.name as sport 
       FROM tournaments t 
       JOIN sports s ON t.sport_id = s.id 
       WHERE t.id = $1`,
      [id]
    );

    if (tournamentResult.rows.length === 0) {
      return res.status(404).json({ error: 'Tournament not found' });
    }

    const tournament = tournamentResult.rows[0];

    if (tournament.creator_id !== userId) {
      return res.status(403).json({ error: 'Only the creator can generate matches' });
    }

    // Get all teams
    const teamsResult = await db.query(
      'SELECT * FROM teams WHERE tournament_id = $1 ORDER BY id',
      [id]
    );

    const teams = teamsResult.rows;

    if (teams.length < 2) {
      return res.status(400).json({ error: 'At least 2 teams are required to generate matches' });
    }

    // Delete existing matches and standings
    await db.query('DELETE FROM matches WHERE tournament_id = $1', [id]);
    await db.query('DELETE FROM standings WHERE tournament_id = $1', [id]);

    // Define match durations by sport (in minutes)
    const matchDurations = {
      'football': 90,
      'volleyball': 60,
      'basketball': 60
    };

    const matchDuration = matchDurations[tournament.sport] || 90;

    // Start scheduling from tournament start_date at 9:00 AM
    let currentDate = new Date(tournament.start_date);
    currentDate.setHours(9, 0, 0, 0);

    const startHour = 9;   // 09:00
    const endHour = 21;    // Last match can start at 21:00

    // Generate round-robin matches
    const matches = [];
    for (let i = 0; i < teams.length; i++) {
      for (let j = i + 1; j < teams.length; j++) {
        matches.push({
          team1_id: teams[i].id,
          team2_id: teams[j].id
        });
      }
    }

    // Insert matches with scheduled dates and assigned fields
    const insertedMatches = [];
    for (const match of matches) {
      const matchDate = new Date(currentDate);

      // Check if creator has a field booking for this time slot
      const matchEndTime = new Date(matchDate);
      matchEndTime.setMinutes(matchEndTime.getMinutes() + matchDuration);

      const bookingResult = await db.query(
        `SELECT DISTINCT field_id
         FROM bookings
         WHERE user_id = $1
         AND booking_date = $2::date
         AND start_time <= $3::time
         AND end_time >= $4::time
         LIMIT 1`,
        [
          userId,
          matchDate.toISOString().split('T')[0],
          matchDate.toTimeString().split(' ')[0],
          matchEndTime.toTimeString().split(' ')[0]
        ]
      );

      const fieldId = bookingResult.rows.length > 0 ? bookingResult.rows[0].field_id : null;

      // Insert match with date and field (match_date is DATE type, so only date without time)
      const result = await db.query(
        `INSERT INTO matches (tournament_id, team1_id, team2_id, match_date, field_id, status_id) 
         VALUES ($1, $2, $3, $4::date, $5, (SELECT id FROM match_statuses WHERE name = 'upcoming')) 
         RETURNING *`,
        [id, match.team1_id, match.team2_id, matchDate.toISOString().split('T')[0], fieldId]
      );
      insertedMatches.push(result.rows[0]);

      // Calculate next slot
      currentDate.setMinutes(currentDate.getMinutes() + matchDuration);

      // If we exceed end hour (21:00), move to next day at 9:00
      if (currentDate.getHours() >= endHour) {
        currentDate.setDate(currentDate.getDate() + 1);
        currentDate.setHours(startHour, 0, 0, 0);
      }
    }

    // Initialize standings for all teams (without goal_difference)
    for (const team of teams) {
      await db.query(
        `INSERT INTO standings (tournament_id, team_id, points, matches_played, goals_scored, goals_conceded)
         VALUES ($1, $2, 0, 0, 0, 0)`,
        [id, team.id]
      );
    }

    res.status(201).json({
      message: 'Match schedule generated successfully',
      matches: insertedMatches
    });
  } catch (error) {
    console.error('Generate matches error:', error);
    res.status(500).json({ error: 'Failed to generate matches' });
  }
});

// GET /api/tournaments/:id/matches - List matches
router.get('/:id/matches', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `SELECT m.id, m.tournament_id, m.team1_id, m.team2_id, m.match_date, 
              m.field_id, m.team1_score, m.team2_score, m.created_at,
              ms.name as status,
              t1.name as team1_name, 
              t2.name as team2_name,
              f.name as field_name
       FROM matches m
       JOIN teams t1 ON m.team1_id = t1.id
       JOIN teams t2 ON m.team2_id = t2.id
       JOIN match_statuses ms ON m.status_id = ms.id
       LEFT JOIN fields f ON m.field_id = f.id
       WHERE m.tournament_id = $1
       ORDER BY m.match_date, m.id`,
      [id]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Get matches error:', error);
    res.status(500).json({ error: 'Failed to fetch matches' });
  }
});

// GET /api/tournaments/:id/standings - Tournament standings
router.get('/:id/standings', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `SELECT s.*, t.name as team_name,
              (s.goals_scored - s.goals_conceded) as goal_difference
       FROM standings s
       JOIN teams t ON s.team_id = t.id
       WHERE s.tournament_id = $1
       ORDER BY s.points DESC, goal_difference DESC, s.goals_scored DESC`,
      [id]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Get standings error:', error);
    res.status(500).json({ error: 'Failed to fetch standings' });
  }
});

module.exports = router;
