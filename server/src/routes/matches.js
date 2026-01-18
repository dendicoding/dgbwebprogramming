const express = require('express');
const db = require('../db');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

// GET /api/matches/:id - Match details
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `SELECT m.id, m.tournament_id, m.team1_id, m.team2_id, m.match_date, 
              m.field_id, m.team1_score, m.team2_score, m.created_at,
              ms.name as status,
              t1.name as team1_name, 
              t2.name as team2_name,
              f.name as field_name, f.address as field_address,
              tour.name as tournament_name, s.name as sport
       FROM matches m
       JOIN teams t1 ON m.team1_id = t1.id
       JOIN teams t2 ON m.team2_id = t2.id
       JOIN tournaments tour ON m.tournament_id = tour.id
       JOIN sports s ON tour.sport_id = s.id
       JOIN match_statuses ms ON m.status_id = ms.id
       LEFT JOIN fields f ON m.field_id = f.id
       WHERE m.id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Match not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Get match error:', error);
    res.status(500).json({ error: 'Failed to fetch match' });
  }
});

// PUT /api/matches/:id/result - Enter match result
router.put('/:id/result', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { team1_score, team2_score } = req.body;
    const userId = req.user.id;

    // Validation
    if (team1_score === undefined || team2_score === undefined) {
      return res.status(400).json({ error: 'Both team scores are required' });
    }

    if (team1_score < 0 || team2_score < 0) {
      return res.status(400).json({ error: 'Scores cannot be negative' });
    }

    // Get match details
    const matchResult = await db.query(
      `SELECT m.*, tour.creator_id, s.name as sport
       FROM matches m
       JOIN tournaments tour ON m.tournament_id = tour.id
       JOIN sports s ON tour.sport_id = s.id
       WHERE m.id = $1`,
      [id]
    );

    if (matchResult.rows.length === 0) {
      return res.status(404).json({ error: 'Match not found' });
    }

    const match = matchResult.rows[0];

    // Check if user is tournament creator
    if (match.creator_id !== userId) {
      return res.status(403).json({ error: 'Only the tournament creator can enter results' });
    }

    // Check if match date has passed (if set)
    if (match.match_date) {
      const matchDate = new Date(match.match_date);
      if (matchDate > new Date()) {
        return res.status(400).json({ error: 'Cannot enter results for future matches' });
      }
    }

    // Update match
    await db.query(
      `UPDATE matches 
       SET team1_score = $1, team2_score = $2, status_id = (SELECT id FROM match_statuses WHERE name = 'played') 
       WHERE id = $3`,
      [team1_score, team2_score, id]
    );

    // Update standings
    await updateStandings(match.tournament_id, match.team1_id, match.team2_id, team1_score, team2_score, match.sport);

    res.json({
      message: 'Match result updated successfully',
      match: {
        id,
        team1_score,
        team2_score,
        status: 'played'
      }
    });
  } catch (error) {
    console.error('Update result error:', error);
    res.status(500).json({ error: 'Failed to update match result' });
  }
});

// Helper function to update standings
async function updateStandings(tournamentId, team1Id, team2Id, score1, score2, sport) {
  let team1Points = 0;
  let team2Points = 0;

  if (sport === 'football') {
    if (score1 > score2) {
      team1Points = 3;
      team2Points = 0;
    } else if (score1 < score2) {
      team1Points = 0;
      team2Points = 3;
    } else {
      team1Points = 1;
      team2Points = 1;
    }
  } else { // volleyball or basketball
    if (score1 > score2) {
      team1Points = 2;
      team2Points = 0;
    } else {
      team1Points = 0;
      team2Points = 2;
    }
  }

  // Update team 1
  await db.query(
    `UPDATE standings 
     SET points = points + $1,
         matches_played = matches_played + 1,
         goals_scored = goals_scored + $2,
         goals_conceded = goals_conceded + $3
     WHERE tournament_id = $4 AND team_id = $5`,
    [team1Points, score1, score2, tournamentId, team1Id]
  );

  // Update team 2
  await db.query(
    `UPDATE standings 
     SET points = points + $1,
         matches_played = matches_played + 1,
         goals_scored = goals_scored + $2,
         goals_conceded = goals_conceded + $3
     WHERE tournament_id = $4 AND team_id = $5`,
    [team2Points, score2, score1, tournamentId, team2Id]
  );
}

module.exports = router;
