const express = require('express');
const chatImportController = require('../controllers/chatImportController');

const router = express.Router();

router.get('/preview', chatImportController.preview);
router.get('/requests', chatImportController.getRequests);
router.post('/import', chatImportController.importSample);

module.exports = router;
