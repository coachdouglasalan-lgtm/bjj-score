exports.up = function (knex) {
  return knex.schema.hasTable('payments').then((exists) => {
    if (!exists) {
      return knex.schema.createTable('payments', function (table) {
        table.text('id').primary();
        table.text('registrationId');
        table.text('athleteId');
        table.string('method');
        table.string('status').defaultTo('pending'); // pending, paid, failed
        table.decimal('amount', 10, 2);
        table.string('currency').defaultTo('BRL');
        table.string('transactionRef');
        table.string('createdAt');
        table.string('paidAt');
        table.foreign('registrationId').references('registrations.id');
        table.foreign('athleteId').references('athletes.id');
      });
    }
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('payments');
};
