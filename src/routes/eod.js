const express = require('express');
const { protect } = require('../middleware/auth');
const upload = require('../middleware/upload');
const {
  createEOD,
  getEODs,
  getEOD,
  updateEOD,
  deleteEOD,
  deleteAttachment,
  getCalendarDates,
} = require('../controllers/eodController');

const router = express.Router();

router.use(protect);

router.route('/').post(upload.array('attachments', 5), createEOD).get(getEODs);

// Calendar route MUST be before /:id to avoid matching "calendar" as an id
router.get('/calendar/:year/:month', getCalendarDates);

router.delete('/:id/attachment/:attachmentId', deleteAttachment);

router.route('/:id').get(getEOD).put(upload.array('attachments', 5), updateEOD).delete(deleteEOD);

module.exports = router;
