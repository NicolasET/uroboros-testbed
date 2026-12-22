# One container runs one session of the model matrix (harness/unit.ts): its own network, so every product listens on port
# 3000 and meets only its own; its own processes; its own files. Built by `npm run matrix` from the repository root.
FROM node:24-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl git iproute2 jq lsof procps python3 \
  && rm -rf /var/lib/apt/lists/* \
  # The harness (root) works in repositories the session's user owns, and reads the ones it wrote.
  && git config --system --add safe.directory '*'

WORKDIR /testbed
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
# The fixture's own dependencies, installed for Linux: every workspace is a copy of it.
COPY fixture/package.json fixture/package-lock.json ./fixture/
RUN cd fixture && npm ci --no-audit --no-fund

COPY tsconfig.json ./
COPY fixture ./fixture
COPY scenario ./scenario
COPY grid ./grid
COPY harness ./harness

# The session's user can run Claude Code from node_modules and nothing else here: not the hidden tests, the truths, the
# references, the harness, nor what the run writes to `out`.
RUN mkdir -p /testbed/out /work \
  && chmod 711 /testbed && chmod 755 /work \
  && chmod 700 /testbed/fixture /testbed/scenario /testbed/grid /testbed/harness /testbed/out

ENV UROBOROS_TESTBED_WORKDIR=/work UROBOROS_SESSION_USER=1000:1000:/home/node
ENTRYPOINT ["node", "--import", "tsx", "harness/unit.ts"]
