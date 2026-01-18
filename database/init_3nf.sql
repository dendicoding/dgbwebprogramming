-- Sports Fields & Tournaments Database Schema - 3NF Version
-- PostgreSQL Database Initialization Script
-- Normalized to Third Normal Form (3NF)

-- ============================================
-- REFERENCE TABLES (LOOKUP TABLES)
-- ============================================

-- Sports lookup table 
CREATE TABLE IF NOT EXISTS sports (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) UNIQUE NOT NULL,
    description TEXT
);

-- Tournament status lookup table
CREATE TABLE IF NOT EXISTS tournament_statuses (
    id SERIAL PRIMARY KEY,
    name VARCHAR(20) UNIQUE NOT NULL,
    description TEXT
);

-- Match status lookup table
CREATE TABLE IF NOT EXISTS match_statuses (
    id SERIAL PRIMARY KEY,
    name VARCHAR(20) UNIQUE NOT NULL,
    description TEXT
);

-- ============================================
-- MAIN ENTITIES
-- ============================================

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(100) NOT NULL,
    surname VARCHAR(100) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS fields (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    sport_id INTEGER NOT NULL REFERENCES sports(id) ON DELETE RESTRICT,
    address VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS bookings (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    field_id INTEGER NOT NULL REFERENCES fields(id) ON DELETE CASCADE,
    booking_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(field_id, booking_date, start_time)
);

CREATE TABLE IF NOT EXISTS tournaments (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    sport_id INTEGER NOT NULL REFERENCES sports(id) ON DELETE RESTRICT,
    max_teams INTEGER NOT NULL,
    start_date DATE NOT NULL,
    creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status_id INTEGER NOT NULL REFERENCES tournament_statuses(id) ON DELETE RESTRICT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS teams (
    id SERIAL PRIMARY KEY,
    tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(tournament_id, name)
);

CREATE TABLE IF NOT EXISTS players (
    id SERIAL PRIMARY KEY,
    team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    surname VARCHAR(100) NOT NULL,
    jersey_number INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS matches (
    id SERIAL PRIMARY KEY,
    tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
    team1_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    team2_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    match_date DATE,
    field_id INTEGER REFERENCES fields(id) ON DELETE SET NULL,
    status_id INTEGER NOT NULL REFERENCES match_statuses(id) ON DELETE RESTRICT,
    team1_score INTEGER,
    team2_score INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CHECK (team1_id != team2_id)
);

-- Standings table 
CREATE TABLE IF NOT EXISTS standings (
    id SERIAL PRIMARY KEY,
    tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
    team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    points INTEGER DEFAULT 0,
    matches_played INTEGER DEFAULT 0,
    goals_scored INTEGER DEFAULT 0,
    goals_conceded INTEGER DEFAULT 0,
    UNIQUE(tournament_id, team_id)
);

-- ============================================
-- INDEXES
-- ============================================

CREATE INDEX idx_bookings_user ON bookings(user_id);
CREATE INDEX idx_bookings_field ON bookings(field_id);
CREATE INDEX idx_bookings_date ON bookings(booking_date);
CREATE INDEX idx_tournaments_creator ON tournaments(creator_id);
CREATE INDEX idx_tournaments_sport ON tournaments(sport_id);
CREATE INDEX idx_tournaments_status ON tournaments(status_id);
CREATE INDEX idx_fields_sport ON fields(sport_id);
CREATE INDEX idx_teams_tournament ON teams(tournament_id);
CREATE INDEX idx_players_team ON players(team_id);
CREATE INDEX idx_matches_tournament ON matches(tournament_id);
CREATE INDEX idx_matches_status ON matches(status_id);
CREATE INDEX idx_standings_tournament ON standings(tournament_id);

-- ============================================
-- INITIAL DATA
-- ============================================

-- Insert sports
INSERT INTO sports (name, description) VALUES
('football', 'Calcio a 11 o Calcio a 5'),
('volleyball', 'Pallavolo'),
('basketball', 'Pallacanestro');

-- Insert tournament statuses
INSERT INTO tournament_statuses (name, description) VALUES
('active', 'Torneo in corso'),
('completed', 'Torneo completato');

-- Insert match statuses
INSERT INTO match_statuses (name, description) VALUES
('upcoming', 'Partita in programma'),
('played', 'Partita giocata');

-- Sample users
INSERT INTO users (username, password_hash, name, surname) VALUES
('admin', '$2b$10$rKvM8EjqXqL1XN1rqZqG8.sZ8fGVKGjK7KYXxQhK8FKqQhK8FKqQh', 'Admin', 'User'),
('john_doe', '$2b$10$rKvM8EjqXqL1XN1rqZqG8.sZ8fGVKGjK7KYXxQhK8FKqQhK8FKqQh', 'John', 'Doe'),
('jane_smith', '$2b$10$rKvM8EjqXqL1XN1rqZqG8.sZ8fGVKGjK7KYXxQhK8FKqQhK8FKqQh', 'Jane', 'Smith');

-- Sample fields (using sport_id instead of sport name)
INSERT INTO fields (name, sport_id, address) VALUES
('Campo Calcio Centro', (SELECT id FROM sports WHERE name = 'football'), 'Via Roma 123, Milano'),
('Pallavolo Arena', (SELECT id FROM sports WHERE name = 'volleyball'), 'Piazza Garibaldi 45, Roma'),
('Basketball Court Downtown', (SELECT id FROM sports WHERE name = 'basketball'), 'Corso Italia 78, Torino'),
('Calcio 5 Nord', (SELECT id FROM sports WHERE name = 'football'), 'Via Dante 90, Napoli'),
('Calisthenics Arena', (SELECT id FROM sports WHERE name = 'basketball'), 'Via California 12, Firenze');

-- Sample tournaments (using sport_id and status_id)
INSERT INTO tournaments (name, sport_id, max_teams, start_date, creator_id, status_id) VALUES
('Torneo Calcio Primavera 2026', 
 (SELECT id FROM sports WHERE name = 'football'), 
 8, 
 '2026-03-01', 
 1, 
 (SELECT id FROM tournament_statuses WHERE name = 'active')),
('Campionato Basket Amatoriale', 
 (SELECT id FROM sports WHERE name = 'basketball'), 
 6, 
 '2026-02-15', 
 2, 
 (SELECT id FROM tournament_statuses WHERE name = 'active'));

-- Sample teams
INSERT INTO teams (tournament_id, name) VALUES
(1, 'California Team'),
(1, 'I Gladiatori'),
(1, 'FC Campioni'),
(2, 'Basketball Stars'),
(2, 'Dunkers United');

-- Sample players
INSERT INTO players (team_id, name, surname, jersey_number) VALUES
(1, 'Marco', 'Rossi', 10),
(1, 'Luca', 'Bianchi', 7),
(1, 'Andrea', 'Verdi', 9),
(2, 'Paolo', 'Neri', 11),
(2, 'Giuseppe', 'Gialli', 8),
(3, 'Antonio', 'Blu', 10);

-- Initialize standings for teams (senza goal_difference)
INSERT INTO standings (tournament_id, team_id, points, matches_played, goals_scored, goals_conceded)
SELECT t.tournament_id, t.id, 0, 0, 0, 0
FROM teams t;

COMMIT;
