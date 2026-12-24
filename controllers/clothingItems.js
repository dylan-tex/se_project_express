const ClothingItem = require('../models/clothingItem');
const {
  BAD_REQUEST,
  FORBIDDEN,
  NOT_FOUND,
  SERVER_ERROR,
} = require('../utils/errors');

const handleItemError = (err, res) => {
  if (err.name === 'ValidationError' || err.name === 'CastError') {
    return res
      .status(BAD_REQUEST)
      .send({ message: 'Invalid clothing item data or ID' });
  }
  if (err.name === 'DocumentNotFoundError') {
    return res.status(NOT_FOUND).send({ message: 'Clothing item not found' });
  }
  console.error('Clothing item operation failed:', err.name);
  return res
    .status(SERVER_ERROR)
    .send({ message: 'An error has occurred on the server.' });
};

const getClothingItems = (req, res) =>
  ClothingItem.find({})
    .then((items) => res.send(items))
    .catch((err) => handleItemError(err, res));

const createClothingItem = (req, res) => {
  const { name, weather, imageUrl } = req.body;
  const owner = req.user._id;

  return ClothingItem.create({
    name,
    weather,
    imageUrl,
    owner,
  })
    .then((item) => res.status(201).send(item))
    .catch((err) => handleItemError(err, res));
};

const deleteClothingItem = (req, res) =>
  ClothingItem.findById(req.params.itemId)
    .orFail()
    .then((item) => {
      if (item.owner.toString() !== req.user._id) {
        return res
          .status(FORBIDDEN)
          .send({ message: 'You may only delete your own clothing items' });
      }
      return ClothingItem.findOneAndDelete({
        _id: item._id,
        owner: req.user._id,
      })
        .orFail()
        .then((deletedItem) => res.send(deletedItem));
    })
    .catch((err) => handleItemError(err, res));

const likeItem = (req, res) =>
  ClothingItem.findByIdAndUpdate(
    req.params.itemId,
    { $addToSet: { likes: req.user._id } },
    { new: true, runValidators: true }
  )
    .orFail()
    .then((item) => res.send(item))
    .catch((err) => handleItemError(err, res));

const dislikeItem = (req, res) =>
  ClothingItem.findByIdAndUpdate(
    req.params.itemId,
    { $pull: { likes: req.user._id } },
    { new: true, runValidators: true }
  )
    .orFail()
    .then((item) => res.send(item))
    .catch((err) => handleItemError(err, res));

module.exports = {
  getClothingItems,
  createClothingItem,
  deleteClothingItem,
  likeItem,
  dislikeItem,
};
