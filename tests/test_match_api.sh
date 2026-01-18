#!/bin/bash

# Test Script per API Gestione Partite
# Usage: ./test_match_api.sh

echo "🧪 Test API Gestione Partite"
echo "================================"
echo ""

# Colori
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

API_URL="http://localhost:3000/api"

# 1. Registrazione utente
echo -e "${YELLOW}1. Registrazione utente...${NC}"
SIGNUP_RESPONSE=$(curl -s -X POST $API_URL/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "username": "testuser_'$(date +%s)'",
    "password": "test123",
    "name": "Test",
    "surname": "User"
  }')

TOKEN=$(echo $SIGNUP_RESPONSE | grep -o '"token":"[^"]*' | cut -d'"' -f4)

if [ -z "$TOKEN" ]; then
    echo -e "${RED}❌ Errore registrazione${NC}"
    echo $SIGNUP_RESPONSE
    exit 1
fi

echo -e "${GREEN}✅ Registrazione completata${NC}"
echo "Token: ${TOKEN:0:20}..."
echo ""

# 2. Creazione torneo
echo -e "${YELLOW}2. Creazione torneo...${NC}"
TOURNAMENT_RESPONSE=$(curl -s -X POST $API_URL/tournaments \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "name": "Test Tournament",
    "sport": "football",
    "max_teams": 4,
    "start_date": "2026-03-01"
  }')

TOURNAMENT_ID=$(echo $TOURNAMENT_RESPONSE | grep -o '"id":[0-9]*' | cut -d':' -f2 | head -1)

if [ -z "$TOURNAMENT_ID" ]; then
    echo -e "${RED}❌ Errore creazione torneo${NC}"
    echo $TOURNAMENT_RESPONSE
    exit 1
fi

echo -e "${GREEN}✅ Torneo creato (ID: $TOURNAMENT_ID)${NC}"
echo ""

# 3. Aggiunta team 1
echo -e "${YELLOW}3. Aggiunta Team 1...${NC}"
TEAM1_RESPONSE=$(curl -s -X POST $API_URL/tournaments/$TOURNAMENT_ID/teams \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "name": "Team Alpha"
  }')

TEAM1_ID=$(echo $TEAM1_RESPONSE | grep -o '"id":[0-9]*' | cut -d':' -f2 | head -1)
echo -e "${GREEN}✅ Team 1 aggiunto (ID: $TEAM1_ID)${NC}"
echo ""

# 4. Aggiunta team 2
echo -e "${YELLOW}4. Aggiunta Team 2...${NC}"
TEAM2_RESPONSE=$(curl -s -X POST $API_URL/tournaments/$TOURNAMENT_ID/teams \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "name": "Team Beta"
  }')

TEAM2_ID=$(echo $TEAM2_RESPONSE | grep -o '"id":[0-9]*' | cut -d':' -f2 | head -1)
echo -e "${GREEN}✅ Team 2 aggiunto (ID: $TEAM2_ID)${NC}"
echo ""

# 5. Generazione calendario
echo -e "${YELLOW}5. Generazione calendario partite...${NC}"
MATCHES_RESPONSE=$(curl -s -X POST $API_URL/tournaments/$TOURNAMENT_ID/matches/generate \
  -H "Authorization: Bearer $TOKEN")

MATCH_COUNT=$(echo $MATCHES_RESPONSE | grep -o '"id":[0-9]*' | wc -l | tr -d ' ')
echo -e "${GREEN}✅ Calendario generato ($MATCH_COUNT partite)${NC}"
echo ""

# 6. Ottieni lista partite
echo -e "${YELLOW}6. Caricamento lista partite...${NC}"
MATCHES_LIST=$(curl -s $API_URL/tournaments/$TOURNAMENT_ID/matches)
MATCH_ID=$(echo $MATCHES_LIST | grep -o '"id":[0-9]*' | cut -d':' -f2 | head -1)
MATCH_DATE=$(echo $MATCHES_LIST | grep -o '"match_date":"[^"]*' | cut -d':' -f2 | head -1 | tr -d '"')

if [ -z "$MATCH_ID" ]; then
    echo -e "${RED}❌ Nessuna partita trovata${NC}"
    exit 1
fi

echo -e "${GREEN}✅ Prima partita: ID $MATCH_ID${NC}"
echo "   Data partita: $MATCH_DATE"
echo ""

