exports.up = function (knex) {
  return Promise.resolve()
    .then(() =>
      knex.schema.hasTable('competitions').then((exists) => {
        if (!exists) {
          return knex.schema.createTable('competitions', function (table) {
            table.text('id').primary();
            table.string('name').notNullable();
            table.string('date');
            table.string('location');
            table.text('description');
          });
        }
      })
    )
    .then(() =>
      knex.schema.hasTable('athletes').then((exists) => {
        if (!exists) {
          return knex.schema.createTable('athletes', function (table) {
            table.text('id').primary();
            table.string('firstName');
            table.string('lastName');
            table.string('dob');
            table.string('belt');
            table.text('address');
            table.string('city');
            table.string('state');
            table.string('country');
            table.string('school');
          });
        }
      })
    )
    .then(() =>
      knex.schema.hasTable('users').then((exists) => {
        if (!exists) {
          return knex.schema.createTable('users', function (table) {
            table.text('id').primary();
            table.string('email').unique();
            table.text('passwordHash');
            table.text('athleteId');
            table.string('role').defaultTo('user');
            table.string('createdAt');
          });
        }
      })
    )
    .then(() =>
      knex.schema.hasTable('registrations').then((exists) => {
        if (!exists) {
          return knex.schema.createTable('registrations', function (table) {
            table.text('id').primary();
            table.text('athleteId');
            table.text('competitionId');
            table.string('category');
            table.string('weight');
            table.string('division');
            table.string('createdAt');
            table.foreign('athleteId').references('athletes.id');
            table.foreign('competitionId').references('competitions.id');
          });
        }
      })
    );
};

exports.down = function (knex) {
  return knex.schema
    .dropTableIfExists('registrations')
    .dropTableIfExists('users')
    .dropTableIfExists('athletes')
    .dropTableIfExists('competitions');
};
