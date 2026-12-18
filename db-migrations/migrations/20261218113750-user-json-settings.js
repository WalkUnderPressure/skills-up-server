module.exports = {
  /**
   * @type {import('migrate-mongo').up}
  */
  async up(db, client) {
    const DEFAULT_JSON_SETTINGS = {};

    await db.collection('users').updateMany({}, {
      $set: {
        jsonSettings: DEFAULT_JSON_SETTINGS,
      }
    });
  },

  async down(db, client) {
    await db.collection('users').updateMany({}, {
      $set: {
        jsonSettings: DEFAULT_JSON_SETTINGS,
      }
    });
  }
};
