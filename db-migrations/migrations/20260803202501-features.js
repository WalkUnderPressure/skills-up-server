module.exports = {
  /**
   * @type {import('migrate-mongo').up}
  */
  async up(db, client) {
    await db.collection('users').updateMany({}, {
      $set: {
        features: {
          notifications: true,
          post_rating: true,
        }
      }
    });
  },

  async down(db, client) {
    await db.collection('users').updateMany({}, {
      $set: {
        features: {
          notifications: false,
          post_rating: false,
        }
      }
    });
  }
};
