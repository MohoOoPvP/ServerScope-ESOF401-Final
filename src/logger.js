'use strict';

// Structured JSON logger: one JSON object per line on stdout.
// Docker collects stdout, so the log tool (Loki) can read these lines later
// and filter them by the "level" field.

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };

function createLogger({
  level = process.env.LOG_LEVEL || 'info',
  stream = process.stdout,
} = {}) {
  const minLevel = LEVELS[level] ?? LEVELS.info;
  const baseFields = {
    service: 'serverscope',
    student: process.env.STUDENT_ID || 'unset',
  };

  function log(lvl, msg, fields = {}) {
    if (LEVELS[lvl] < minLevel) return;
    const entry = { time: new Date().toISOString(), level: lvl, msg, ...baseFields, ...fields };
    stream.write(JSON.stringify(entry) + '\n');
  }

  return {
    debug: (msg, fields) => log('debug', msg, fields),
    info: (msg, fields) => log('info', msg, fields),
    warn: (msg, fields) => log('warn', msg, fields),
    error: (msg, fields) => log('error', msg, fields),
  };
}

module.exports = { createLogger, LEVELS };
