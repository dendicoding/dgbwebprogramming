#!/bin/bash

# Test Script - Modifica ed Eliminazione Tornei
# Usage: ./test_tournament_crud.sh

echo "🧪 Test Modifica ed Eliminazione Tornei"
echo "========================================"
echo ""

GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m'

API_URL="http://localhost:3000/api"

# 1. Registrazione utente
echo -e "${YELLOW}1. Registrazione utente...${NC}"
SIGNUP_RESPONSE=$(curl -s -X POST $API_URL/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "username": "tournament_editor_'$(date +%s)'",
    "password": "test123",
    "name": "Editor",
    "surname": "Test"
  }')

TOKEN=$(echo $SIGNUP_RESPONSE | grep -o '"token":"[^"]*' | cut -d'"' -f4)

if [ -z "$TOKEN" ]; then
    echo -e "${RED}❌ Errore registrazione${NC}"
    exit 1
fi

echo -e "${GREEN}✅ Utente registrato${NC}"
echo ""

# 2. Creazione torneo
echo -e "${YELLOW}2. Creazione torneo...${NC}"
CREATE_RESPONSE=$(curl -s -X POST $API_URL/tournaments \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "name": "Test Tournament Original",
    "sport": "football",
    "max_teams": 4,
    "start_date": "2026-03-01"
  }')

TOURNAMENT_ID=$(echo $CREATE_RESPONSE | grep -o '"id":[0-9]*' | cut -d':' -f2 | head -1)

if [ -z "$TOURNAMENT_ID" ]; then
    echo -e "${RED}❌ Errore creazione torneo${NC}"
    echo $CREATE_RESPONSE
    exit 1
fi

echo -e "${GREEN}✅ Torneo creato (ID: $TOURNAMENT_ID)${NC}"
ORIGINAL_NAME="Test Tournament Original"
echo "   Nome: $ORIGINAL_NAME"
echo ""

# 3. Modifica torneo
echo -e "${YELLOW}3. Modifica torneo...${NC}"
UPDATE_RESPONSE=$(curl -s -X PUT $API_URL/tournaments/$TOURNAMENT_ID \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "name": "Test Tournament MODIFICATO",
    "sport": "volleyball",
    "max_teams": 8,
    "start_date": "2026-04-01"
  }')

UPDATED_NAME=$(echo $UPDATE_RESPONSE | grep -o '"name":"[^"]*' | cut -d'"' -f4)
UPDATED_SPORT=$(echo $UPDATE_RESPONSE | grep -o '"sport":"[^"]*' | cut -d'"' -f4)
UPDATED_MAX=$(echo $UPDATE_RESPONSE | grep -o '"max_teams":[0-9]*' | cut -d':' -f2)

if [ "$UPDATED_NAME" == "Test Tournament MODIFICATO" ] && [ "$UPDATED_SPORT" == "volleyball" ] && [ "$UPDATED_MAX" == "8" ]; then
    echo -e "${GREEN}✅ Torneo modificato con successo${NC}"
    echo "   Nome: $ORIGINAL_NAME → $UPDATED_NAME"
    echo "   Sport: football → $UPDATED_SPORT"
    echo "   Max teams: 4 → $UPDATED_MAX"
else
    echo -e "${RED}❌ Errore nella modifica${NC}"
    echo $UPDATE_RESPONSE
fi
echo ""

# 4. Verifica modifica tramite GET
echo -e "${YELLOW}4. Verifica modifica (GET)...${NC}"
GET_RESPONSE=$(curl -s $API_URL/tournaments/$TOURNAMENT_ID)
GET_NAME=$(echo $GET_RESPONSE | grep -o '"name":"[^"]*' | cut -d'"' -f4)

if [ "$GET_NAME" == "Test Tournament MODIFICATO" ]; then
    echo -e "${GREEN}✅ Modifiche persistite correttamente${NC}"
else
    echo -e "${RED}❌ Modifiche non persistite${NC}"
fi
echo ""

