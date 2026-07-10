FROM node:20-bullseye

WORKDIR /app

# Install Express globally
RUN npm install -g express

# Create a simple Express server without any frontend dependencies
COPY server.js .

# Create a basic index.html
RUN echo '<!DOCTYPE html><html><head><title>Bangla Language Learning</title><style>body{font-family:Arial,sans-serif;margin:40px;background:#f5f5f5}h1{color:#333}p{color:#666}</style></head><body><h1>Bangla Language Learning Platform</h1><p>Frontend container is running successfully!</p><p>Status: ✅ Container Stable</p><p>Next: Configure React application</p></body></html>' > index.html

# Expose port
EXPOSE 5173

# Run simple Express server
CMD ["node", "server.js"]
