#!/bin/bash

echo "🚀 Sports Fields & Tournaments - Quick Start"
echo "============================================="
echo ""

# Check if docker is installed
if ! command -v docker &> /dev/null; then
    echo "❌ Docker is not installed. Please install Docker first."
    exit 1
fi

# Check if docker-compose is installed
if ! command -v docker-compose &> /dev/null; then
    echo "❌ Docker Compose is not installed. Please install Docker Compose first."
    exit 1
fi

echo "✅ Docker and Docker Compose found"
echo ""

# Stop and remove existing containers
echo "🧹 Cleaning up existing containers..."
docker-compose down 2>/dev/null

echo ""
echo "🏗️  Building and starting containers..."
docker-compose up -d

echo ""
echo "⏳ Waiting for services to be ready..."
sleep 10

# Check if containers are running
if [ "$(docker-compose ps -q | wc -l)" -eq 3 ]; then
    echo ""
    echo "✅ All services are running!"
    echo ""
    echo "📍 Access the application:"
    echo "   🌐 Web Application: http://localhost:8080"
    echo "   🔌 REST API:        http://localhost:3000/api"
    echo "   🧼 SOAP Service:    http://localhost:3000/soap?wsdl"
    echo ""
    echo "📚 Quick tips:"
    echo "   - Create a new account from the web interface"
    echo "   - View logs: docker-compose logs -f"
    echo "   - Stop all: docker-compose down"
    echo ""
    echo "Happy coding! 🎉"
else
    echo ""
    echo "⚠️  Some services may not be running correctly."
    echo "   Run 'docker-compose logs' to see what went wrong."
fi
