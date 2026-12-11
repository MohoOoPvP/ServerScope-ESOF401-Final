'use strict';

// In-memory list of game servers. A real service would use a database;
// memory is enough for this project because the focus is deployment and observability.

const SEED = [
  { id: 'eu-1', name: 'Europe Arena', region: 'eu', maxPlayers: 20, players: 12, status: 'online' },
  { id: 'eu-2', name: 'Europe Duels', region: 'eu', maxPlayers: 2, players: 2, status: 'online' },
  { id: 'us-1', name: 'US Lobby', region: 'us', maxPlayers: 50, players: 31, status: 'online' },
  { id: 'asia-1', name: 'Asia Arena', region: 'asia', maxPlayers: 20, players: 0, status: 'maintenance' },
  // "broken-1" always fails on join. It exists so the demo can produce real 500 errors.
  { id: 'broken-1', name: 'Broken Test Server', region: 'test', maxPlayers: 10, players: 0, status: 'online', faulty: true },
];

function publicView({ faulty, ...server }) {
  return { ...server };
}

function createStore(seed = SEED) {
  const servers = new Map(seed.map((s) => [s.id, { ...s }]));

  return {
    list(region) {
      const all = [...servers.values()];
      return (region ? all.filter((s) => s.region === region) : all).map(publicView);
    },

    get(id) {
      const server = servers.get(id);
      return server ? publicView(server) : null;
    },

    // Returns { result: 'joined' | 'not_found' | 'full' | 'unavailable', server? }.
    // Throws for the faulty server to simulate an internal failure.
    join(id) {
      const server = servers.get(id);
      if (!server) return { result: 'not_found' };
      if (server.faulty) throw new Error(`database connection lost while joining '${id}'`);
      if (server.status !== 'online') return { result: 'unavailable', server: publicView(server) };
      if (server.players >= server.maxPlayers) return { result: 'full', server: publicView(server) };
      server.players += 1;
      return { result: 'joined', server: publicView(server) };
    },
  };
}

module.exports = { createStore, SEED };
