import { Types } from "mongoose";

function randomInArray(values) {
  const index = parseInt(String(Math.random() * values.length));

  return values.at(index) ?? undefined;
}

/**
 * Generates a new ObjectId using Mongoose's Types.ObjectId.
 * @returns {Types.ObjectId} A new ObjectId instance.
 */
const createObjectId = () => {
  return new Types.ObjectId()
};

module.exports = {
  randomInArray,
  createObjectId
}
