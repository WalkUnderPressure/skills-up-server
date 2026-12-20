module.exports = {
  /**
   * @type {import('migrate-mongo').up}
   */
  async up(db, client) {
    await db.collection('posts').updateMany(
      { published: { $exists: false } },
      { $set: { published: true } }
    );
  },

  /**
   * @type {import('migrate-mongo').down}
  */
  async down(db, client) {
    await db.collection('posts').updateMany(
      { published: true },
      { $unset: { published: "" } }
    );
  },
};
