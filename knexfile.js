module.exports = {
  development: {
    client: 'sqlite3',
    connection: {
      filename: './data.sqlite',
    },
    useNullAsDefault: true,
    migrations: {
      directory: './migrations',
    },
  },
  postgres: {
    client: 'pg',
    connection: {
      host: process.env.PGHOST || 'localhost',
      user: process.env.PGUSER || 'bjj',
      password: process.env.PGPASSWORD || 'bjjpass',
      database: process.env.PGDATABASE || 'bjjdb',
      port: process.env.PGPORT || 5432,
    },
    migrations: {
      directory: './migrations',
    },
  },
};
