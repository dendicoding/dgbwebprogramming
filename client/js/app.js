const { createApp } = Vue;

createApp({
    data() {
        return {
            // Current view
            currentView: 'fields',
            
            // User state
            user: null,
            token: localStorage.getItem('token') || null,
            
            // Forms
            loginForm: { username: '', password: '' },
            signupForm: { username: '', password: '', name: '', surname: '' },
            tournamentForm: { name: '', sport: 'football', max_teams: 4, start_date: '' },
            editTournamentForm: { tournament_id: null, name: '', sport: 'football', max_teams: 4, start_date: '' },
            teamForm: { name: '' },
            playerForm: { name: '', surname: '', jersey_number: null },
            resultForm: { match_id: null, team1_name: '', team2_name: '', team1_score: 0, team2_score: 0 },
            
            // Data
            fields: [],
            tournaments: [],
            teams: [],
            players: [],
            users: [],
            selectedField: null,
            selectedTournament: null,
            selectedDate: this.getTodayDate(),
            slots: [],
            standings: [],
            
            // UI state
            searchQuery: '',
            error: null,
            successMessage: null,
            navOpen: false,
            showCreateTournament: false,
            showEditTournamentForm: false,
            showDeleteConfirm: false,
            showAddTeam: false,
            showAddPlayerForm: false,
            showResultForm: false,
            tournamentTab: 'teams',
            selectedTeamId: null,
            expandedTeams: [],
            newsTickerItems: [],
            
            // API base URL
            apiUrl: '/api'
        };
    },
    
    computed: {
        today() {
            return this.getTodayDate();
        }
    },
    
    mounted() {
        // Check if user is logged in
        if (this.token) {
            this.checkAuth();
        }
        
        // Load initial data
        this.loadFields();
        
        // Load news ticker
        this.loadNewsTicker();
        
        // Refresh ticker every 30 seconds
        setInterval(() => {
            this.loadNewsTicker();
        }, 30000);
    },
    
    methods: {
        // ===== UTILITY METHODS =====
        getTodayDate() {
            const today = new Date();
            return today.toISOString().split('T')[0];
        },
        
        formatDate(dateString) {
            if (!dateString) return 'N/A';
            const date = new Date(dateString);
            return date.toLocaleDateString('it-IT');
        },
        
        formatTime(timeString) {
            if (!timeString) return 'N/A';
            // Convert HH:MM:SS to HH:MM
            return timeString.substring(0, 5);
        },
        
        getSportName(sport) {
            const sports = {
                'football': 'Football',
                'volleyball': 'Volleyball',
                'basketball': 'Basketball'
            };
            return sports[sport] || sport;
        },
        
        getSportIcon(sport) {
            const icons = {
                'football': '⚽',
                'volleyball': '🏐',
                'basketball': '🏀'
            };
            return icons[sport] || '⚽';
        },
        
        showSuccess(message) {
            this.successMessage = message;
            setTimeout(() => {
                this.successMessage = null;
            }, 3000);
        },
        
        showError(message) {
            this.error = message;
            setTimeout(() => {
                this.error = null;
            }, 5000);
        },
        
        isCreator(tournament) {
            return this.user && tournament.creator_id === this.user.id;
        },
        
        // ===== API METHODS =====
        async apiRequest(endpoint, options = {}) {
            try {
                const headers = {
                    'Content-Type': 'application/json',
                    ...options.headers
                };
                
                if (this.token) {
                    headers['Authorization'] = `Bearer ${this.token}`;
                }
                
                const response = await fetch(`${this.apiUrl}${endpoint}`, {
                    ...options,
                    headers
                });
                
                // Handle empty responses
                const text = await response.text();
                let data;
                try {
                    data = text ? JSON.parse(text) : {};
                } catch (e) {
                    console.error('JSON parse error:', e, 'Response text:', text);
                    throw new Error('Invalid server response');
                }
                
                if (!response.ok) {
                    throw new Error(data.error || `Request failed with status ${response.status}`);
                }
                
                return data;
            } catch (error) {
                console.error('API Error:', error);
                throw error;
            }
        },
        
        // ===== AUTH METHODS =====
        async checkAuth() {
            try {
                const data = await this.apiRequest('/auth/whoami');
                this.user = data;
            } catch (error) {
                console.error('Auth check failed:', error);
                this.logout();
            }
        },
        
        async login() {
            try {
                this.error = null;
                const data = await this.apiRequest('/auth/signin', {
                    method: 'POST',
                    body: JSON.stringify(this.loginForm)
                });
                
                this.token = data.token;
                this.user = data.user;
                localStorage.setItem('token', this.token);
                
                this.showSuccess('Login successful!');
                this.currentView = 'fields';
                this.loginForm = { username: '', password: '' };
            } catch (error) {
                this.showError(error.message);
            }
        },
        
        async signup() {
            try {
                this.error = null;
                const data = await this.apiRequest('/auth/signup', {
                    method: 'POST',
                    body: JSON.stringify(this.signupForm)
                });
                
                this.token = data.token;
                this.user = data.user;
                localStorage.setItem('token', this.token);
                
                this.showSuccess('Registration completed!');
                this.currentView = 'fields';
                this.signupForm = { username: '', password: '', name: '', surname: '' };
            } catch (error) {
                this.showError(error.message);
            }
        },
        
        logout() {
            this.user = null;
            this.token = null;
            localStorage.removeItem('token');
            this.currentView = 'fields';
            this.showSuccess('Logout successful');
        },
        
        // ===== FIELDS METHODS =====
        async loadFields() {
            try {
                this.fields = await this.apiRequest('/fields');
            } catch (error) {
                this.showError('Error loading fields');
            }
        },
        
        async searchFields() {
            try {
                const query = this.searchQuery ? `?q=${encodeURIComponent(this.searchQuery)}` : '';
                this.fields = await this.apiRequest(`/fields${query}`);
            } catch (error) {
                this.showError('Search error');
            }
        },
        
        async viewFieldDetails(fieldId) {
            try {
                this.selectedField = await this.apiRequest(`/fields/${fieldId}`);
                this.selectedDate = this.getTodayDate();
                await this.loadSlots();
            } catch (error) {
                this.showError('Error loading field details');
            }
        },
        
        async loadSlots() {
            if (!this.selectedField || !this.selectedDate) return;
            
            try {
                // Fetch slots from server (includes availability status)
                this.slots = await this.apiRequest(
                    `/fields/${this.selectedField.id}/slots?date=${this.selectedDate}`
                );
            } catch (error) {
                this.showError('Error loading slots');
            }
        },
        
        async bookSlot(slot) {
            try {
                await this.apiRequest(`/fields/${this.selectedField.id}/bookings`, {
                    method: 'POST',
                    body: JSON.stringify({ 
                        date: this.selectedDate,
                        start_time: slot.start_time,
                        end_time: slot.end_time
                    })
                });
                
                this.showSuccess('Booking successful!');
                await this.loadSlots();
            } catch (error) {
                this.showError(error.message);
            }
        },
        
        async cancelBooking(bookingId) {
            if (!confirm('Are you sure you want to cancel this booking?')) return;
            
            try {
                await this.apiRequest(`/fields/${this.selectedField.id}/bookings/${bookingId}`, {
                    method: 'DELETE'
                });
                
                this.showSuccess('Booking cancelled');
                await this.loadSlots();
            } catch (error) {
                this.showError(error.message);
            }
        },
        
        // ===== TOURNAMENTS METHODS =====
        async loadTournaments() {
            try {
                this.tournaments = await this.apiRequest('/tournaments');
            } catch (error) {
                this.showError('Error loading tournaments');
            }
        },
        
        async searchTournaments() {
            try {
                const query = this.searchQuery ? `?q=${encodeURIComponent(this.searchQuery)}` : '';
                this.tournaments = await this.apiRequest(`/tournaments${query}`);
            } catch (error) {
                this.showError('Search error');
            }
        },
        
        async createTournament() {
            try {
                await this.apiRequest('/tournaments', {
                    method: 'POST',
                    body: JSON.stringify(this.tournamentForm)
                });
                
                this.showSuccess('Tournament created!');
                this.showCreateTournament = false;
                this.tournamentForm = { name: '', sport: 'football', max_teams: 4, start_date: '' };
                await this.loadTournaments();
            } catch (error) {
                this.showError(error.message);
            }
        },
        
        showEditTournament() {
            if (!this.selectedTournament) return;
            
            // Save tournament data in the form
            this.editTournamentForm = {
                tournament_id: this.selectedTournament.id,
                name: this.selectedTournament.name,
                sport: this.selectedTournament.sport,
                max_teams: this.selectedTournament.max_teams,
                start_date: this.selectedTournament.start_date ? this.selectedTournament.start_date.split('T')[0] : ''
            };
            
            // Close details modal
            this.selectedTournament = null;
            
            // Open edit modal after a brief delay
            setTimeout(() => {
                this.showEditTournamentForm = true;
            }, 100);
        },
        
        async updateTournament() {
            try {
                await this.apiRequest(`/tournaments/${this.editTournamentForm.tournament_id}`, {
                    method: 'PUT',
                    body: JSON.stringify({
                        name: this.editTournamentForm.name,
                        sport: this.editTournamentForm.sport,
                        max_teams: this.editTournamentForm.max_teams,
                        start_date: this.editTournamentForm.start_date
                    })
                });
                
                this.showSuccess('Tournament updated!');
                this.showEditTournamentForm = false;
                await this.viewTournamentDetails(this.editTournamentForm.tournament_id);
                await this.loadTournaments();
            } catch (error) {
                this.showError(error.message);
            }
        },
        
        confirmDeleteTournament() {
            this.showDeleteConfirm = true;
        },
        
        async deleteTournament() {
            try {
                const tournamentId = this.selectedTournament.id;
                await this.apiRequest(`/tournaments/${tournamentId}`, {
                    method: 'DELETE'
                });
                
                this.showSuccess('Tournament deleted!');
                this.showDeleteConfirm = false;
                this.selectedTournament = null;
                await this.loadTournaments();
                this.currentView = 'tournaments';
            } catch (error) {
                this.showError(error.message);
            }
        },
        
        async viewTournamentDetails(tournamentId) {
            try {
                this.selectedTournament = await this.apiRequest(`/tournaments/${tournamentId}`);
                this.tournamentTab = 'teams';
                await this.loadStandings(tournamentId);
                // Load fields if not already loaded
                if (this.fields.length === 0) {
                    await this.loadFields();
                }
            } catch (error) {
                this.showError('Error loading tournament details');
            }
        },

        
        async loadStandings(tournamentId) {
            try {
                this.standings = await this.apiRequest(`/tournaments/${tournamentId}/standings`);
            } catch (error) {
                this.showError('Error loading standings');
            }
        },
        
        async addTeam() {
            try {
                await this.apiRequest(`/tournaments/${this.selectedTournament.id}/teams`, {
                    method: 'POST',
                    body: JSON.stringify(this.teamForm)
                });
                
                this.showSuccess('Team added!');
                this.showAddTeam = false;
                this.teamForm = { name: '' };
                await this.viewTournamentDetails(this.selectedTournament.id);
            } catch (error) {
                this.showError(error.message);
            }
        },
        
        togglePlayers(teamId) {
            const index = this.expandedTeams.indexOf(teamId);
            if (index > -1) {
                this.expandedTeams.splice(index, 1);
            } else {
                this.expandedTeams.push(teamId);
            }
        },
        
        showAddPlayer(teamId) {
            this.selectedTeamId = teamId;
            this.showAddPlayerForm = true;
        },
        
        async addPlayer() {
            try {
                await this.apiRequest(
                    `/tournaments/${this.selectedTournament.id}/teams/${this.selectedTeamId}/players`,
                    {
                        method: 'POST',
                        body: JSON.stringify(this.playerForm)
                    }
                );
                
                this.showSuccess('Player added!');
                this.showAddPlayerForm = false;
                this.playerForm = { name: '', surname: '', jersey_number: null };
                await this.viewTournamentDetails(this.selectedTournament.id);
            } catch (error) {
                this.showError(error.message);
            }
        },
        
        async generateMatches(tournamentId) {
            if (!confirm('Generate match schedule? Existing matches will be deleted.')) return;
            
            try {
                await this.apiRequest(`/tournaments/${tournamentId}/matches/generate`, {
                    method: 'POST'
                });
                
                this.showSuccess('Schedule generated!');
                await this.viewTournamentDetails(tournamentId);
                this.tournamentTab = 'matches';
            } catch (error) {
                this.showError(error.message);
            }
        },
        
        showEnterResult(match) {
            this.resultForm = {
                match_id: match.id,
                team1_name: match.team1_name,
                team2_name: match.team2_name,
                team1_score: 0,
                team2_score: 0
            };
            this.showResultForm = true;
        },
        
        async enterResult() {
            try {
                await this.apiRequest(`/matches/${this.resultForm.match_id}/result`, {
                    method: 'PUT',
                    body: JSON.stringify({
                        team1_score: this.resultForm.team1_score,
                        team2_score: this.resultForm.team2_score
                    })
                });
                
                this.showSuccess('Result entered!');
                this.showResultForm = false;
                await this.viewTournamentDetails(this.selectedTournament.id);
                await this.loadStandings(this.selectedTournament.id);
            } catch (error) {
                this.showError(error.message);
            }
        },
        
        canEnterResult(match) {
            // Can enter result only if match date has passed
            if (!match.match_date) return false;
            const matchDate = new Date(match.match_date);
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            return matchDate <= today;
        },
        
        // ===== USERS METHODS =====
        async loadUsers() {
            try {
                this.users = await this.apiRequest('/users');
            } catch (error) {
                this.showError('Error loading users');
            }
        },
        
        async searchUsers() {
            try {
                const query = this.searchQuery ? `?q=${encodeURIComponent(this.searchQuery)}` : '';
                this.users = await this.apiRequest(`/users${query}`);
            } catch (error) {
                this.showError('Search error');
            }
        },

        async loadTeams() {
            try {
                this.teams = await this.apiRequest('/teams');
            } catch (error) {
                this.showError('Error loading teams');
            }
        },

        async searchTeams() {
            try {
                const query = this.searchQuery ? `?q=${encodeURIComponent(this.searchQuery)}` : '';
                this.teams = await this.apiRequest(`/teams${query}`);
            } catch (error) {
                this.showError('Search error');
            }
        },

        async loadPlayers() {
            try {
                this.players = await this.apiRequest('/players');
            } catch (error) {
                this.showError('Error loading players');
            }
        },

        async searchPlayers() {
            try {
                const query = this.searchQuery ? `?q=${encodeURIComponent(this.searchQuery)}` : '';
                this.players = await this.apiRequest(`/players${query}`);
            } catch (error) {
                this.showError('Search error');
            }
        },

        async loadNewsTicker() {
            try {
                // Load all matches to find recent results and upcoming matches
                const tournaments = await this.apiRequest('/tournaments');
                const tickerItems = [];
                
                // Collect all matches from all tournaments
                for (const tournament of tournaments) {
                    try {
                        const matches = await this.apiRequest(`/tournaments/${tournament.id}/matches`);
                        
                        // Filter played matches (results) - sort by most recent
                        const playedMatches = matches
                            .filter(m => m.status === 'played' && m.match_date)
                            .sort((a, b) => new Date(b.match_date) - new Date(a.match_date))
                            .slice(0, 5); // Take only 5 most recent
                        
                        playedMatches.forEach(match => {
                            tickerItems.push(
                                `⚽ ${match.team1_name} ${match.team1_score} - ${match.team2_score} ${match.team2_name} (${tournament.name}) • ${this.formatDate(match.match_date)}`
                            );
                        });
                        
                        // If no results, get upcoming matches
                        if (playedMatches.length === 0) {
                            const upcomingMatches = matches
                                .filter(m => m.status === 'upcoming' && m.match_date)
                                .sort((a, b) => new Date(a.match_date) - new Date(b.match_date))
                                .slice(0, 5);
                            
                            upcomingMatches.forEach(match => {
                                tickerItems.push(
                                    `📅 UPCOMING: ${match.team1_name} vs ${match.team2_name} (${tournament.name}) • ${this.formatDate(match.match_date)}`
                                );
                            });
                        }
                    } catch (err) {
                        // Skip this tournament if error
                        console.error('Error loading matches for ticker:', err);
                    }
                }
                
                this.newsTickerItems = tickerItems;
            } catch (error) {
                console.error('Error loading news ticker:', error);
                this.newsTickerItems = [];
            }
        }
    },
    
    watch: {
        currentView(newView) {
            this.searchQuery = '';
            this.error = null;
            
            if (newView === 'fields') {
                this.loadFields();
            } else if (newView === 'tournaments') {
                this.loadTournaments();
            } else if (newView === 'teams') {
                this.loadTeams();
            } else if (newView === 'players') {
                this.loadPlayers();
            } else if (newView === 'users') {
                this.loadUsers();
            }
        }
    }
}).mount('#app');