# 7. Tentativo inserimento risultato (dovrebbe fallire - data futura)
echo -e "${YELLOW}7. Tentativo inserimento risultato per partita futura...${NC}"
RESULT_RESPONSE=$(curl -s -X PUT $API_URL/matches/$MATCH_ID/result \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "team1_score": 3,
    "team2_score": 1
  }')

if echo $RESULT_RESPONSE | grep -q "error"; then
    echo -e "${GREEN}✅ Correttamente bloccato (data partita non ancora passata)${NC}"
else
    echo -e "${RED}❌ ERRORE: Risultato inserito per partita futura!${NC}"
fi
echo ""

# 8. Ri-generazione calendario con data passata
echo -e "${YELLOW}8. Ri-generazione calendario con data nel passato...${NC}"
PAST_DATE=$(date -v-7d +%Y-%m-%d 2>/dev/null || date -d "-7 days" +%Y-%m-%d)
# Prima aggiorniamo la start_date del torneo
UPDATE_TOUR=$(curl -s -X PUT $API_URL/tournaments/$TOURNAMENT_ID \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d "{
    \"start_date\": \"$PAST_DATE\"
  }")

# Poi rigeneriam il calendario
REGEN_RESPONSE=$(curl -s -X POST $API_URL/tournaments/$TOURNAMENT_ID/matches/generate \
  -H "Authorization: Bearer $TOKEN")

REGEN_COUNT=$(echo $REGEN_RESPONSE | grep -o '"id":[0-9]*' | wc -l | tr -d ' ')
echo -e "${GREEN}✅ Calendario rigenerato con $REGEN_COUNT partite${NC}"
echo "   Data inizio: $PAST_DATE"
echo ""

# 9. Ottieni nuova lista partite
echo -e "${YELLOW}9. Caricamento nuove partite...${NC}"
NEW_MATCHES=$(curl -s $API_URL/tournaments/$TOURNAMENT_ID/matches)
NEW_MATCH_ID=$(echo $NEW_MATCHES | grep -o '"id":[0-9]*' | cut -d':' -f2 | head -1)
echo -e "${GREEN}✅ Nuova prima partita: ID $NEW_MATCH_ID${NC}"
echo ""

# 10. Inserimento risultato (dovrebbe funzionare - data passata)
echo -e "${YELLOW}10. Inserimento risultato per partita passata...${NC}"
RESULT_SUCCESS=$(curl -s -X PUT $API_URL/matches/$NEW_MATCH_ID/result \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "team1_score": 3,
    "team2_score": 1
  }')

if echo $RESULT_SUCCESS | grep -q "message"; then
    SCORE1=$(echo $RESULT_SUCCESS | grep -o '"team1_score":[0-9]*' | cut -d':' -f2)
    SCORE2=$(echo $RESULT_SUCCESS | grep -o '"team2_score":[0-9]*' | cut -d':' -f2)
    echo -e "${GREEN}✅ Risultato inserito con successo${NC}"
    echo "   Status: played"
    echo "   Risultato: $SCORE1 - $SCORE2"
else
    echo -e "${RED}❌ Errore inserimento risultato${NC}"
    echo $RESULT_SUCCESS
fi
echo ""

# 11. Verifica classifica
echo -e "${YELLOW}11. Verifica classifica aggiornata...${NC}"
STANDINGS=$(curl -s $API_URL/tournaments/$TOURNAMENT_ID/standings)
POINTS=$(echo $STANDINGS | grep -o '"points":[0-9]*' | cut -d':' -f2 | head -1)

if [ ! -z "$POINTS" ]; then
    echo -e "${GREEN}✅ Classifica aggiornata${NC}"
    echo "   Primi punti: $POINTS"
else
    echo -e "${RED}❌ Classifica non aggiornata${NC}"
fi
echo ""

# Summary
echo "================================"
echo -e "${GREEN}🎉 Test completato!${NC}"
echo ""
echo "Riepilogo:"
echo "  • Torneo ID: $TOURNAMENT_ID"
echo "  • Partita ID: $NEW_MATCH_ID"
echo "  • Risultato: $SCORE1 - $SCORE2"
echo ""
echo "Puoi visualizzare il torneo su:"
echo "  http://localhost:8080"
echo ""
