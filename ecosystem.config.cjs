module.exports = {
  apps: [{
    name: '7ai-bot',
    script: 'index.ts',
    interpreter: 'bun',
    cwd: __dirname,
    watch: false,
    autorestart: true,
    max_restarts: 20,
    restart_delay: 5000,
    exp_backoff_restart_delay: 100,
    kill_timeout: 5000,
    time: true,
    env: {
      NODE_ENV: 'production',
      DATA_DIR: `${__dirname}/data`,
      CACHE_DIR: `${__dirname}/data/cache`,
      AUTH_DIR: `${__dirname}/baileys_auth`
    },
  }],
};