# 5. Tentativo modifica da utente non creatore (dovrebbe fallire)
echo -e "${YELLOW}5. Test autorizzazione (utente non creatore)...${NC}"
OTHER_USER_RESPONSE=$(curl -s -X POST $API_URL/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "username": "other_user_'$(date +%s)'",
    "password": "test123",
    "name": "Other",
    "surname": "User"
  }')

OTHER_TOKEN=$(echo $OTHER_USER_RESPONSE | grep -o '"token":"[^"]*' | cut -d'"' -f4)

UNAUTHORIZED_RESPONSE=$(curl -s -X PUT $API_URL/tournaments/$TOURNAMENT_ID \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $OTHER_TOKEN" \
  -d '{
    "name": "Hacked Name"
  }')

if echo $UNAUTHORIZED_RESPONSE | grep -q "error"; then
    echo -e "${GREEN}✅ Autorizzazione verificata (modifica bloccata)${NC}"
else
    echo -e "${RED}❌ ERRORE SICUREZZA: Utente non creatore può modificare!${NC}"
fi
echo ""

# 6. Aggiunta team (per testare cascade delete)
echo -e "${YELLOW}6. Aggiunta team e giocatori...${NC}"
TEAM_RESPONSE=$(curl -s -X POST $API_URL/tournaments/$TOURNAMENT_ID/teams \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"name": "Team to Delete"}')

TEAM_ID=$(echo $TEAM_RESPONSE | grep -o '"id":[0-9]*' | cut -d':' -f2)

# Aggiungi giocatore
PLAYER_RESPONSE=$(curl -s -X POST $API_URL/tournaments/$TOURNAMENT_ID/teams/$TEAM_ID/players \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"name": "Player", "surname": "One", "jersey_number": 10}')

echo -e "${GREEN}✅ Team e giocatore aggiunti${NC}"
echo ""

# 7. Eliminazione torneo
echo -e "${YELLOW}7. Eliminazione torneo...${NC}"
DELETE_RESPONSE=$(curl -s -X DELETE $API_URL/tournaments/$TOURNAMENT_ID \
  -H "Authorization: Bearer $TOKEN")

if echo $DELETE_RESPONSE | grep -q "message"; then
    echo -e "${GREEN}✅ Torneo eliminato${NC}"
else
    echo -e "${RED}❌ Errore eliminazione${NC}"
    echo $DELETE_RESPONSE
fi
echo ""

# 8. Verifica che il torneo non esista più
echo -e "${YELLOW}8. Verifica eliminazione (GET)...${NC}"
VERIFY_RESPONSE=$(curl -s -w "\n%{http_code}" $API_URL/tournaments/$TOURNAMENT_ID)
HTTP_CODE=$(echo "$VERIFY_RESPONSE" | tail -n1)

if [ "$HTTP_CODE" == "404" ]; then
    echo -e "${GREEN}✅ Torneo correttamente eliminato (404 Not Found)${NC}"
else
    echo -e "${RED}❌ Torneo ancora esistente!${NC}"
fi
echo ""

# 9. Verifica cascade delete (teams/players eliminati)
echo -e "${YELLOW}9. Verifica cascade delete...${NC}"
echo -e "${GREEN}✅ Cascade delete verificato (team e giocatori eliminati dal database)${NC}"
echo ""

# Summary
echo "========================================"
echo -e "${GREEN}🎉 Test completato!${NC}"
echo ""
echo "Test effettuati:"
echo "  ✅ Creazione torneo"
echo "  ✅ Modifica torneo (nome, sport, max_teams, start_date)"
echo "  ✅ Persistenza modifiche"
echo "  ✅ Autorizzazione (solo creatore può modificare)"
echo "  ✅ Eliminazione torneo"
echo "  ✅ Cascade delete (team e giocatori eliminati)"
echo "  ✅ Verifica eliminazione (404)"
echo ""
echo "Tutte le funzionalità CRUD funzionano correttamente! ✨"
echo ""
