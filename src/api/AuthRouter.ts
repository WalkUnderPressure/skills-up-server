import express, { Router } from "express";
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

import deleteFieldFrom from '../lib/deleteFieldFrom';
import { UserModel } from "../models/UserModel";
import { JwtPayload } from '../types/auth';

const router: Router = express.Router();

// /auth/sign-in/
router.post('/sign-in/', async (req, res) => {
    const { username, password } = req.body;

    const user = await UserModel.findOne({ username }).select('+password');

    if (!user) {
        return res.status(403).json({ status: 403, message: 'User with provided credentials not found!' });
    }

    const isDataValid = bcrypt.compareSync(password, user.password ?? '');
    if (!isDataValid) {
        return res.status(403).json({ status: 403, message: 'Invalid password!' });
    }

    const jwtSecretKey = process.env.JWT_SECRET_KEY ?? '';
    const jwtData: JwtPayload = {
        time:  Date.now(),
        userId: String(user._id),
    }

    const token = jwt.sign(jwtData, jwtSecretKey);

    const userData = deleteFieldFrom(user.toObject(), 'password');

    return res.json({ token, user: userData });
});

export default router;
