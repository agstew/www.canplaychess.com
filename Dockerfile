FROM node:22-bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 python3-venv \
    && rm -rf /var/lib/apt/lists/* \
    && python3 -m venv /opt/chess-venv

WORKDIR /app
COPY requirements.txt package.json package-lock.json ./
RUN /opt/chess-venv/bin/pip install --no-cache-dir -r requirements.txt \
    && npm ci --omit=dev \
    && mkdir -p /app/data \
    && chown node:node /app/data

COPY server/ ./server/
COPY assets/ ./assets/
COPY vendor/stockfish/ ./vendor/stockfish/
COPY index.html admin.html connect.html app.js admin.js frontend.js guide.js connect.js styles.css chess_service.py ./

ENV NODE_ENV=production HOST=0.0.0.0 PYTHON_PATH=/opt/chess-venv/bin/python DATABASE_PATH=/app/data/accounts.sqlite
USER node
EXPOSE 3000
CMD ["npm", "start"]
