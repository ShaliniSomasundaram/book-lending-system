const express = require('express');
const loanController = require('../controllers/loanController');

const router = express.Router();

router.get('/', loanController.getAll);
router.get('/active', loanController.getActive);
router.get('/overdue', loanController.getOverdue);
router.get('/member/:memberId', loanController.getByMember);
router.get('/:id', loanController.getOne);
router.post('/', loanController.create);
router.post('/:id/return', loanController.markReturned);

module.exports = router;
