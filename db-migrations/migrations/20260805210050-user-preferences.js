module.exports = {
  /**
   * @type {import('migrate-mongo').up}
  */
  async up(db, client) {
    const LIGHT_THEME = 'app-light-theme';
    const EN_LANG = 'en';

    await db.collection('users').updateMany({}, {
      $set: {
        preferences: {
          theme: LIGHT_THEME,
          lang: EN_LANG,
        }
      }
    });
  },

  async down(db, client) {
    await db.collection('users').updateMany({}, {
      $set: {
        preferences: {}
      }
    });
  }
};
