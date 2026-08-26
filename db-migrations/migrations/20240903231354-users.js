const bcrypt = require('bcrypt');
const { genRandomImage } = require('../mocks/image');

const salt = 10;

module.exports = {
  /**
   * @type {import('migrate-mongo').up}
  */
  async up(db, client) {
    const USERS = [
      {
        "id": "1",
        "username": "admin",
        "password": bcrypt.hashSync('admin', salt),
        "roles": ["ADMIN"],
        avatar: genRandomImage(),
      },
      {
        "id": "2",
        "username": "user",
        "password": bcrypt.hashSync('user', salt),
        "roles": ["USER"],
        avatar: genRandomImage(),
      }
    ];

    await db.collection('users').insertMany(USERS);
  },

  // TODO: remove id
  /**
   * @type {import('migrate-mongo').down}
  */
  async down(db, client) {
    await db.collection('users').deleteMany({});
  },
};
