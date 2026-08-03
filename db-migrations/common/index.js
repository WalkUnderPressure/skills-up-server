function randomInArray(values) {
  const index = parseInt(String(Math.random() * values.length));

  return values.at(index) ?? undefined;
}

module.exports = {
    randomInArray
}
