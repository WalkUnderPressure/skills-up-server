module.exports = {
  /**
   * @type {import('migrate-mongo').up}
   */
  async up(db) {
    const users = db.collection('users');
    const cursor = users.find({ createdAt: { $exists: false } });
    let batch = [];

    for await (const user of cursor) {
      batch.push({
        updateOne: {
          filter: { _id: user._id },
          update: { $set: { createdAt: user._id.getTimestamp().getTime() } },
        },
      });

      if (batch.length === 500) {
        await users.bulkWrite(batch);
        batch = [];
      }
    }

    if (batch.length) {
      await users.bulkWrite(batch);
    }

    await users.createIndex(
      { username: 1, _id: 1 },
      { name: 'username_1__id_1' },
    );
    await users.createIndex(
      { roles: 1, _id: 1 },
      { name: 'roles_1__id_1' },
    );
    await users.createIndex(
      { createdAt: 1, _id: 1 },
      { name: 'createdAt_1__id_1' },
    );
    await users.createIndex(
      { roles: 1, createdAt: 1, _id: 1 },
      { name: 'roles_1_createdAt_1__id_1' },
    );

    const posts = db.collection('posts');
    await posts.createIndex({ title: 1, _id: 1 }, { name: 'title_1__id_1' });
    await posts.createIndex({ subtitle: 1 }, { name: 'subtitle_1' });
    await posts.createIndex(
      { createdAt: 1, _id: 1 },
      { name: 'createdAt_1__id_1' },
    );
    await posts.createIndex(
      { published: 1, _id: 1 },
      { name: 'published_1__id_1' },
    );
    await posts.createIndex(
      { published: 1, createdAt: 1, _id: 1 },
      { name: 'published_1_createdAt_1__id_1' },
    );
    await posts.createIndex(
      { userId: 1, _id: 1 },
      { name: 'userId_1__id_1' },
    );
    await posts.createIndex(
      { userId: 1, createdAt: 1, _id: 1 },
      { name: 'userId_1_createdAt_1__id_1' },
    );
    await posts.createIndex(
      { views: 1, _id: 1 },
      { name: 'views_1__id_1' },
    );
  },

  /**
   * @type {import('migrate-mongo').down}
   */
  async down(db) {
    await db.collection('users').dropIndex('username_1__id_1');
    await db.collection('users').dropIndex('roles_1__id_1');
    await db.collection('users').dropIndex('createdAt_1__id_1');
    await db.collection('users').dropIndex('roles_1_createdAt_1__id_1');
    await db.collection('users').updateMany(
      {},
      { $unset: { createdAt: '' } },
    );

    await db.collection('posts').dropIndex('title_1__id_1');
    await db.collection('posts').dropIndex('subtitle_1');
    await db.collection('posts').dropIndex('createdAt_1__id_1');
    await db.collection('posts').dropIndex('published_1__id_1');
    await db.collection('posts').dropIndex('published_1_createdAt_1__id_1');
    await db.collection('posts').dropIndex('userId_1__id_1');
    await db.collection('posts').dropIndex('userId_1_createdAt_1__id_1');
    await db.collection('posts').dropIndex('views_1__id_1');
  },
};
