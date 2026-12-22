const { createHash } = require('crypto');
const mongoose = require('mongoose');
const { faker } = require('@faker-js/faker');

const USER_COUNT = 10_000;
const POST_COUNT = 10_000;
const BATCH_SIZE = 500;
const RANDOM_SEED = 20261222;
const SEED_MARKER = 'dashboard-demo-data-v1';
const DATE_RANGE = {
  from: new Date('2010-01-01T00:00:00.000Z'),
  to: new Date('2026-01-01T00:00:00.000Z'),
};

function stableObjectId(kind, index) {
  const hex = createHash('sha256')
    .update(`${SEED_MARKER}:${kind}:${index}`)
    .digest('hex')
    .slice(0, 24);
  return new mongoose.Types.ObjectId(hex);
}

async function insertBatches(collection, documents) {
  for (let start = 0; start < documents.length; start += BATCH_SIZE) {
    await collection.insertMany(
      documents.slice(start, start + BATCH_SIZE),
      { ordered: true },
    );
  }
}

module.exports = {
  /**
   * @type {import('migrate-mongo').up}
   */
  async up(db) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Refusing to seed dashboard demo data in production');
    }

    const usersCollection = db.collection('users');
    const postsCollection = db.collection('posts');

    // Remove a partial run so retrying an interrupted migration is safe.
    await postsCollection.deleteMany({ dashboardSeed: SEED_MARKER });
    await usersCollection.deleteMany({ dashboardSeed: SEED_MARKER });

    faker.seed(RANDOM_SEED);

    const users = Array.from({ length: USER_COUNT }, (_, index) => ({
      _id: stableObjectId('user', index),
      username: `dashboard-seed-v1-user-${String(index + 1).padStart(5, '0')}`,
      roles: [faker.number.int({ min: 1, max: 100 }) === 1 ? 'ADMIN' : 'USER'],
      createdAt: faker.date.between(DATE_RANGE).getTime(),
      dashboardSeed: SEED_MARKER,
    }));

    await insertBatches(usersCollection, users);

    const posts = Array.from({ length: POST_COUNT }, (_, index) => {
      const authorIndex = faker.number.int({ min: 0, max: USER_COUNT - 1 });
      return {
        _id: stableObjectId('post', index),
        title: faker.word.words({ count: { min: 3, max: 8 } }),
        subtitle: faker.word.words({ count: { min: 3, max: 8 } }),
        img: '',
        views: faker.number.int({ min: 0, max: 500_000 }),
        createdAt: faker.date.between(DATE_RANGE).getTime(),
        tags: [faker.helpers.arrayElement(['SCIENCE', 'IT', 'ECONOMICS'])],
        blocks: [],
        userId: users[authorIndex]._id,
        published: faker.datatype.boolean(),
        dashboardSeed: SEED_MARKER,
      };
    });

    await insertBatches(postsCollection, posts);
    console.log(`Seeded ${USER_COUNT} dashboard users and ${POST_COUNT} dashboard posts.`);
  },

  /**
   * @type {import('migrate-mongo').down}
   */
  async down(db) {
    const postsResult = await db.collection('posts').deleteMany({
      dashboardSeed: SEED_MARKER,
    });
    const usersResult = await db.collection('users').deleteMany({
      dashboardSeed: SEED_MARKER,
    });

    console.log(
      `Removed ${usersResult.deletedCount} dashboard users and ${postsResult.deletedCount} dashboard posts.`,
    );
  },
};
