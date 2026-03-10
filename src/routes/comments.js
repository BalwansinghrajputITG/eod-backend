const express = require('express');
const { protect } = require('../middleware/auth');
const { addComment, getComments, deleteComment } = require('../controllers/commentController');

const router = express.Router();

router.use(protect);

// Delete route MUST be before /:eodId to avoid matching "delete" as an eodId
router.delete('/delete/:id', deleteComment);

router.route('/:eodId').get(getComments).post(addComment);

module.exports = router;
