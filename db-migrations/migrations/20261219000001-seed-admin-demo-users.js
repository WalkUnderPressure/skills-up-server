const bcrypt = require('bcrypt');

const salt = 10;

module.exports = {
  /**
   * @type {import('migrate-mongo').up}
   */
  async up(db, client) {
    const adminUser = process.env.ADMIN_USER;
    const adminPass = process.env.ADMIN_PASS;
    const demoUser = process.env.DEMO_USER;
    const demoPass = process.env.DEMO_PASS;

    // Skip seeding if credentials are not provided via env (don't break deploys)
    if (!adminUser || !adminPass || !demoUser || !demoPass) {
      return;
    }

    const users = [
      {
        username: adminUser,
        password: bcrypt.hashSync(adminPass, salt),
        roles: ['ADMIN'],
      },
      {
        username: demoUser,
        password: bcrypt.hashSync(demoPass, salt),
        roles: ['USER'],
      },
    ];

    for (const user of users) {
      await db.collection('users').updateOne(
        { username: user.username },
        {
          $set: {
            password: user.password,
            roles: user.roles,
          },
        },
        { upsert: true }
      );
    }
  },

  async down(db) {
    const adminUser = process.env.ADMIN_USER;
    const demoUser = process.env.DEMO_USER;

    if (adminUser) {
      await db.collection('users').deleteOne({ username: adminUser, roles: ['ADMIN'] });
    }

    if (demoUser) {
      await db.collection('users').deleteOne({ username: demoUser, roles: ['USER'] });
    }
  },
};
