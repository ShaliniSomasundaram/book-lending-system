function errorHandler(error, req, res, next) {
  const status = error.status || 500;
  res.status(status).json({
    error: status === 500 ? 'Internal server error' : error.message,
  });
}

module.exports = errorHandler;
