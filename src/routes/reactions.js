const express = require('express');
const { protect } = require('../middleware/auth');
const { addReaction, removeReaction, getReactions } = require('../controllers/reactionController');

const router = express.Router();

router.use(protect);

router.route('/:eodId').get(getReactions).post(addReaction).delete(removeReaction);

module.exports = router;
