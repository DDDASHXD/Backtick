FROM node:22-bookworm-slim
WORKDIR /runner
COPY package*.json ./
RUN npm ci --ignore-scripts
COPY index.mjs .
USER node
CMD ["node","index.mjs"]
