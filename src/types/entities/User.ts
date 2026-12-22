import { ObjectId } from "mongodb";

import { FeatureFlags } from './FeatureFlags';
import { UserSettings } from './UserSettings';
import { JsonSettings } from './JsonSettings';
import { UserRoles } from '../auth/roles';

export type User = {
    _id: ObjectId;
    username: string,
    password: string,
    roles: Array<UserRoles>;
    createdAt: number;
    features: FeatureFlags;
    settings: UserSettings;
    jsonSettings: JsonSettings;
}
