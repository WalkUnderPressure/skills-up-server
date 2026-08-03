const { faker } = require('@faker-js/faker');

const posts = require('../mocks/posts');
const { randomInArray } = require('../common');
const { genRandomImage } = require('../mocks/image');

module.exports = {
  /**
   * @type {import('migrate-mongo').up}
   */
  async up(db, client) {
    const POSTS = [...posts];

    const addPostsCount = 24;
    for (let i = 0; i < addPostsCount; i++) {
      const userId = randomInArray(['1', '2']);

      const randomImg = genRandomImage();

      POSTS.push({
        id: faker.string.uuid().slice(0, 8),
        userId: userId,
        title: faker.word.words({ count: { min: 3, max: 15 } }),
        subtitle: faker.word.words({ count: { min: 3, max: 15 } }),
        img: randomImg,
        views: faker.number.int({ min: 20, max: 500_000 }),
        createdAt: new Date(faker.date.anytime()).getTime(),
        tags: [
          randomInArray(['SCIENCE', 'IT', 'ECONOMICS']) ??
            'SCIENCE',
        ],
        blocks: [
          {
            id: '1',
            type: 'TEXT',
            title: faker.word.words({ count: { min: 3, max: 15 } }),
            paragraphs: [
              faker.lorem.paragraph(),
              faker.lorem.paragraph(),
              faker.lorem.paragraph(),
              faker.lorem.paragraph(),
            ],
          },
        ],
      });
    }

    await Promise.allSettled(POSTS.map(async (post) => {
      const user = await db.collection('users').findOne({ id: post.userId });
      post.userId = user._id;
    }));

    await db.collection('posts').insertMany(POSTS);
  },

  /**
   * @type {import('migrate-mongo').down}
  */
  async down(db, client) {
    db.collection('posts').deleteMany({});
  },
};
