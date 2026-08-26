import express, { Router } from "express";

import { FeatureFlags } from '../types/entities/FeatureFlags';
import { UserSettings } from '../types/entities/UserSettings';
import { UserModel } from '../models/UserModel';
import { User } from '../types/entities/User';
import { AuthRequest } from '../types/auth';

const router: Router = express.Router();

// /users/:userId
router.get('/:userId', async (req, res, next) => {
  const { userId } = req.params;

  if (userId === 'me') {
    return next();
  }

  try {
    const user = await UserModel.findOne({ _id: userId });
    return res.json(user);
  } catch (error) {
    return res.json({
        error: "Can't find user with provided userId"
    });
  }
});

// /users/me
router.get('/me', async (req: AuthRequest, res) => {
  const { userId } = req;

  try {
    const user = await UserModel.findOne({ _id: userId });
    return res.json(user);
  } catch (error) {
    return res.json({
        error: "Can't find user"
    });
  }
});

// /users/:userId
router.patch('/:userId', async (req, res) => {
  const { userId } = req.params;
  const updateUserData = req.body;

  const currentUser = await UserModel.findById(userId);
  if (!currentUser) {
    return res.status(404).json({ message: 'User not found' });
  }

  const mergedSettings: UserSettings = {
    ...currentUser.settings,
    ...updateUserData.settings,
  };

    const mergedFeatures: FeatureFlags = {
    ...currentUser.features,
    ...updateUserData.features,
  };

  const newUserData: User = {
    ...updateUserData,
    settings: mergedSettings,
    features: mergedFeatures
  };

  const user = await UserModel.findOneAndUpdate(
    { _id: userId },
    { $set: newUserData },
    { upsert: false, returnDocument: 'after' }
  );

  if (!user) {
    return res.status(403).json({ status: 403, message: 'User with provided credentials not found!' });
  }

  return res.json(user);
});

export default router;
