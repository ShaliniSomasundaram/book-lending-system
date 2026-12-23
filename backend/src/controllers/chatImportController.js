const whatsappParser = require('../services/whatsappParserService');
const chatImportService = require('../services/chatImportService');
const bookRequestService = require('../services/bookRequestService');

async function preview(req, res, next) {
  try {
    const messages = await whatsappParser.parseWhatsAppFile();
    const summary = whatsappParser.summarizeMessages(messages);
    return res.status(200).json({
      source: 'sample-data/sample_whatsapp_group_chat.txt',
      ...summary,
      messages,
    });
  } catch (error) {
    return next(error);
  }
}

async function importSample(req, res, next) {
  try {
    const result = await chatImportService.importSampleChat();
    return res.status(200).json({ source: 'sample-data/sample_whatsapp_group_chat.txt', ...result });
  } catch (error) {
    return next(error);
  }
}

async function getRequests(req, res, next) {
  try {
    return res.status(200).json(await bookRequestService.getBookRequests());
  } catch (error) {
    return next(error);
  }
}

module.exports = { preview, importSample, getRequests };
