const express = require('express');
const offerController = require('../controllers/offerController');

const router = express.Router();

router.get('/', offerController.getAll);
router.get('/member/:memberId', offerController.getByMember);
router.get('/book/:bookId', offerController.getByBook);
router.get('/:id', offerController.getOne);
router.post('/', offerController.create);
router.put('/:id', offerController.update);
router.delete('/:id', offerController.remove);

module.exports = router;
