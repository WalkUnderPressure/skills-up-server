const { randomInArray } = require('../common')

const genRandomImage = () => {
    return randomInArray([
        '/mock/science.avif',
        '/mock/Plimpton.jpg',
        '/mock/JavaScript-logo.png',
        '/mock/js-pipe-function.png'
    ])
}

module.exports = {
    genRandomImage
}
