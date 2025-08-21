FROM node:20-slim
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY server.js ./
COPY ../frontend /app/frontend
COPY ../bench /app/bench
COPY ../models /app/models
EXPOSE 3000
CMD ["npm","start"]
