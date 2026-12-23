const express = require('express');
const chatImportController = require('../controllers/chatImportController');

const router = express.Router();

router.get('/preview', chatImportController.preview);
router.post('/import', chatImportController.importSample);

module.exports = router;
