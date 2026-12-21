import { Types } from "mongoose";
import type { ObjectId } from "mongodb";

const createObjectId = (fromId?: string): ObjectId => {
  if(fromId && Types.ObjectId.isValid(fromId)) {
    return new Types.ObjectId(fromId);
  }

  return new Types.ObjectId();
};

export default createObjectId;
