const db = require('../db');

const soapService = {
  SportsService: {
    SportsServicePort: {
      GetTournamentStats: async function(args) {
        try {
          const tournamentId = args.tournament_id;

          // Get tournament info
          const tournamentResult = await db.query(
            `SELECT t.id, t.name, s.name as sport, t.max_teams 
             FROM tournaments t 
             JOIN sports s ON t.sport_id = s.id 
             WHERE t.id = $1`,
            [tournamentId]
          );

          if (tournamentResult.rows.length === 0) {
            throw new Error('Tournament not found');
          }

          const tournament = tournamentResult.rows[0];

          // Get teams count
          const teamsResult = await db.query(
            'SELECT COUNT(*) FROM teams WHERE tournament_id = $1',
            [tournamentId]
          );
          const teamsCount = parseInt(teamsResult.rows[0].count);

          // Get matches stats
          const matchesResult = await db.query(
            `SELECT 
              COUNT(*) as total,
              COUNT(CASE WHEN ms.name = 'played' THEN 1 END) as played
             FROM matches m
             JOIN match_statuses ms ON m.status_id = ms.id
             WHERE m.tournament_id = $1`,
            [tournamentId]
          );

          const totalMatches = parseInt(matchesResult.rows[0].total);
          const playedMatches = parseInt(matchesResult.rows[0].played);

          // Get total players
          const playersResult = await db.query(
            `SELECT COUNT(p.*) 
             FROM players p
             JOIN teams t ON p.team_id = t.id
             WHERE t.tournament_id = $1`,
            [tournamentId]
          );
          const totalPlayers = parseInt(playersResult.rows[0].count);

          return {
            tournament: {
              id: tournament.id,
              name: tournament.name,
              sport: tournament.sport,
              max_teams: tournament.max_teams,
              teams_count: teamsCount
            },
            total_matches: totalMatches,
            played_matches: playedMatches,
            total_players: totalPlayers
          };
        } catch (error) {
          console.error('SOAP GetTournamentStats error:', error);
          throw error;
        }
      }
    }
  }
};

module.exports = soapService;
